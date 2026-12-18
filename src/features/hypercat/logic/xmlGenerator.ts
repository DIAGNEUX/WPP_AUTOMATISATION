import type { HypercatData } from "./parser";

function getParisTzOffset(dateStr: string): string {
  const date = new Date(`${dateStr}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    timeZoneName: "longOffset",
  }).formatToParts(date);
  const offsetPart = parts.find((p) => p.type === "timeZoneName");
  return offsetPart?.value.includes("+02") ? "+02:00" : "+01:00";
}

const DOMAIN = "RAJA-JPG";
const CONTAINER_SLOT = "app_sf_responsive_cm:slot.container.content.pagelet2-Slot";
const CHILD_SLOT = "rajasmart_app_sf_base:slot.rajasmart.doublebanner.items.pagelet2-Banner";
const CONTAINER_DEFINITION = "rajasmart_app_sf_base:component.rajasmart.flexiblebanner.container.pagelet2-Component";
const BANNER_DEFINITION = "rajasmart_app_sf_base:component.rajasmart.banner.pagelet2-Component";
const ID_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_";

interface Dates {
  validFrom: string;
  validTo: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function randomChars(length: number): string {
  return Array.from({ length }, () => ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)]).join("");
}

// Format Intershop : 20 caractères + "." + 3 caractères
function generateAssignmentId(): string {
  return `${randomChars(20)}.${randomChars(3)}`;
}

// atlas_YYYYMMDD_HHMMSS, incrémenté d'une seconde à chaque appel pour garantir l'unicité
function createComponentIdGenerator(): () => string {
  let time = Date.now();
  const pad = (n: number) => String(n).padStart(2, "0");
  return () => {
    const d = new Date(time);
    time += 1000;
    return (
      `atlas_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
      `_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
    );
  };
}

function formatDayMonth(dateIso: string): string {
  const [, month, day] = dateIso.split("-");
  return `${day}/${month}`;
}

function buildSlotAssignment(slotName: string, parentId: string, pageletId: string, position: number, dates: Dates): string {
  return `  <pagelet-slot-assignment id="${generateAssignmentId()}">
    <slot definition-name="${slotName}" parent-pagelet-id="${parentId}" domain="${DOMAIN}"/>
    <pagelet id="${pageletId}" domain="${DOMAIN}"/>
    <position>${position}</position>
    <valid-from>${dates.validFrom}</valid-from>
    <valid-to>${dates.validTo}</valid-to>
    <online>true</online>
  </pagelet-slot-assignment>`;
}

function buildParam(definition: string, name: string, value: string, localized = true): string {
  const lang = localized ? ' xml:lang="fr-FR"' : "";
  return `      <configuration-parameter name="${name}">
        <definition-name>${definition}-${name}</definition-name>
        <value name="${name}"${lang}>${escapeXml(value)}</value>
      </configuration-parameter>`;
}

function buildBannerComponent(
  id: string,
  banner: { name: string; link: string; image: string },
  dates: Dates
): string {
  const params = [
    buildParam(BANNER_DEFINITION, "Link", banner.link),
    buildParam(BANNER_DEFINITION, "LinkTitle", banner.name),
    buildParam(BANNER_DEFINITION, "LinkType", "_self", false),
    buildParam(BANNER_DEFINITION, "Picture", banner.image),
    buildParam(BANNER_DEFINITION, "PictureAlternateText", banner.name),
    buildParam(BANNER_DEFINITION, "PictureTitle", banner.name),
  ].join("\n");

  return `  <pagelet-component id="${id}">
    <definition-name>${BANNER_DEFINITION}</definition-name>
    <display-name xml:lang="fr-FR">${escapeXml(banner.name)}</display-name>
    <valid-from>${dates.validFrom}</valid-from>
    <valid-to>${dates.validTo}</valid-to>
    <online>true</online>
    <author business-partner-no="00000751" domain="RAJA"/>
    <configuration-parameters>
${params}
    </configuration-parameters>
  </pagelet-component>`;
}

function buildContainerComponent(id: string, displayName: string, segments: string[], dates: Dates): string {
  const userGroups = segments
    .map((seg) => `      <user-group id="${escapeXml(seg)}" domain="RAJA-JPG-Anonymous"/>`)
    .join("\n");

  return `  <pagelet-component id="${id}">
    <definition-name>${CONTAINER_DEFINITION}</definition-name>
    <display-name xml:lang="fr-FR">${displayName}</display-name>
    <valid-from>${dates.validFrom}</valid-from>
    <valid-to>${dates.validTo}</valid-to>
    <online>true</online>
    <author business-partner-no="00000751" domain="RAJA"/>
    <configuration-parameters>
${buildParam(CONTAINER_DEFINITION, "PlacementCss", "banners-2-1-1", false)}
    </configuration-parameters>
    <slots>
      <slot>
        <definition-name>${CHILD_SLOT}</definition-name>
        <optional>false</optional>
      </slot>
    </slots>
    <pagelet-user-group-assignments>
${userGroups}
    </pagelet-user-group-assignments>
  </pagelet-component>`;
}

// Catégories "cmp_" : 1 conteneur (position 1 du slot) + 3 bannières (catégorie, cadeaux, bons plans)
function buildContainerBlock(
  banner: HypercatData["banners"][number],
  data: HypercatData,
  dates: Dates,
  nextId: () => string
): string[] {
  const containerId = nextId();
  const children = [
    { name: banner.name, link: banner.link, image: banner.image },
    ...data.sharedBanners,
  ].map((child) => ({ id: nextId(), child }));

  const containerName = `Push Marketing ${formatDayMonth(data.global.from)} to ${formatDayMonth(data.global.until)}`;

  return [
    buildSlotAssignment(CONTAINER_SLOT, banner.entryPoint, containerId, 1, dates),
    buildContainerComponent(containerId, containerName, data.global.segments, dates),
    ...children.map(({ id }, index) => buildSlotAssignment(CHILD_SLOT, containerId, id, index + 1, dates)),
    ...children.map(({ id, child }) => buildBannerComponent(id, child, dates)),
  ];
}

export function generateHypercatXml(data: HypercatData): string {
  const { global, banners } = data;

  const validBanners = banners.filter((b) => b.entryPoint !== "");
  const containerBanners = validBanners.filter((b) => b.entryPoint.startsWith("cmp_"));
  const legacyBanners = validBanners.filter((b) => !b.entryPoint.startsWith("cmp_"));

  const fromOffset = getParisTzOffset(global.from);
  const toOffset = getParisTzOffset(global.until);

  const validFrom = `${global.from}T00:02:00${fromOffset}`;
  const validTo = `${global.until}T22:59:00${toOffset}`;
  const dates: Dates = { validFrom, validTo };

  const nextId = createComponentIdGenerator();
  const containerXml = containerBanners
    .flatMap((banner) => buildContainerBlock(banner, data, dates, nextId))
    .join("\n");

  // ===== ASSIGNMENTS (catégories sans conteneur) =====
  const assignmentsXml = legacyBanners
    .map(
      (banner) => `  <pagelet-pagelet-entry-point-assignment>
    <pagelet-entry-point id="${banner.entryPoint}" domain="RAJA-JPG" resource-set="app_sf_responsive"/>
    <pagelet id="${banner.id}" domain="RAJA-JPG"/>
    <position>2</position>
    <valid-from>${validFrom}</valid-from>
    <valid-to>${validTo}</valid-to>
    <online>true</online>
  </pagelet-pagelet-entry-point-assignment>`
    )
    .join("\n");

  // ===== TOUS LES COMPONENTS =====
  const componentsXml = legacyBanners
    .map((banner) => {
      const displayName = buildDisplayName(banner.name, global.until);
      const htmlValue = buildHtmlValue(banner);

      const userGroups = global.segments
        .map(
          (seg) => `        <user-group id="${seg}" domain="RAJA-JPG-Anonymous"/>`
        )
        .join("\n");

      return `  <pagelet-component id="${banner.id}">
    <definition-name>rajasmart_app_sf_base:component.common.rajasmart.freestyle.pagelet2-Component</definition-name>
    <display-name xml:lang="fr-FR">${displayName}</display-name>
    <valid-from>${validFrom}</valid-from>
    <online>true</online>
    <configuration-parameters>
      <configuration-parameter name="HTML">
        <definition-name>rajasmart_app_sf_base:component.common.rajasmart.freestyle.pagelet2-Component-HTML</definition-name>
        <value name="HTML" xml:lang="fr-FR">${htmlValue}</value>
      </configuration-parameter>
    </configuration-parameters>
    <pagelet-user-group-assignments>
${userGroups}
    </pagelet-user-group-assignments>
  </pagelet-component>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<enfinity xmlns="http://www.intershop.com/xml/ns/enfinity/6.5/bc_pmc/impex" xmlns:dt="http://www.intershop.com/xml/ns/enfinity/6.5/core/impex-dt" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.intershop.com/xml/ns/enfinity/6.5/bc_pmc/impex bc_pmc.xsd http://www.intershop.com/xml/ns/enfinity/6.5/core/impex-dt dt.xsd">
${[containerXml, assignmentsXml, componentsXml].filter(Boolean).join("\n")}
</enfinity>`;
}

export function buildDisplayName(name: string, until: string): string {
  // "Bureaux et tables" → "BUREAUX-ET-TABLES"
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9-]/g, "");

  // "2026-05-29" → "0526"
  const mmyy = buildMmYy(until);

  return `${slug}-${mmyy}`;
}

function buildMmYy(dateIso: string): string {
  // dateIso = "2026-05-29"
  const parts = dateIso.split("-");
  if (parts.length < 3) return "";
  const mm = parts[1];
  const yy = parts[0].slice(-2);
  return `${mm}${yy}`;
}

function buildHtmlValue(banner: { name: string; link: string; image: string }): string {
  const imgSrc = `${banner.image}`;
  const html =
    `<article class="pt-1 mt-pix-5 pb-1 mb-pix-5">` +
    `<a href="${banner.link}">` +
    `<picture>` +
    `<source srcset="${imgSrc}" type="image/webp"/>` +
    `<img src="${imgSrc}" alt="${banner.name}" width="100%"/>` +
    `</picture>` +
    `</a>` +
    `</article>`;
  return `<![CDATA[${html}]]>`;
}

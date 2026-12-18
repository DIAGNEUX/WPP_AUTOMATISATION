import type { BonsPlansData } from "./parser";

// Slot fixe — ne change jamais
const SLOT_DEFINITION = "app_sf_responsive_cm:slot.staticPage.content.pagelet2-Slot";
const SLOT_PARENT_PAGELET_ID = "cmp_20201117_094051";
const SLOT_DOMAIN = "RAJA-JPG";

function getParisTzOffsetForDate(dateStr: string): string {
  const date = new Date(`${dateStr}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    timeZoneName: "longOffset",
  }).formatToParts(date);
  const offsetPart = parts.find((p) => p.type === "timeZoneName");
  return offsetPart?.value.includes("+02") ? "+02:00" : "+01:00";
}

function getParisTzOffset(): string {
  return getParisTzOffsetForDate(new Date().toISOString().slice(0, 10));
}

function buildTimestampSuffix(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${date}_${time}`;
}

function buildComponentId(suffix: string): string {
  return `AtlasBP_${suffix}`;
}

function buildSlotId(suffix: string): string {
  return `SlotId_${suffix}`;
}

function buildComponentValidFrom(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const offset = getParisTzOffset();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:00${offset}`;
}

function buildSlotValidFrom(dateIso: string): string {
  const offset = getParisTzOffsetForDate(dateIso);
  return `${dateIso}T00:02:00${offset}`;
}

function buildSlotValidTo(dateIso: string): string {
  const offset = getParisTzOffsetForDate(dateIso);
  return `${dateIso}T23:59:00${offset}`;
}

const CSS_STATIC = `.bons-plans__banner { background: #014A94; } .bons-plans__banner__content__button.button__primary-white { border-color: #014A94; } .container button { color: white; background-color: #014a94; border: 1px solid #014a94; text-transform: uppercase; padding: 5px 10px; cursor: pointer; border-radius: 5px; font-size: 1.2rem; font-weight: 700; margin-right: 5px; margin-bottom: 5px; transition: all .3s ease; } .carousel-controls button { color: white; border: 1px solid white; } .active { background-color: transparent !important; color: #014a94 !important; }`;

const JS_STATIC = `var filter = ['all'];
function filterCards(category) {
    var last = filter[filter.length - 1];
    var cards = document.getElementsByClassName("bons-plans__item card");
    document.getElementById(category).className += "active";
    document.getElementById(last).classList.remove("active");
    filter.push(category);
    for (var i = 0; i < cards.length; i++) {
        if (category === "all" || cards[i].classList.contains(category)) {
            cards[i].style.display = "flex";
        } else {
            cards[i].style.display = "none";
        }
    }
}`;

function buildImageUrl(raw: string): string {
  const base = raw.replace(/\?.*$/, "").trim();
  return `${base}?wid=510`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildHtml(data: BonsPlansData): string {
  const { global, banners } = data;

  // Boutons filtre : déduits des banners dans leur ordre d'apparition (premier vu = premier bouton)
  const seenClasses = new Set<string>();
  const filterButtons: { cssClass: string; label: string }[] = [];
  for (const b of banners) {
    if (b.filtre && !seenClasses.has(b.filtre)) {
      seenClasses.add(b.filtre);
      filterButtons.push({ cssClass: b.filtre, label: b.filtreLabel });
    }
  }

  const filterButtonsHtml = filterButtons
    .map(
      (f) =>
        `            <button id="${f.cssClass}" onclick="filterCards('${f.cssClass}')"> ${f.label} </button>`
    )
    .join("\n");

  const cardsHtml = banners
    .map((banner) => {
      const catClass = banner.filtre ? ` ${banner.filtre}` : "";
      const imgUrl = buildImageUrl(banner.image);
      return `                <div class="bons-plans__item card${catClass}">
                    <div class="bons-plans__item__img">
                        <a href="${banner.lien}">
                            <picture>
                                <source srcset="${imgUrl}" type="image/webp" />
                                <img src="${imgUrl}" alt="${banner.titre}" />
                            </picture>
                        </a>
                    </div>
                    <div class="bons-plans__item__text">
                        <p class="bons-plans__item__text__title card__title">${banner.titre}</p>
                        <p class="bons-plans__item__text__desc card__desc">${banner.sousTitre}</p>
                        <a class="button__primary bons-plans__item__text__button card__button" href="${banner.lien}"> Profitez-en ! </a>
                    </div>
                </div>`;
    })
    .join("\n");

  return `<div class="bons-plans">
        <div class="container">
            <button id="all" class="active" onclick="filterCards('all')">Tous</button>
${filterButtonsHtml}
            <div class="card-list flex mt-5">
${cardsHtml}
            </div>
        </div>
    </div>`;
}

export function generateBonsPlansXml(data: BonsPlansData): string {
  const suffix = buildTimestampSuffix();
  const componentId = buildComponentId(suffix);
  const slotId = buildSlotId(suffix);
  const componentValidFrom = buildComponentValidFrom();
  const slotValidFrom = buildSlotValidFrom(data.global.from);
  const slotValidTo = buildSlotValidTo(data.global.until);
  const displayName = `Catégorie - ${data.global.from} - ${data.global.until}`;
  const htmlValue = escapeXml(buildHtml(data));

  return `<enfinity xmlns="http://www.intershop.com/xml/ns/enfinity/6.5/bc_pmc/impex"
    xmlns:dt="http://www.intershop.com/xml/ns/enfinity/6.5/core/impex-dt"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
    xsi:schemaLocation="http://www.intershop.com/xml/ns/enfinity/6.5/bc_pmc/impex bc_pmc.xsd
                        http://www.intershop.com/xml/ns/enfinity/6.5/core/impex-dt dt.xsd">
    <pagelet-slot-assignment id="${slotId}">
        <slot definition-name="${SLOT_DEFINITION}" parent-pagelet-id="${SLOT_PARENT_PAGELET_ID}" domain="${SLOT_DOMAIN}"/>
        <pagelet id="${componentId}" domain="${SLOT_DOMAIN}"/>
        <position>2</position>
        <valid-from>${slotValidFrom}</valid-from>
        <valid-to>${slotValidTo}</valid-to>
        <online>true</online>
    </pagelet-slot-assignment>
    <pagelet-component id="${componentId}">
        <definition-name>rajasmart_app_sf_base:component.common.rajasmart.freestyle.pagelet2-Component</definition-name>
        <display-name xml:lang="fr-FR">${displayName}</display-name>
        <valid-from>${componentValidFrom}</valid-from>
        <online>true</online>
        <author business-partner-no="00009851" domain="RAJA" />
        <configuration-parameters>
            <configuration-parameter name="CSSInternal">
                <definition-name>rajasmart_app_sf_base:component.common.rajasmart.freestyle.pagelet2-Component-CSSInternal</definition-name>
                <value name="CSSInternal" xml:lang="fr-FR">${escapeXml(CSS_STATIC)}</value>
            </configuration-parameter>
            <configuration-parameter name="HTML">
                <definition-name>rajasmart_app_sf_base:component.common.rajasmart.freestyle.pagelet2-Component-HTML</definition-name>
                <value name="HTML" xml:lang="fr-FR">${htmlValue}</value>
            </configuration-parameter>
            <configuration-parameter name="JSInternal">
                <definition-name>rajasmart_app_sf_base:component.common.rajasmart.freestyle.pagelet2-Component-JSInternal</definition-name>
                <value name="JSInternal" xml:lang="fr-FR">${escapeXml(JS_STATIC)}</value>
            </configuration-parameter>
        </configuration-parameters>${data.global.segments.length > 0 ? `
        <pagelet-user-group-assignments>
${data.global.segments.map((s) => `            <user-group id="${s}" domain="RAJA-JPG-Anonymous"/>`).join("\n")}
        </pagelet-user-group-assignments>` : ""}
    </pagelet-component>
</enfinity>`;
}

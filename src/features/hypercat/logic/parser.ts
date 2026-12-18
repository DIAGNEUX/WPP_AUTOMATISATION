import * as XLSX from "xlsx";

export interface HypercatGlobal {
  from: string;
  until: string;
  segments: string[];
}

export interface HypercatBanner {
  name: string;
  page: string;
  link: string;
  image: string;
  entryPoint: string;
  id: string;
  ignored?: boolean;
}

export interface HypercatSharedBanner {
  name: string;
  link: string;
  image: string;
}

export interface HypercatData {
  global: HypercatGlobal;
  banners: HypercatBanner[];
  // Bannières communes à toutes les catégories, dans l'ordre de l'Excel (Boutique cadeaux, Bons plans)
  sharedBanners: HypercatSharedBanner[];
}

const ENTRY_POINTS: Record<string, string> = {
  C03: "cmp_20261214_105859",
  C04: "cmp_20261215_152924",
  C01: "cmp_20261117_111508",
  C0106: "categoryinclude.card.top.banner-IncludeCategory-C0106-C01",
  C05: "cmp_20261125_094916",
  C07: "cmp_20261214_141023",
  C06: "cmp_20261124_103259",
  C08: "cmp_20261124_120351",
  C02: "cmp_20261214_164703",
  C0118: "categoryinclude.card.top.banner-IncludeCategory-C0118-C01",
};

const CATEGORY_NAMES: Record<string, string[]> = {
  C03: ["Bureaux et tables"],
  C04: ["Mobilier et agencement"],
  C01: ["Fournitures de bureau"],
  C0106: ["Classement et archivage"],
  C05: ["Matériel informatique"],
  C07: ["Courrier et expédition"],
  C06: ["Pause et alimentation"],
  C08: ["Entretien et services généraux"],
  C02: ["Fauteuils et chaises de bureau"],
  C0118: ["Papeterie"],
  C73: ["Cartouches et toners", "Cartouches d'encre toner"],
};

const MONTH_NAMES: [string, string][] = [
  ["janvier",   "01"],
  ["fevrier",   "02"],
  ["mars",      "03"],
  ["avril",     "04"],
  ["mai",       "05"],
  ["juin",      "06"],
  ["juillet",   "07"],
  ["aout",      "08"],
  ["septembre", "09"],
  ["octobre",   "10"],
  ["novembre",  "11"],
  ["decembre",  "12"],
];

function resolveMonth(raw: string): string | undefined {
  const normalized = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\./g, "")
    .trim();
  const match = MONTH_NAMES.find(([name]) => name.startsWith(normalized));
  return match?.[1];
}

export function parseHypercatExcel(workbook: XLSX.WorkBook): HypercatData {
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 }) as unknown[][];

  const global: HypercatGlobal = {
    from: "",
    until: "",
    segments: [],
  };

  const banners: HypercatBanner[] = [];

  // ===== PARSE GLOBAL =====
  for (let i = 0; i < data.length; i++) {
    const row = data[i];

    for (let j = 0; j < row.length; j++) {
      const cell = normalize(row[j]);

      if (cell.includes("from:")) {
        global.from = formatExcelDate(row[j + 1]);
      }

      if (cell.includes("until:")) {
        global.until = formatExcelDate(row[j + 1]);
      }

      if (cell.includes("customer segments")) {
        const nextRow = data[i + 1];
        const text = String(getFirstValue(nextRow));

        global.segments = text
          .split("+")
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }
  }

  // ===== PARSE BANNERS =====
  for (let i = 0; i < data.length; i++) {
    const row = data[i];

    for (let col = 0; col < row.length; col++) {
      const cellRaw = row[col];
      const cell = normalize(cellRaw);

      if (/^banner\s*\d+\s*:/i.test(cell)) {
        const name = extractBannerName(String(cellRaw ?? ""));
        const nextHeader = row.findIndex((value, index) =>
          index > col && /^banner\s*\d+\s*:/i.test(normalize(value))
        );
        const endCol = nextHeader === -1 ? undefined : nextHeader;

        const banner: HypercatBanner = {
          name,
          page: "",
          link: "",
          image: "",
          entryPoint: "",
          id: "",
        };

        // ===== SCAN PAR COLONNE =====
        for (let k = i; k < data.length; k++) {
          const currentRow = data[k];
          if (k !== i && currentRow.some((value) => /^banner\s*\d+\s*:/i.test(normalize(value)))) {
            break;
          }

          const label = normalize(getFirstValue(currentRow.slice(col, endCol)));

          if (label.includes("sur la page")) {
            banner.page = getFirstValue(data[k + 1]?.slice(col, endCol));
          }

          if (label.includes("redirection")) {
            banner.link = getFirstValue(data[k + 1]?.slice(col, endCol));
          }

          if (label.includes("link or name")) {
            banner.image = getFirstValue(data[k + 1]?.slice(col, endCol));
          }
        }

        const resolved = resolveCategory(banner);
        banner.entryPoint = resolved.entryPoint;
        banner.ignored = resolved.ignored;
        banner.id = generateId();

        banners.push(banner);
      }
    }
  }

  return { global, banners, sharedBanners: parseSharedBanners(data) };
}

function parseSharedBanners(data: unknown[][]): HypercatSharedBanner[] {
  const shared: HypercatSharedBanner[] = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (row.some((value) => /^banner\s*\d+\s*:/i.test(normalize(value)))) break;

    for (let col = 0; col < row.length; col++) {
      if (!normalize(row[col]).startsWith("image ")) continue;

      const image = getFirstValue(data[i + 1]?.slice(col, col + 1));
      let link = "";
      for (let k = i + 1; k <= i + 5 && k < data.length; k++) {
        if (normalize(data[k]?.[col]).includes("redirection")) {
          link = getFirstValue(data[k + 1]?.slice(col, col + 1));
          break;
        }
      }

      // Le titre est au-dessus de l'étiquette, dans la même colonne ou la suivante (cellule fusionnée)
      let name = "";
      for (let r = i - 1; r >= 0 && !name; r--) {
        name = getFirstValue(data[r]?.slice(col, col + 2)).trim();
      }

      shared.push({ name, link: link.trim(), image: image.trim() });
    }
  }

  return shared;
}

// ===== HELPERS =====

function normalize(value: unknown): string {
  return (value ?? "")
    .toString()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCategoryName(value: string): string {
  return normalize(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function resolveCategory(banner: HypercatBanner): { entryPoint: string; error?: string; ignored?: boolean } {
  if (!banner.name.trim()) {
    return { entryPoint: "", error: "Nom de catégorie manquant." };
  }
  const normalizedName = normalizeCategoryName(banner.name);
  const knownName = Object.values(CATEGORY_NAMES).some((names) =>
    names.some((name) => normalizeCategoryName(name) === normalizedName)
  );
  if (!knownName) {
    return { entryPoint: "", ignored: true };
  }

  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(banner.page.trim(), "https://www.mondoffice.fr").pathname);
  } catch {
    return { entryPoint: "", error: "URL « Sur la page » invalide." };
  }
  const match = pathname.match(/\/([^/]+)_(C\d+)\.html$/i);
  if (!match) {
    return { entryPoint: "", error: "ID catégorie introuvable dans « Sur la page »." };
  }
  const categoryId = match[2].toUpperCase();
  const names = CATEGORY_NAMES[categoryId] ?? [match[1]];
  if (!names.some((name) => normalizeCategoryName(name) === normalizeCategoryName(banner.name))) {
    return { entryPoint: "", error: `Nom « ${banner.name} » incohérent avec ${categoryId} (attendu : ${names.join(" / ")}).` };
  }
  const entryPoint = ENTRY_POINTS[categoryId];
  if (!entryPoint) {
    return { entryPoint: "", error: `Point d'entrée Intershop à confirmer pour ${categoryId} (« ${banner.name} »).` };
  }
  return { entryPoint };
}

export function getHypercatErrors(data: HypercatData): string[] {
  if (data.banners.length === 0) return ["Aucune bannière détectée dans le fichier Excel."];
  const errors: string[] = [];
  if (data.banners.every((banner) => banner.ignored)) {
    errors.push("Aucune bannière reconnue à exporter.");
  }
  if (data.sharedBanners.length !== 2) {
    errors.push("Bannières « Boutique cadeaux » et « Bons plans » introuvables dans l'Excel.");
  }
  for (const shared of data.sharedBanners) {
    if (!shared.name || !shared.image || !shared.link) {
      errors.push(`${shared.name || "Bannière commune"} : image ou redirection manquante.`);
    }
  }
  const seen = new Set<string>();
  for (const banner of data.banners) {
    if (banner.ignored) continue;
    const resolved = resolveCategory(banner);
    if (resolved.error) {
      errors.push(`${banner.name} : ${resolved.error}`);
    } else if (banner.entryPoint !== resolved.entryPoint) {
      errors.push(`${banner.name} : point d'entrée incohérent avec la catégorie.`);
    } else if (seen.has(banner.entryPoint)) {
      errors.push(`${banner.name} : catégorie présente plusieurs fois.`);
    }
    if (resolved.entryPoint) seen.add(resolved.entryPoint);
  }
  return errors;
}

function getFirstValue(row: unknown[] | undefined): string {
  if (!row) return "";
  const found = row.find((c) => c != null && String(c).trim() !== "");
  return found != null ? String(found) : "";
}

function extractBannerName(cell: string): string {
  const parts = cell.split(":");
  return parts[1] ? parts[1].trim() : cell;
}

function generateId(): string {
  return "atlas_" + Date.now() + "_" + Math.floor(Math.random() * 1_000_000);
}

function formatExcelDate(value: unknown): string {
  if (typeof value === "number") {
    const date = XLSX.SSF.parse_date_code(value);
    const year = date.y;
    const month = String(date.m).padStart(2, "0");
    const day = String(date.d).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  if (typeof value === "string") {
    // Format "25-avr" → "2026-04-25"
    const match = value.trim().match(/^(\d{1,2})[- ]([a-zéûôàâèùîï]+)\.?$/i);
    if (match) {
      const day = match[1].padStart(2, "0");
      const monthKey = match[2].toLowerCase().replace(/\./g, "");
      const month = resolveMonth(monthKey);
      if (month) {
        const currentMonth = new Date().getMonth() + 1;
        const currentYear = new Date().getFullYear();
        const year = parseInt(month, 10) < currentMonth ? currentYear + 1 : currentYear;
        return `${year}-${month}-${day}`;
      }
    }
    return value;
  }

  return String(value ?? "");
}

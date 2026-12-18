import * as XLSX from "xlsx";

export interface BonsPlansGlobal {
  from: string;
  until: string;
  segments: string[];
}

export interface BonPlan {
  titre: string;
  sousTitre: string;
  lien: string;
  filtre: string; 
  filtreLabel: string;
  image: string;
}

export interface BonsPlansData {
  global: BonsPlansGlobal;
  banners: BonPlan[];
}

// Génère une classe CSS à partir de n'importe quel nom de filtre Excel
export function slugifyFilter(raw: string): string {
  return (
    "cat-" +
    raw
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") // supprime les accents
      .replace(/[^a-z0-9\s-]/g, "")   // garde lettres, chiffres, espaces, tirets
      .trim()
      .replace(/\s+/g, "-")            // espaces → tirets
  );
}

// Convertit "MATÉRIEL INFORMATIQUE" → "Matériel informatique"
export function toSentenceCase(raw: string): string {
  const lower = raw.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function cell(row: unknown[] | undefined, col: number): string {
  if (!row || row[col] == null) return "";
  return String(row[col]).trim();
}

function normalize(value: unknown): string {
  return (value ?? "")
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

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

function formatDate(value: unknown, date1904 = false): string {
  if (typeof value === "number") {
    const date = XLSX.SSF.parse_date_code(value, { date1904 });
    if (date) {
      return `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
    }
  }
  // Cellule date Excel (cellDates: true) → objet Date JavaScript
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  // Fallback : texte "27-juin" → "2026-06-27"
  if (typeof value === "string") {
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

export function parseBonsPlansExcel(workbook: XLSX.WorkBook): BonsPlansData {
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 }) as unknown[][];
  const date1904 = !!workbook.Workbook?.WBProps?.date1904;

  const global: BonsPlansGlobal = { from: "", until: "", segments: [] };
  const banners: BonPlan[] = [];

  let currentBannerCols: number[] = [];
  const acc: Record<number, Partial<BonPlan>> = {};
  let nextRowIs: "titre" | "soustitre" | "lien" | "filtre" | "image" | null = null;

  // Pousse les banners accumulés dans le tableau final, puis vide acc
  function flushAcc() {
    for (const col of currentBannerCols) {
      const b = acc[col];
      if (b?.titre) {
        banners.push({
          titre:       b.titre       ?? "",
          sousTitre:   b.sousTitre   ?? "",
          lien:        b.lien        ?? "",
          filtre:      b.filtre      ?? "",
          filtreLabel: b.filtreLabel ?? "",
          image:       (b.image      ?? "").replace(/\?wid=\d+$/, ""),
        });
      }
      delete acc[col];
    }
  }

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const label = normalize(cell(row, 1));

    // ===== DATES GLOBALES =====
    if (label === "from:") {
      global.from = formatDate(row[2], date1904);
      for (let j = 2; j < row.length; j++) {
        if (normalize(row[j]).includes("until")) {
          global.until = formatDate(row[j + 1], date1904);
          break;
        }
      }
      continue;
    }

    // ===== SEGMENTS =====
    if (label.includes("customer segment")) {
      const nextRow = data[i + 1];
      const raw = nextRow ? String(nextRow.find((c) => c != null && String(c).trim() !== "") ?? "") : "";
      global.segments = raw
        .split("+")
        .map((s) => s.trim())
        .filter(Boolean);
      continue;
    }

    // ===== DÉTECTION DYNAMIQUE DES COLONNES BANNER =====
    // Une ligne de headers banner contient au moins une cellule qui commence par "banner"
    const isBannerRow = row.some((c) => normalize(c).startsWith("banner"));
    if (isBannerRow) {
      flushAcc(); // flush le groupe précédent avant de démarrer le nouveau
      currentBannerCols = [];
      for (let j = 0; j < row.length; j++) {
        if (normalize(row[j]).startsWith("banner")) {
          currentBannerCols.push(j);
          acc[j] = {};
        }
      }
      nextRowIs = null;
      continue;
    }

    // Ignorer les lignes avant le premier groupe de banners
    if (currentBannerCols.length === 0) continue;

    // ===== IDENTIFICATION DES LIGNES D'ÉTIQUETTES =====
    // "sous-titre" avant "titre" pour éviter le faux match
    if (label.includes("sous-titre") || label.includes("sous titre")) {
      nextRowIs = "soustitre";
      continue;
    }
    if (label.includes("titre")) {
      nextRowIs = "titre";
      continue;
    }
    if (label === "link:") {
      nextRowIs = "lien";
      continue;
    }
    if (label.includes("filter")) {
      nextRowIs = "filtre";
      continue;
    }
    if (label.includes("link or name")) {
      nextRowIs = "image";
      continue;
    }

    // ===== LIGNES DE DONNÉES =====
    if (nextRowIs !== null) {
      for (const col of currentBannerCols) {
        const value = cell(row, col).trim();

        if (nextRowIs === "filtre") {
          // Filter? à col, nom filtre à col+2
          const filterYesNo = normalize(row[col]);
          const filterName = cell(row, col + 2);
          if (filterYesNo === "yes" && filterName) {
            acc[col].filtre = slugifyFilter(filterName);
            acc[col].filtreLabel = toSentenceCase(filterName);
          } else {
            acc[col].filtre = acc[col].filtre ?? "";
            acc[col].filtreLabel = acc[col].filtreLabel ?? "";
          }
        } else if (value) {
          if (nextRowIs === "titre")     acc[col].titre     = value;
          if (nextRowIs === "soustitre") acc[col].sousTitre = value;
          if (nextRowIs === "lien")      acc[col].lien      = value;
          if (nextRowIs === "image")     acc[col].image     = value;
        }
      }
      nextRowIs = null;
    }
  }

  flushAcc(); // flush le dernier groupe
  return { global, banners };
}

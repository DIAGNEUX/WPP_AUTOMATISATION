import * as XLSX from "xlsx";

export type RajafoliesParsedEntry = {
  rawTitle: string;
  title: string;
  id: string;
  amount: number | null;
  thresholdText: string;
  description: string;
  detailedDescription: string;
  badge: string;
  codePromo: string;
  codeInstruction: string;
  detailsCta: string;
  legalMentions: string;
  image: string;
  imageLarge: string;
  logo: string;
  giftLabel: string;
  slider: string[];
};

export type RajafoliesParsedWorkbook = {
  giftEntries: RajafoliesParsedEntry[];
  mainBannerEntries: RajafoliesParsedEntry[];
  modalConditions: string;
  sourceSheetName: string;
};

export type RajafoliesCountryDetection = {
  country: string | null;
  source: "filename" | "sheet" | "workbook" | null;
};

const COUNTRY_NAMES: Record<string, string[]> = {
  FR: ["france", "french", "francais"],
  ES: ["espagne", "spain", "espana", "spanish", "espanol"],
  IT: ["italie", "italy", "italia", "italian", "italiano"],
  DE: ["allemagne", "germany", "deutschland", "german", "deutsch"],
  DEAT: ["deat", "autriche allemagne"],
  AT: ["autriche", "austria", "austrian"],
  CHFR: ["suisse francais", "suisse français"],
  CHDE: ["suisse allemand"],
  PT: ["portugal", "portugues", "portuguese"],
  NL: ["pays bas", "netherlands", "nederland", "dutch", "nederlands"],
  PL: ["pologne", "poland", "polska", "polish"],
  CZ: ["tchequie", "czechia", "czech republic", "czech"],
  DK: ["danemark", "denmark", "danmark", "danish"],
  NO: ["norvege", "norway", "norge", "norwegian"],
  UK: ["royaume uni", "united kingdom", "great britain", "english"],
};

function findCountryInText(value: string, countryOptions: string[]): string | null {
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const countries = [...countryOptions].sort((left, right) => right.length - left.length);

  for (const country of countries) {
    const code = country.toLowerCase();
    if (code.length > 2) {
      const codePattern = new RegExp(`(?:^|[^a-z0-9])${code}(?:$|[^a-z0-9])`, "u");
      if (codePattern.test(normalized)) return country;
    } else {
      const uppercaseCodePattern = new RegExp(`(?:^|[^A-Za-z0-9])${code.toUpperCase()}(?:$|[^A-Za-z0-9])`, "u");
      const lowercasePrefixPattern = new RegExp(`^${code}(?:[-_. ]|$)`, "iu");
      if (uppercaseCodePattern.test(value) || lowercasePrefixPattern.test(value)) return country;
    }
  }

  const matches: string[] = [];
  for (const country of countries) {
    const names = COUNTRY_NAMES[country] || [];
    if (names.some((name) => normalized.includes(name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")))) {
      matches.push(country);
    }
  }

  return matches.length === 1 ? matches[0] : null;
}

function findCountryFromWorkbook(workbook: XLSX.WorkBook, countryOptions: string[]): string | null {
  const countryFields = new Set(["country", "country code", "pays", "code pays", "pais", "codigo pais", "paese", "land"]);
  const languageFields = new Set(["language", "langue", "idioma", "lingua", "sprache"]);

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: "", blankrows: false }) as unknown[][];

    for (const row of rows) {
      for (let column = 0; column < row.length; column += 1) {
        const field = normalizeLabel(row[column]);
        if (!countryFields.has(field) && !languageFields.has(field)) continue;
        const country = findCountryInText(getRowValue(row, column + 1), countryOptions);
        if (country) return country;
      }
    }
  }

  return null;
}

export function detectRajafoliesCountry(
  filename: string,
  sheetName: string,
  countryOptions: string[],
  workbook?: XLSX.WorkBook,
): RajafoliesCountryDetection {
  const countryFromFilename = findCountryInText(filename, countryOptions);
  if (countryFromFilename) return { country: countryFromFilename, source: "filename" };

  const countryFromSheet = findCountryInText(sheetName, countryOptions);
  if (countryFromSheet) return { country: countryFromSheet, source: "sheet" };

  if (workbook) {
    const countryFromWorkbook = findCountryFromWorkbook(workbook, countryOptions);
    if (countryFromWorkbook) return { country: countryFromWorkbook, source: "workbook" };
  }

  return { country: null, source: null };
}

type LaneEntry = RajafoliesParsedEntry;

type LaneParseResult = {
  entries: LaneEntry[];
  modalConditions: string;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function fixMojibake(input: string): string {
  let result = input;
  const badChars = (value: string) => (value.match(/[Ãâ�]/g) || []).length;

  if (/[Ãâ�]/.test(result)) {
    try {
      const decoded = decodeURIComponent(escape(result));
      if (badChars(decoded) < badChars(result)) {
        result = decoded;
      }
    } catch {
      // Ignore decode failures and keep original text.
    }
  }

  return result.replace(/\u00A0/g, " ");
}

export function sanitizeText(value: unknown): string {
  return fixMojibake(String(value ?? "")).trim();
}

function isImageUrl(value: string): boolean {
  return /^(https?:\/\/|\/)/iu.test(value);
}

function getImageUrl(value: string): string {
  const imageUrl = sanitizeText(value);
  return isImageUrl(imageUrl) ? imageUrl : "";
}

function getImageUrls(value: string): string[] {
  return value.split(/\r?\n/u).map(getImageUrl).filter(Boolean);
}

function normalizeLabel(value: unknown): string {
  return sanitizeText(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[!:]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeLegalMention(value: string): string {
  return sanitizeText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getRowValue(row: unknown[], valueCol: number, endCol = row.length): string {
  for (let col = valueCol; col < Math.min(endCol, row.length); col += 1) {
    const text = sanitizeText(row[col]);
    if (text) return text;
  }
  return "";
}

function parseAmount(value: string): number | null {
  const match = value.replace(/\u00A0/g, " ").match(/(\d[\d\s.,]*)/);
  if (!match) return null;
  const normalized = match[1].replace(/[^\d]/g, "");
  return normalized ? Number(normalized) : null;
}

function isImageLabel(label: string): boolean {
  return label.startsWith("image") || label.includes(" image") || label === "visuel";
}

function isLargeImageLabel(label: string): boolean {
  return label.includes("large") || label.includes("desktop") || label.includes("grand");
}

function isSliderLabel(label: string): boolean {
  return label.includes("slider") || label.includes("visuel") || label.includes("popin");
}

function createEmptyLaneEntry(title = ""): LaneEntry {
  return {
    rawTitle: title,
    title: "",
    id: "",
    amount: null,
    thresholdText: "",
    description: "",
    detailedDescription: "",
    badge: "",
    codePromo: "",
    codeInstruction: "",
    detailsCta: "",
    legalMentions: "",
    image: "",
    imageLarge: "",
    logo: "",
    giftLabel: "",
    slider: [],
  };
}

function pushLaneEntry(target: LaneEntry[], current: LaneEntry | null) {
  if (!current) return;
  const hasContent = Boolean(
    current.rawTitle
    || current.title
    || current.description
    || current.detailedDescription
    || current.image
    || current.imageLarge
    || current.logo
    || current.slider.length
    || current.codePromo
    || current.codeInstruction
    || current.legalMentions,
  );
  if (!hasContent) return;
  target.push({
    ...current,
    slider: current.slider.filter(Boolean),
  });
}

function parseLane(rows: unknown[][], labelCol: number, valueCol: number, endCol = rows[0]?.length ?? valueCol + 1): LaneParseResult {
  const entries: LaneEntry[] = [];
  let current: LaneEntry | null = null;
  let modalConditions = "";

  for (const row of rows) {
    const label = normalizeLabel(row[labelCol]);
    const value = getRowValue(row, valueCol, endCol);
    if (!label && !value) continue;

    if (/^gift\s+\d+$/i.test(label)) {
      pushLaneEntry(entries, current);
      current = createEmptyLaneEntry();
      continue;
    }

    if (label === "gift name" || label === "name of gift") {
      if (!current) current = createEmptyLaneEntry(value);
      else if (!current.rawTitle) current.rawTitle = value;
      else {
        pushLaneEntry(entries, current);
        current = createEmptyLaneEntry(value);
      }
      continue;
    }

    if (label === "mainbanner" || label === "main banner") {
      pushLaneEntry(entries, current);
      current = createEmptyLaneEntry(value);
      continue;
    }

    if (label === "title") {
      if (current) current.title = value;
      else current = createEmptyLaneEntry(value);
      continue;
    }

    if (label === "ml" && value) {
      modalConditions = value;
      continue;
    }

    if (!current) continue;

    if (label === "description") {
      if (current.description) current.detailedDescription = value;
      else current.description = value;
      continue;
    }

    if (label === "amount" || label === "threshold") {
      current.thresholdText = value;
      current.amount = parseAmount(value);
      continue;
    }

    if (label === "badge") {
      current.badge = value;
      continue;
    }

    if (label.includes("code to enter in the basket") || label === "text") {
      current.codeInstruction = value;
      continue;
    }

    if (label === "code action" || label === "code promo" || label === "promo code" || label === "gift promo code") {
      current.codePromo = value;
      continue;
    }

    if (label.startsWith("cta") && label.includes("see details")) {
      current.detailsCta = value;
      continue;
    }

    if (label === "legal mentions" || label === "legal mention") {
      current.legalMentions = value;
      continue;
    }

    if (label === "id" || label === "banner id" || label === "mainbanner id" || label === "main banner id") {
      current.id = value;
      continue;
    }

    if (label === "logo" || label === "brand logo") {
      current.logo = getImageUrl(value);
      continue;
    }

    if (isImageLabel(label)) {
      const imageValues = getImageUrls(value);
      if (!imageValues.length) continue;

      if (isLargeImageLabel(label) && !current.imageLarge) {
        current.imageLarge = imageValues[0];
        current.slider.push(...imageValues.slice(1));
      } else if (!current.image) {
        current.image = imageValues[0];
        current.slider.push(...imageValues.slice(1));
      } else {
        current.slider.push(...imageValues);
      }
      continue;
    }

    if (isSliderLabel(label)) {
      current.slider.push(...getImageUrls(value));
      continue;
    }
  }

  pushLaneEntry(entries, current);
  return { entries, modalConditions };
}

function getSheetName(workbook: XLSX.WorkBook): string {
  return workbook.SheetNames.find((name) => /gift template/i.test(name)) || workbook.SheetNames[0] || "";
}

export function parseRajafoliesWorkbook(workbook: XLSX.WorkBook): RajafoliesParsedWorkbook {
  const sourceSheetName = getSheetName(workbook);
  if (!sourceSheetName) {
    throw new Error("Aucune feuille exploitable trouvée dans le fichier.");
  }

  const worksheet = workbook.Sheets[sourceSheetName];
  if (!worksheet) {
    throw new Error("La feuille source est introuvable.");
  }

  const rows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: "",
    blankrows: false,
    raw: false,
  }) as unknown[][];

  const hasBriefGiftLane = rows.some((row) => normalizeLabel(row[9]) === "name of gift");
  const giftLane = hasBriefGiftLane ? parseLane(rows, 9, 10, 12) : parseLane(rows, 13, 14, 17);
  const popInLane = hasBriefGiftLane ? parseLane(rows, 12, 13, 17) : null;
  const mainBannerLane = parseLane(rows, 17, 18);
  const parsedGiftEntries = giftLane.entries.map((entry, index) => {
    const popInEntry = popInLane?.entries[index];
    if (!popInEntry) return entry;
    return {
      ...entry,
      title: popInEntry.title || entry.title,
      amount: popInEntry.amount ?? entry.amount,
      thresholdText: popInEntry.thresholdText || entry.thresholdText,
      detailedDescription: popInEntry.description || popInEntry.detailedDescription || entry.detailedDescription,
      badge: popInEntry.badge || entry.badge,
      codePromo: popInEntry.codePromo || entry.codePromo,
      codeInstruction: popInEntry.codeInstruction || entry.codeInstruction,
      detailsCta: popInEntry.detailsCta || entry.detailsCta,
      legalMentions: popInEntry.legalMentions || entry.legalMentions,
      image: entry.image,
      imageLarge: popInEntry.imageLarge || popInEntry.image || entry.imageLarge,
      logo: popInEntry.logo || entry.logo,
      slider: popInEntry.slider.length
        ? popInEntry.slider
        : popInEntry.image
          ? [popInEntry.image]
          : entry.slider,
    };
  });

  const giftLegalMentions = parsedGiftEntries.map((entry) => sanitizeText(entry.legalMentions));
  const nonEmptyGiftLegalMentions = giftLegalMentions.filter(Boolean);
  const uniqueGiftLegalMentions = new Set(nonEmptyGiftLegalMentions.map(normalizeLegalMention));
  const hasCommonLegalMentions = parsedGiftEntries.length > 0
    && nonEmptyGiftLegalMentions.length === parsedGiftEntries.length
    && uniqueGiftLegalMentions.size === 1;
  const giftEntries = hasCommonLegalMentions
    ? parsedGiftEntries.map((entry) => ({ ...entry, legalMentions: "", giftLabel: "" }))
    : parsedGiftEntries;

  return {
    giftEntries,
    mainBannerEntries: mainBannerLane.entries,
    modalConditions: hasCommonLegalMentions
      ? nonEmptyGiftLegalMentions[0]
      : giftLane.modalConditions || popInLane?.modalConditions || "",
    sourceSheetName,
  };
}

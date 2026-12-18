import * as XLSX from "xlsx";

export type ProcessStatus = "info" | "success" | "warning" | "error";

export type ProcessedWorkbookResult = {
  rows: (string | number)[][];
  changed: number;
  scanned: number;
  fileName: string;
  generatedCategoryName: string;
  sortKey: string;
  usedGeneratedSortKey: boolean;
  resolvedCategoryId: string;
  usedExistingCategoryId: boolean;
  displayName: string;
  metaTitle: string;
  shortLink: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerColor: string;
  textColor: string;
  bannerImageDesktop: string;
  bannerImageMobile: string;
  imagePath: string;
  bannerHtml: string;
};

export type BatchProcessResult = {
  csv: string;
  filename: string;
  filesCount: number;
  totalChanged: number;
  totalScanned: number;
  generatedSortKeys: string[];
  processedFiles: Array<{
    fileName: string;
    changed: number;
    scanned: number;
    generatedCategoryName: string;
    sortKey: string;
    usedGeneratedSortKey: boolean;
    resolvedCategoryId: string;
    usedExistingCategoryId: boolean;
    displayName: string;
    metaTitle: string;
    shortLink: string;
    bannerTitle: string;
    bannerSubtitle: string;
    bannerColor: string;
    textColor: string;
    bannerImageDesktop: string;
    bannerImageMobile: string;
    imagePath: string;
    bannerHtml: string;
  }>;
};

export type ProcessMiniCornerOptions = {
  categoryIdBySortKey?: Record<string, string>;
  existingCategoryIds?: string[];
};

function safeString(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function removeAccents(input: unknown): string {
  return safeString(input)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatProductLabel(value: unknown): string {
  const normalizedValue = safeString(value).trim();
  if (!normalizedValue) return "";

  const match = /^([0-9A-Z]+)-([A-Za-zÀ-ÿ0-9-]+)$/.exec(normalizedValue);
  if (!match) return normalizedValue;

  const [, productCode, rawVariant] = match;
  const formattedVariant = rawVariant
    .split("-")
    .filter(Boolean)
    .map((part) => {
      if (/^[A-Za-zÀ-ÿ]+$/.test(part)) {
        const lowerPart = part.toLowerCase();
        return lowerPart.charAt(0).toUpperCase() + lowerPart.slice(1);
      }

      return part;
    })
    .join(" ");

  return formattedVariant ? `${productCode}-${formattedVariant}` : productCode;
}

function formatProductCell(value: unknown): string {
  const normalizedValue = safeString(value);
  if (!normalizedValue.trim()) return "";

  return normalizedValue.replace(/[0-9A-Z]+-[A-ZÀ-Ÿ0-9-]+/g, (part) => formatProductLabel(part));
}

function toSubCategorySlug(input: unknown): string {
  return removeAccents(input)
    .replace(/&/g, " ")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function toNoFilterSlug(input: unknown): string {
  return removeAccents(input)
    .replace(/&/g, " et ")
    .replace(/[^A-Za-z0-9]+/g, "")
    .toLowerCase();
}

function buildChildCategoryId(parentCategoryId: string, rawLabel: unknown): string {
  const normalizedParent = safeString(parentCategoryId).trim();
  const fullSlug = toSubCategorySlug(rawLabel).toLowerCase() || "item";

  return `${normalizedParent}-${fullSlug}`;
}

function getNextTargetPeriodCode(date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth();
  const nextMonthDate = new Date(year, month + 1, 1);
  const mm = String(nextMonthDate.getMonth() + 1).padStart(2, "0");
  const yy = String(nextMonthDate.getFullYear()).slice(-2);
  return `${mm}${yy}`;
}

function getCornerBaseName(filename: string): string {
  return safeString(filename)
    .replace(/\.xlsx$/i, "")
    .replace(/^[\d_-]+\s*/i, "")
    .replace(/^minicorner[\s_-]*/i, "")
    .replace(/^mini[\s_-]*corner[\s_-]*/i, "")
    .trim();
}

function detectCornerTypeFromStrings(...values: unknown[]): string {
  const base = removeAccents(values.map((value) => safeString(value)).join(" ")).toLowerCase();

  if (base.includes("hypercat")) return "Hypercats";
  if (base.includes("slider")) return "Slider";
  if (base.includes("mini module") || base.includes("mini-module") || /\bmc\b/.test(base)) {
    return "MiniModule";
  }
  if (base.includes("bon plan") || base.includes("bonplan") || base.includes("bon-plan") || base.includes("bons plans")) {
    return "BonPlan";
  }
  if (base.includes("promo")) {
    return "BonPlan";
  }

  return "Corner";
}

function detectCornerType(filename: string): string {
  return detectCornerTypeFromStrings(getCornerBaseName(filename));
}

function buildCategoryId(filename: string, index = 1): string {
  const periodCode = getNextTargetPeriodCode();
  const cornerType = detectCornerType(filename);
  return `${cornerType}${index}-${periodCode}`;
}

function overrideGeneratedCategoryType(
  generatedCategoryBase: string,
  ...hints: unknown[]
): string {
  const targetType = detectCornerTypeFromStrings(...hints);
  if (targetType === "Corner") {
    return generatedCategoryBase;
  }

  const match = /^(Hypercats|Slider|BonPlan|MiniModule|Corner)(\d+-\d{4})$/i.exec(safeString(generatedCategoryBase).trim());
  if (!match) {
    return generatedCategoryBase;
  }

  return `${targetType}${match[2]}`;
}

function buildNoFilterCategoryId(filename: string, index = 1): string {
  return `${buildCategoryId(filename, index)}-nofilter`;
}

function buildCategoryBaseByFilename(files: File[], existingCategoryIds: string[] = []): Record<string, string> {
  const countsByType = new Map<string, number>();
  const result: Record<string, string> = {};
  const usedCategoryIds = new Set(
    existingCategoryIds
      .map((id) => safeString(id).trim())
      .filter(Boolean),
  );

  for (const file of files) {
    const cornerType = detectCornerType(file.name);
    let nextIndex = (countsByType.get(cornerType) || 0) + 1;
    let nextCategoryId = `${cornerType}${nextIndex}-${getNextTargetPeriodCode()}`;

    while (usedCategoryIds.has(nextCategoryId)) {
      nextIndex += 1;
      nextCategoryId = `${cornerType}${nextIndex}-${getNextTargetPeriodCode()}`;
    }

    countsByType.set(cornerType, nextIndex);
    usedCategoryIds.add(nextCategoryId);
    result[file.name] = nextCategoryId;
  }

  return result;
}

function normalizeHeaderKey(value: unknown): string {
  return removeAccents(safeString(value))
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function canonicalHeaderName(value: unknown): string {
  const normalized = normalizeHeaderKey(value);
  const compact = normalized.replace(/[^a-z0-9]+/g, "");

  if (normalized === "mini-corner name" || normalized === "mini corner name" || compact === "minicornername") {
    return "category";
  }

  if (compact.startsWith("productid")) {
    return "productid";
  }

  if (compact.startsWith("sortorder")) {
    return "order";
  }

  if (compact === "filtername" || compact === "filter") {
    return "subcategory";
  }

  if (compact === "subcategory" || compact === "subcat" || compact === "subcategorie") {
    return "subcategory";
  }

  if (compact === "subcategoryname" || compact === "subcatname") {
    return "subcategoryname";
  }

  if (compact === "sortkey") {
    return "sortkey";
  }

  if (compact === "product") {
    return "product";
  }

  if (compact === "category") {
    return "category";
  }

  return compact;
}

function toDisplayHeaderName(value: unknown): string {
  const canonical = canonicalHeaderName(value);
  if (canonical === "subcategory") return "SubCategory";
  if (canonical === "subcategoryname") return "SubCategoryName";
  if (canonical === "productid") return "ProductID";
  if (canonical === "product") return "Product";
  if (canonical === "category") return "Category";
  if (canonical === "order") return "Order";
  if (canonical === "sortkey") return "SortKey";

  const normalized = safeString(value).replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
  return normalized;
}

function findHeaderIndexByAliases(headerRow: unknown[], aliases: string[]): number {
  const aliasSet = new Set(aliases.map((alias) => canonicalHeaderName(alias)));

  for (let i = 0; i < headerRow.length; i += 1) {
    if (aliasSet.has(canonicalHeaderName(headerRow[i]))) {
      return i;
    }
  }

  return -1;
}

function findProductsHeaderRowIndex(data: unknown[][]): number {
  const maxRowsToCheck = Math.min(data.length, 15);

  for (let rowIndex = 0; rowIndex < maxRowsToCheck; rowIndex += 1) {
    const row = data[rowIndex] || [];
    const canonicalHeaders = row.map((cell) => canonicalHeaderName(cell));
    const headerSet = new Set(canonicalHeaders);

    const hasSubCategory = headerSet.has("subcategory");
    const hasProduct = headerSet.has("product") || headerSet.has("productid");
    const hasCategorySignals = headerSet.has("category") || headerSet.has("sortkey") || headerSet.has("order");

    if ((hasSubCategory && (hasProduct || hasCategorySignals)) || (hasProduct && hasCategorySignals)) {
      return rowIndex;
    }
  }

  return -1;
}

function findHeaderIndex(headerRow: unknown[], headerName: string): number {
  const target = canonicalHeaderName(headerName);
  for (let i = 0; i < headerRow.length; i += 1) {
    if (canonicalHeaderName(headerRow[i]) === target) {
      return i;
    }
  }
  return -1;
}

function findBriefSheetName(workbook: XLSX.WorkBook): string {
  return (
    workbook.SheetNames.find((name) => {
      const normalized = safeString(name).trim().toLowerCase();
      return normalized === "brief page with filters" || normalized === "brief page without filters";
    }) ||
    workbook.SheetNames.find((name) => safeString(name).trim().toLowerCase().includes("brief page")) ||
    ""
  );
}

function getBriefFieldValue(fieldMap: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const value = fieldMap[alias];
    if (safeString(value).trim()) return safeString(value).trim();
  }

  return "";
}

const SORT_KEY_URL_PATTERN = /_((?:[A-Z]\d{2}[A-Z]{2})|(?:C96[A-Z0-9]{2})|(?:C\d{4}))\.html?/i;

function extractShortLinkPrefix(url: string): string {
  const value = safeString(url).trim();
  if (!value) return "";

  const withoutHtml = value.replace(/\.html?$/i, "");
  const withoutSortKey = withoutHtml.replace(/_((?:[A-Z]\d{2}[A-Z]{2})|(?:C96[A-Z0-9]{2})|(?:C\d{4}))$/i, "");
  return withoutSortKey.startsWith("/") ? withoutSortKey : `/${withoutSortKey.replace(/^\/+/, "")}`;
}

function getDisplayNameFromFilename(filename: string): string {
  return safeString(filename)
    .replace(/\.xlsx$/i, "")
    .replace(/^[\d_-]+\s*/i, "")
    .replace(/^minicorner[\s_-]*/i, "")
    .replace(/^mini[\s_-]*corner[\s_-]*/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
}

function extractBriefInfo(workbook: XLSX.WorkBook): {
  url: string;
  sortKey: string;
  displayName: string;
  metaTitle: string;
  shortLinkPrefix: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerColor: string;
  textColor: string;
  bannerImageDesktop: string;
  bannerImageMobile: string;
  imagePath: string;
  bannerHtml: string;
} {
  const sheetName = findBriefSheetName(workbook);
  if (!sheetName) {
    return {
      url: "",
      sortKey: "",
      displayName: "",
      metaTitle: "",
      shortLinkPrefix: "",
      bannerTitle: "",
      bannerSubtitle: "",
      bannerColor: "",
      textColor: "",
      bannerImageDesktop: "",
      bannerImageMobile: "",
      imagePath: "",
      bannerHtml: "",
    };
  }

  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet || !worksheet["!ref"]) {
    return {
      url: "",
      sortKey: "",
      displayName: "",
      metaTitle: "",
      shortLinkPrefix: "",
      bannerTitle: "",
      bannerSubtitle: "",
      bannerColor: "",
      textColor: "",
      bannerImageDesktop: "",
      bannerImageMobile: "",
      imagePath: "",
      bannerHtml: "",
    };
  }

  const range = XLSX.utils.decode_range(worksheet["!ref"]);
  const maxRow = Math.min(range.e.r + 1, 120);

  let url = "";
  let sortKey = "";
  const fieldMap: Record<string, string> = {};

  const isUrlLabel = (value: string) => ["url", "shortlink", "short link"].includes(value);
  const isSortKeyLabel = (value: string) =>
    ["sortkey", "sort key", "sort_key", "sort key (sortkey)"].includes(value);

  for (let rowIndex = 0; rowIndex < maxRow; rowIndex += 1) {
    const cellA = XLSX.utils.encode_cell({ r: rowIndex, c: 0 });
    const cellB = XLSX.utils.encode_cell({ r: rowIndex, c: 1 });
    const a = safeString(worksheet[cellA]?.v).trim();
    const b = safeString(worksheet[cellB]?.v).trim();
    const aLower = a.toLowerCase();
    const bLower = b.toLowerCase();

    if (aLower && b) fieldMap[aLower] = b;
    if (bLower && a && !fieldMap[bLower]) fieldMap[bLower] = a;

    if (isUrlLabel(aLower) && b) url = b;
    if (isSortKeyLabel(aLower) && b) sortKey = b;

    if (!url && isUrlLabel(bLower) && a) url = a;
    if (!sortKey && isSortKeyLabel(bLower) && a) sortKey = a;
  }

  const displayName =
    getBriefFieldValue(fieldMap, ["title", "display name", "display-name", "name", "nom"]) || "";
  const metaTitle =
    getBriefFieldValue(fieldMap, ["meta title", "metatitle", "meta-title", "title seo"]) || displayName;
  const shortLinkPrefix =
    getBriefFieldValue(fieldMap, ["shortlink", "short link", "url"]) ? extractShortLinkPrefix(url) : "";
  const bannerTitle =
    getBriefFieldValue(fieldMap, [
      "title (couleur de fond #fff + texte noir)",
      "title (couleur de fond ##fff + texte noir)",
      "banner title",
      "title banner",
      "titre banner",
    ]) || "";
  const bannerSubtitle =
    getBriefFieldValue(fieldMap, ["sub title", "subtitle", "banner subtitle", "sous titre", "sous-titre"]) || "";
  const bannerColor =
    getBriefFieldValue(fieldMap, ["banner color", "bannercolor", "background color", "couleur banner"]) || "";
  const textColor =
    getBriefFieldValue(fieldMap, ["text color", "textcolor", "couleur texte"]) || "";
  const bannerImageDesktop =
    getBriefFieldValue(fieldMap, [
      "link or name of images in scene7",
      "banner image desktop",
      "desktop image",
      "image desktop",
      "desktop banner",
    ]) || "";
  const bannerImageMobile =
    getBriefFieldValue(fieldMap, [
      "link or name of images in scene7 mobile",
      "banner image mobile",
      "mobile image",
      "image mobile",
      "mobile banner",
    ]) || "";
  const imagePath =
    getBriefFieldValue(fieldMap, [
      "link or name of images in scene7",
      "image path",
      "imagepath",
      "banner image",
      "image",
    ]) || "";
  const bannerHtml =
    getBriefFieldValue(fieldMap, ["banner html", "html banner", "html"]) || "";

  return {
    url,
    sortKey,
    displayName,
    metaTitle,
    shortLinkPrefix,
    bannerTitle,
    bannerSubtitle,
    bannerColor,
    textColor,
    bannerImageDesktop,
    bannerImageMobile,
    imagePath,
    bannerHtml,
  };
}

function deriveSortKeyFromUrl(url: string): string {
  const value = safeString(url).trim();
  if (!value) return "";

  const match = SORT_KEY_URL_PATTERN.exec(value);
  return match?.[1] ? match[1].toUpperCase() : "";
}

function isTemplateSortKey(sortKey: string): boolean {
  const normalized = safeString(sortKey).trim().toUpperCase();
  if (!normalized) return true;

  return (
    normalized.includes("_") ||
    normalized.includes("?") ||
    normalized === "C96" ||
    /^C96[_?]+$/.test(normalized)
  );
}

function extractExistingSortKeyFromProducts(worksheet: XLSX.WorkSheet | null): string {
  if (!worksheet || !worksheet["!ref"]) return "";

  const data = XLSX.utils.sheet_to_json(worksheet, { header: 1, blankrows: false }) as unknown[][];
  if (!data.length) return "";

  const headerRowIndex = findProductsHeaderRowIndex(data);
  if (headerRowIndex === -1) return "";

  const header = data[headerRowIndex] || [];
  const sortKeyIndex = findHeaderIndexByAliases(header, ["SortKey"]);
  if (sortKeyIndex === -1) return "";

  for (let rowIndex = headerRowIndex + 1; rowIndex < data.length; rowIndex += 1) {
    const value = safeString((data[rowIndex] || [])[sortKeyIndex]).trim();
    if (value) return value;
  }

  return "";
}

function findFirstFreeC96SortKey(
  usedSortKeys: Set<string>,
  reservedSortKeys: Set<string>,
  existingCategoryIdBySortKey: Record<string, string>,
): string {
  const prefix = "C96";

  for (let i = 0; i < 26; i += 1) {
    for (let j = 0; j < 26; j += 1) {
      const key = `${prefix}${String.fromCharCode(65 + i)}${String.fromCharCode(65 + j)}`;
      const keyUpper = key.toUpperCase();
      
      // Vérifier que la sortkey n'est pas utilisée dans le batch actuel
      // ET qu'elle n'existe pas déjà dans le catalogue Intershop
      if (!usedSortKeys.has(key) && !reservedSortKeys.has(key) && !existingCategoryIdBySortKey[keyUpper]) {
        return key;
      }
    }
  }

  return "";
}

function transformSheet(
  worksheet: XLSX.WorkSheet,
  sortKey: string,
  sourceFilename: string,
  existingCategoryIdBySortKey: Record<string, string>,
  generatedCategoryBase: string,
): { changed: number; scanned: number; matched: boolean } {
  if (!worksheet || !worksheet["!ref"]) return { changed: 0, scanned: 0, matched: false };

  const data = XLSX.utils.sheet_to_json(worksheet, { header: 1, blankrows: false }) as unknown[][];
  if (!data.length) return { changed: 0, scanned: 0, matched: false };

  const headerRowIndex = findProductsHeaderRowIndex(data);
  if (headerRowIndex === -1) return { changed: 0, scanned: 0, matched: false };

  const headerRow = data[headerRowIndex];

  for (let index = 0; index < headerRow.length; index += 1) {
    headerRow[index] = toDisplayHeaderName(headerRow[index]);
  }

  let subCategoryIndex = findHeaderIndexByAliases(headerRow, ["Filter Name", "SubCategory", "Filter"]);
  let categoryIndex = findHeaderIndexByAliases(headerRow, ["Category"]);
  let subCategoryInjected = false;

  if (subCategoryIndex === -1 && categoryIndex !== -1) {
    subCategoryIndex = categoryIndex + 1;
    headerRow.splice(subCategoryIndex, 0, "SubCategory");
    subCategoryInjected = true;
  }

  if (subCategoryIndex === -1) return { changed: 0, scanned: 0, matched: false };

  headerRow[subCategoryIndex] = "SubCategory";

  let subCategoryNameIndex = findHeaderIndexByAliases(headerRow, ["SubCategoryName"]);
  const alreadyHasSubCategoryName = subCategoryNameIndex !== -1;
  if (!alreadyHasSubCategoryName) {
    headerRow.splice(subCategoryIndex + 1, 0, "SubCategoryName");
    subCategoryNameIndex = subCategoryIndex + 1;
  }

  categoryIndex = findHeaderIndexByAliases(headerRow, ["Category"]);
  const productIndex = findHeaderIndexByAliases(headerRow, ["Product"]);
  const productIdIndex = findHeaderIndexByAliases(headerRow, ["ProductID"]);

  if (subCategoryInjected || !alreadyHasSubCategoryName) {
    for (let rowIndex = headerRowIndex + 1; rowIndex < data.length; rowIndex += 1) {
      const row = (data[rowIndex] || []) as unknown[];

      if (subCategoryInjected) {
        row.splice(subCategoryIndex, 0, "");
      }

      if (!alreadyHasSubCategoryName) {
        row.splice(subCategoryIndex + 1, 0, "");
      }

      data[rowIndex] = row;
    }
  }

  let changed = 0;
  let scanned = 0;
  const normalizedSortKey = safeString(sortKey).trim().toUpperCase();
  const resolvedExistingCategoryId = existingCategoryIdBySortKey[normalizedSortKey] || "";

  function resolveCategoryValue(fallbackLabel: string): string {
    if (resolvedExistingCategoryId) {
      return resolvedExistingCategoryId;
    }

    if (fallbackLabel === "no-filter") {
      return generatedCategoryBase;
    }

    return generatedCategoryBase;
  }

  for (let rowIndex = headerRowIndex + 1; rowIndex < data.length; rowIndex += 1) {
    const row = (data[rowIndex] || []) as unknown[];
    const original = safeString(row[subCategoryIndex]).trim();

    if (productIndex !== -1) {
      row[productIndex] = formatProductCell(row[productIndex]);
    }

    if (productIdIndex !== -1) {
      row[productIdIndex] = formatProductCell(row[productIdIndex]);
    }

    if (!original) {
      const categoryLabel = categoryIndex !== -1 ? safeString(row[categoryIndex]).trim() : "";
      const fallbackLabel = categoryLabel || getDisplayNameFromFilename(sourceFilename);
      const noFilterSlug = toNoFilterSlug(fallbackLabel) || "nofilter";
      const subCategoryValue = `${noFilterSlug}-nofilter`;
      const subCategoryName = categoryLabel || `${getDisplayNameFromFilename(sourceFilename)} - nofilter`;
      row[subCategoryIndex] = subCategoryValue;

      if (!alreadyHasSubCategoryName) {
        row[subCategoryNameIndex] = subCategoryName;
      } else {
        row[subCategoryNameIndex] = row[subCategoryNameIndex] || subCategoryName;
      }

      if (categoryIndex !== -1) {
        row[categoryIndex] = resolveCategoryValue("no-filter");
      }

      data[rowIndex] = row;
      continue;
    }

    scanned += 1;

    const subCategoryName = original.trim();
    const subCategoryNameNormalized = removeAccents(subCategoryName);
    const subCategory = resolvedExistingCategoryId
      ? buildChildCategoryId(resolvedExistingCategoryId, subCategoryNameNormalized)
      : `JPG-${toSubCategorySlug(subCategoryNameNormalized)}`;

    row[subCategoryIndex] = subCategory;

    if (!alreadyHasSubCategoryName) {
      row[subCategoryNameIndex] = subCategoryName;
    } else if (!safeString(row[subCategoryNameIndex]).trim()) {
      row[subCategoryNameIndex] = subCategoryName;
    }

    if (categoryIndex !== -1) {
      row[categoryIndex] = resolveCategoryValue(subCategoryName);
    }

    changed += 1;
    data[rowIndex] = row;
  }

  const nextWorksheet = XLSX.utils.aoa_to_sheet(data);
  Object.keys(worksheet).forEach((key) => delete worksheet[key]);
  Object.assign(worksheet, nextWorksheet);

  return { changed, scanned, matched: true };
}

function mergeRowsIntoCombined(
  combinedRows: (string | number)[][],
  nextRows: (string | number)[][],
): (string | number)[][] {
  if (!nextRows.length) return combinedRows;

  if (!combinedRows.length) {
    return nextRows.map((row) => row.slice());
  }

  const combinedHeader = combinedRows[0];
  const nextHeader = nextRows[0];
  const headerIndexByName = new Map<string, number>();

  combinedHeader.forEach((name, index) => {
    headerIndexByName.set(safeString(name), index);
  });

  for (const header of nextHeader) {
    const normalizedHeader = safeString(header);
    if (!headerIndexByName.has(normalizedHeader)) {
      headerIndexByName.set(normalizedHeader, combinedHeader.length);
      combinedHeader.push(normalizedHeader);
      for (let rowIndex = 1; rowIndex < combinedRows.length; rowIndex += 1) {
        combinedRows[rowIndex].push("");
      }
    }
  }

  for (let rowIndex = 1; rowIndex < nextRows.length; rowIndex += 1) {
    const sourceRow = nextRows[rowIndex] || [];
    const mergedRow = new Array(combinedHeader.length).fill("");

    for (let cellIndex = 0; cellIndex < nextHeader.length; cellIndex += 1) {
      const headerName = safeString(nextHeader[cellIndex]);
      const targetIndex = headerIndexByName.get(headerName);
      if (targetIndex !== undefined) {
        mergedRow[targetIndex] = sourceRow[cellIndex] === undefined ? "" : sourceRow[cellIndex];
      }
    }

    combinedRows.push(mergedRow);
  }

  return combinedRows;
}

async function processWorkbookFile(
  file: File,
  usedSortKeys: Set<string>,
  reservedSortKeys: Set<string>,
  existingCategoryIdBySortKey: Record<string, string>,
  categoryBaseByFilename: Record<string, string>,
): Promise<ProcessedWorkbookResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });

  const brief = extractBriefInfo(workbook);
  const productsSheetName =
    workbook.SheetNames.find((name) => safeString(name).trim().toLowerCase() === "products") || null;
  const productsWorksheet = productsSheetName ? workbook.Sheets[productsSheetName] : null;

  if (!productsWorksheet) {
    throw new Error(`Feuille 'Products' introuvable dans ${file.name}.`);
  }

  const sortKeyFromBrief = safeString(brief.sortKey).trim() || deriveSortKeyFromUrl(brief.url);
  const existingSortKey = extractExistingSortKeyFromProducts(productsWorksheet);
  const generatedSortKey = findFirstFreeC96SortKey(usedSortKeys, reservedSortKeys, existingCategoryIdBySortKey);
  const normalizedBriefSortKey = isTemplateSortKey(sortKeyFromBrief) ? "" : sortKeyFromBrief;
  const normalizedExistingSortKey = isTemplateSortKey(existingSortKey) ? "" : existingSortKey;
  const desiredSortKey = normalizedBriefSortKey || normalizedExistingSortKey || generatedSortKey || "";
  const usedGeneratedSortKey = !normalizedBriefSortKey && !normalizedExistingSortKey && Boolean(desiredSortKey);
  const normalizedDesiredSortKey = safeString(desiredSortKey).trim().toUpperCase();

  if (usedGeneratedSortKey && desiredSortKey) {
    reservedSortKeys.add(desiredSortKey);
  }

  const resolvedCategoryId = existingCategoryIdBySortKey[normalizedDesiredSortKey] || "";
  const generatedCategoryBase = overrideGeneratedCategoryType(
    categoryBaseByFilename[file.name] || buildCategoryId(file.name, 1),
    file.name,
    brief.displayName,
    brief.metaTitle,
    brief.url,
    resolvedCategoryId,
    brief.shortLinkPrefix,
  );

  const result = transformSheet(
    productsWorksheet,
    desiredSortKey,
    file.name,
    existingCategoryIdBySortKey,
    generatedCategoryBase,
  );

  if (!result.matched) {
    throw new Error(`Colonne 'Filter Name' introuvable dans 'Products' pour ${file.name}.`);
  }

  const rows = XLSX.utils.sheet_to_json(productsWorksheet, { header: 1, blankrows: false }) as (string | number)[][];
  if (desiredSortKey) {
    usedSortKeys.add(desiredSortKey);
  }

  const displayName = brief.displayName || getDisplayNameFromFilename(file.name);
  const metaTitle = brief.metaTitle || displayName;
  const shortLinkPrefix = brief.shortLinkPrefix || `/${toSubCategorySlug(displayName).toLowerCase()}`;
  const shortLink = desiredSortKey ? `${shortLinkPrefix}_${normalizedDesiredSortKey}.html` : "";
  const generatedCategoryName = generatedCategoryBase;

  return {
    rows,
    changed: result.changed,
    scanned: result.scanned,
    fileName: file.name,
    generatedCategoryName,
    sortKey: desiredSortKey,
    usedGeneratedSortKey,
    resolvedCategoryId,
    usedExistingCategoryId: Boolean(resolvedCategoryId),
    displayName,
    metaTitle,
    shortLink,
    bannerTitle: brief.bannerTitle || displayName,
    bannerSubtitle: brief.bannerSubtitle,
    bannerColor: brief.bannerColor,
    textColor: brief.textColor,
    bannerImageDesktop: brief.bannerImageDesktop,
    bannerImageMobile: brief.bannerImageMobile,
    imagePath: brief.imagePath,
    bannerHtml: brief.bannerHtml,
  };
}

function buildOutputFilename(files: File[]): string {
  if (files.length === 1) {
    const base = files[0].name.replace(/\.xlsx$/i, "");
    return `${base}_Products_JPG.csv`;
  }

  return `MiniCorner_Batch_${getNextTargetPeriodCode()}.csv`;
}

export async function processMiniCornerFiles(
  files: File[],
  options: ProcessMiniCornerOptions = {},
): Promise<BatchProcessResult> {
  if (!files.length) {
    throw new Error("Choisis d’abord un ou plusieurs fichiers Excel.");
  }

  const usedSortKeys = new Set<string>();
  const categoryBaseByFilename = buildCategoryBaseByFilename(files, options.existingCategoryIds || []);
  const existingCategoryIdBySortKey = Object.fromEntries(
    Object.entries(options.categoryIdBySortKey || {}).map(([sortKey, categoryId]) => [
      safeString(sortKey).trim().toUpperCase(),
      safeString(categoryId).trim(),
    ]),
  );
  const reservedSortKeys = new Set<string>(Object.keys(existingCategoryIdBySortKey));
  let totalChanged = 0;
  let totalScanned = 0;
  let combinedRows: (string | number)[][] = [];
  const processedFiles: BatchProcessResult["processedFiles"] = [];
  const generatedSortKeys: string[] = [];

  for (const file of files) {
    const result = await processWorkbookFile(
      file,
      usedSortKeys,
      reservedSortKeys,
      existingCategoryIdBySortKey,
      categoryBaseByFilename,
    );
    combinedRows = mergeRowsIntoCombined(combinedRows, result.rows);
    totalChanged += result.changed;
    totalScanned += result.scanned;

    if (result.usedGeneratedSortKey && result.sortKey) {
      generatedSortKeys.push(result.sortKey);
    }

    processedFiles.push({
      fileName: result.fileName,
      changed: result.changed,
      scanned: result.scanned,
      generatedCategoryName: result.generatedCategoryName,
      sortKey: result.sortKey,
      usedGeneratedSortKey: result.usedGeneratedSortKey,
      resolvedCategoryId: result.resolvedCategoryId,
      usedExistingCategoryId: result.usedExistingCategoryId,
      displayName: result.displayName,
      metaTitle: result.metaTitle,
      shortLink: result.shortLink,
      bannerTitle: result.bannerTitle,
      bannerSubtitle: result.bannerSubtitle,
      bannerColor: result.bannerColor,
      textColor: result.textColor,
      bannerImageDesktop: result.bannerImageDesktop,
      bannerImageMobile: result.bannerImageMobile,
      imagePath: result.imagePath,
      bannerHtml: result.bannerHtml,
    });
  }

  if (!combinedRows.length) {
    throw new Error("Aucune donnée exploitable n’a été trouvée dans les fichiers sélectionnés.");
  }

  const worksheet = XLSX.utils.aoa_to_sheet(combinedRows);
  const csv = XLSX.utils.sheet_to_csv(worksheet, { FS: ";", RS: "\r\n" });

  return {
    csv,
    filename: buildOutputFilename(files),
    filesCount: files.length,
    totalChanged,
    totalScanned,
    generatedSortKeys,
    processedFiles,
  };
}

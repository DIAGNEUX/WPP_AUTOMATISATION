import {
  isRecord,
  sanitizeText,
  type RajafoliesParsedEntry,
  type RajafoliesParsedWorkbook,
} from "./parser";

export type RajafoliesCardSize = "small" | "medium" | "large";

export type RajafoliesLabels = Record<string, unknown>;
export type RajafoliesLabelsSource = Record<string, RajafoliesLabels>;

export type RajafoliesGift = {
  id: number | string;
  GiftName: string;
  GiftIntro: string;
  GiftPromoCode: string;
  GiftImage: string;
  GiftImageLarge: string;
  nbImageSlider: number;
  GiftImageLargeSlider: string[];
  GiftLogo: string;
  GiftLabel: string;
  GiftStock: {
    TemporaryOutOfStock: boolean;
    DefinitiveOutOfStock: boolean;
    LastDays: boolean;
    LimitedStock: boolean;
  };
  GiftBadge: string;
  GiftDescTitle: string;
  GiftDescText: string;
  GiftContent: Array<{
    subtitle: string;
    rightImage: string | null;
    title: string;
    list: string[];
    slider: string[];
  }>;
  options: {
    logo: boolean;
    rightImage: boolean;
  };
};

export type RajafoliesProduct = {
  seuilMontant: number;
  CustomerSegment: string;
  seuilGifts: RajafoliesGift[];
} & Record<string, unknown>;

export type RajafoliesOutput = Record<string, unknown> & {
  cardSize: RajafoliesCardSize;
  enableAutoPromocode: boolean;
  labels: RajafoliesLabels;
  products: RajafoliesProduct[];
};

export type RajafoliesGenerationOptions = {
  cardSize: RajafoliesCardSize;
  country: string;
  labelsSource?: RajafoliesLabelsSource | null;
};

const DEFAULT_FR_LABELS: RajafoliesLabels = {
  TextSeuilBefore: "DÈS",
  TextSeuilAfter: "€ HT D'ACHAT",
  TextMoreDetails: "Voir les détails",
  TextAddedToCart: "Vous avez choisi ce cadeau",
  TextCopyCode: "Code à saisir dans la page du panier",
  TextCopied: "Copié !",
  TextError: "Une erreur est survenue.",
  CtaAddPromoCode: "Choisir",
  UpsellTextBefore: "Plus que",
  UpsellTextAfter: "pour débloquer ce cadeau",
  UpsellPriceBefore: "",
  UpsellPriceAfter: "&nbsp;€ HT",
  CurrencyFormat: ",",
  ModalConditions: "",
  Basket: {
    OutOfStockDesc: "En rupture : Victimes de leur succès.",
    LockedIconName: "/INTERSHOP/static/WFS/RAJA-Site/-/RAJA/fr_FR/03_Events/01_Rajafolies/rajafolies_icon_lock.svg",
  },
};

const FALLBACK_LABELS_SOURCE: RajafoliesLabelsSource = {
  FR: DEFAULT_FR_LABELS,
};

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function sanitizeDeep<T>(value: T): T {
  if (typeof value === "string") {
    return sanitizeText(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeDeep(item)) as T;
  }
  if (isRecord(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitizeDeep(item)])) as T;
  }
  return value;
}

function isImageUrl(value: string): boolean {
  return /^(https?:\/\/|\/)/iu.test(value);
}

function withScene7ImageSize(value: string, width: number): string {
  const image = sanitizeText(value);
  if (!isImageUrl(image)) return "";
  if (image.startsWith("/")) return image;

  try {
    const imageUrl = new URL(image);
    if (imageUrl.hostname !== "raja.scene7.com" || !imageUrl.pathname.includes("/is/image/")) {
      return image;
    }

    imageUrl.searchParams.set("wid", String(width));
    imageUrl.searchParams.set("fmt", "png-alpha");
    return imageUrl.toString();
  } catch {
    return image;
  }
}

function buildGiftFromEntry(
  entry: RajafoliesParsedEntry,
  id: number,
  useGiftLegalMentions = false,
): RajafoliesGift {
  const slider = entry.slider.map(sanitizeText).filter(isImageUrl);
  const image = withScene7ImageSize(entry.image, 400);
  const imageLarge = withScene7ImageSize(entry.imageLarge || entry.image, 900);
  const logoCandidate = sanitizeText(entry.logo);
  const logo = isImageUrl(logoCandidate) ? logoCandidate : "";

  return sanitizeDeep({
    id,
    GiftName: entry.rawTitle,
    GiftIntro: entry.description,
    GiftPromoCode: entry.codePromo,
    GiftImage: image,
    GiftImageLarge: imageLarge,
    nbImageSlider: slider.length,
    GiftImageLargeSlider: imageLarge ? [imageLarge] : [],
    GiftLogo: logo,
    GiftLabel: useGiftLegalMentions ? entry.legalMentions : entry.giftLabel,
    GiftStock: {
      TemporaryOutOfStock: false,
      DefinitiveOutOfStock: false,
      LastDays: false,
      LimitedStock: false,
    },
    GiftBadge: entry.badge,
    GiftDescTitle: entry.title || entry.rawTitle,
    GiftDescText: entry.detailedDescription || entry.description,
    GiftContent: [
      {
        subtitle: "",
        rightImage: null,
        title: "",
        list: [],
        slider,
      },
    ],
    options: {
      logo: Boolean(logo),
      rightImage: false,
    },
  }) as RajafoliesGift;
}

function buildProducts(
  entries: RajafoliesParsedEntry[],
  useGiftLegalMentions: boolean,
): RajafoliesProduct[] {
  const groups = new Map<number, RajafoliesParsedEntry[]>();

  for (const entry of entries) {
    const amount = entry.amount ?? 0;
    if (!groups.has(amount)) groups.set(amount, []);
    groups.get(amount)?.push(entry);
  }

  let nextId = 0;

  return Array.from(groups.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([amount, gifts]) => {
      return sanitizeDeep({
        seuilMontant: amount,
        CustomerSegment: "",
        seuilGifts: gifts.map((gift) => buildGiftFromEntry(gift, ++nextId, useGiftLegalMentions)),
      }) as RajafoliesProduct;
    });
}

function buildLabels(
  country: string,
  labelsSource: RajafoliesLabelsSource | null | undefined,
  modalConditions: string | undefined,
): RajafoliesLabels {
  const normalizedSource = sanitizeDeep(labelsSource || FALLBACK_LABELS_SOURCE);
  const selected = isRecord(normalizedSource[country]) ? normalizedSource[country] : undefined;
  const fallback = isRecord(normalizedSource.FR) ? normalizedSource.FR : DEFAULT_FR_LABELS;
  const base = deepClone((selected || fallback) as RajafoliesLabels);

  if (modalConditions !== undefined) {
    base.ModalConditions = modalConditions;
  }

  return sanitizeDeep(base);
}

function getSharedGiftText(values: string[]): string | undefined {
  const normalizedValues = values.map(sanitizeText);
  if (!normalizedValues.length || normalizedValues.some((value) => !value)) return undefined;

  const uniqueValues = new Set(
    normalizedValues.map((value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ")),
  );
  return uniqueValues.size === 1 ? normalizedValues[0] : undefined;
}

export function generateRajafoliesOutput(
  parsedWorkbook: RajafoliesParsedWorkbook,
  options: RajafoliesGenerationOptions,
): RajafoliesOutput {
  const giftLegalMentions = parsedWorkbook.giftEntries.map((entry) => sanitizeText(entry.legalMentions));
  const nonEmptyGiftLegalMentions = giftLegalMentions.filter(Boolean);
  const normalizedGiftLegalMentions = new Set(
    nonEmptyGiftLegalMentions.map((mention) => mention.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ")),
  );
  const hasCommonLegalMentions = parsedWorkbook.giftEntries.length > 0
    && nonEmptyGiftLegalMentions.length === parsedWorkbook.giftEntries.length
    && normalizedGiftLegalMentions.size === 1;
  const useGiftLegalMentions = nonEmptyGiftLegalMentions.length > 0 && !hasCommonLegalMentions;
  let modalConditions = parsedWorkbook.modalConditions || undefined;
  if (nonEmptyGiftLegalMentions.length > 0) {
    modalConditions = hasCommonLegalMentions ? nonEmptyGiftLegalMentions[0] : parsedWorkbook.modalConditions;
  }
  const labels = buildLabels(options.country, options.labelsSource, modalConditions);
  const codeInstruction = getSharedGiftText(parsedWorkbook.giftEntries.map((entry) => entry.codeInstruction));
  const detailsCta = getSharedGiftText(parsedWorkbook.giftEntries.map((entry) => entry.detailsCta));
  if (codeInstruction) labels.TextCopyCode = codeInstruction;
  if (detailsCta) labels.TextMoreDetails = detailsCta;
  const products = buildProducts(parsedWorkbook.giftEntries, useGiftLegalMentions);

  return sanitizeDeep({
    cardSize: options.cardSize,
    enableAutoPromocode: true,
    labels,
    products,
  }) as RajafoliesOutput;
}
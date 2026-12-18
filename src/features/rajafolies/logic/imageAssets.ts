export type RajafoliesImageAssets = Readonly<{
  basket: string;
  lp: string;
  logo: string;
  popup: string[];
}>;

const MARKET_CODES: Record<string, string> = {
  FR: "FR",
  UK: "UK",
  DE: "DEAT",
  AT: "DEAT",
  DEAT: "DEAT",
  CHFR: "CFR",
  CFR: "CFR",
  CHDE: "CDE",
  CDE: "CDE",
  BFR: "BFR",
  BFL: "BFL",
  NL: "NL",
  ES: "ES",
  IT: "IT",
  DK: "DK",
  NO: "NO",
  SE: "SE",
  PL: "PL",
  CZ: "CZ",
  SK: "SK",
  HU: "HU",
};

const POPUP_IMAGE_COUNTS = [3, 3, 3, 4];
const SCENE7_BASE_URL = "https://raja.scene7.com/is/image/Raja";

function buildScene7Url(assetName: string, width: number): string {
  return `${SCENE7_BASE_URL}/${assetName}?wid=${width}&fmt=png-alpha`;
}

export function createRajafoliesImageAssets(
  campaignCode: string,
  country: string,
  giftNumber: number,
): RajafoliesImageAssets | null {
  const normalizedCampaignCode = campaignCode.trim();
  const marketCode = MARKET_CODES[country.trim().toUpperCase()];
  if (!/^[A-Za-z0-9]+$/u.test(normalizedCampaignCode) || !marketCode) return null;
  if (!Number.isInteger(giftNumber) || giftNumber < 1 || giftNumber > POPUP_IMAGE_COUNTS.length) return null;

  const prefix = `${normalizedCampaignCode}-${marketCode}-rajafolies`;

  return {
    basket: buildScene7Url(`${prefix}-basket-gift-${giftNumber}`, 400),
    lp: buildScene7Url(`${prefix}-LP-gift-${giftNumber}-1`, 900),
    logo: buildScene7Url(`${prefix}-LP-gift-${giftNumber}-logo`, 320),
    popup: Array.from(
      { length: POPUP_IMAGE_COUNTS[giftNumber - 1] },
      (_, index) => buildScene7Url(`${prefix}-LP-gift-${giftNumber}-visuel-${index + 1}`, 800),
    ),
  };
}
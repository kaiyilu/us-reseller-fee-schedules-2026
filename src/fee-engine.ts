import rules from "../data/marketplace-fees-2026.json" with { type: "json" };

export type Platform = keyof typeof rules;
export const PLATFORMS = Object.keys(rules) as Platform[];
export const FEE_SCHEDULES = rules;

export const MAX_USD = 1_000_000;

export const DEFAULT_INPUTS = {
  itemPrice: 50,
  buyerShipping: 0,
  salesTaxPct: 8.25,
  itemCost: 12,
  actualShippingCost: 6,
  packagingCost: 1,
  targetNetProfit: 25,
  ebayCategory: 0, // 0=standard, 1=media, 2=athletic shoes, 3=guitars/basses
  ebayStore: 0, // 0=none, 1=Basic+ store
  promotedPct: 0,
  ebayInternational: 0,
  depopBoost: 0,
  depopLabel: 0, // 1=buyer-paid Depop Shipping label
  etsyListing: 1,
  etsyAds: 0, // 0=none, 1=12% mandatory, 2=15% optional
  whatnotPct: rules.whatnot.commissionPct,
  poshSubsidy: 0,
  mercariPrepaid: 0,
  grailedLabel: 1,
  grailedInternational: 0,
  tiktokRate: 0, // 0=6% standard, 1=5% special category
  tiktokTier: 0, // 0=none, 1=$1500, 2=$3000, 3=$4500 high-ticket promo tier
  sellerDiscount: 0,
  creatorPct: 0,
};

export type Inputs = typeof DEFAULT_INPUTS;

export const cents = (usd: number): number => Math.round(usd * 100 + 1e-8);
const dollars = (n: number): number => n / 100;
const bp = (pct: number): number => Math.round(pct * 100);
const part = (base: number, pct: number): number =>
  Math.round((base * bp(pct)) / 10_000);
const tierFee = (
  base: number,
  threshold: number,
  lowerPct: number,
  upperPct: number,
): number =>
  Math.round(
    (Math.min(base, threshold) * bp(lowerPct) +
      Math.max(0, base - threshold) * bp(upperPct)) /
      10_000,
  );
const ratio = (n: number, d: number): number | null =>
  d ? Math.round((n / d) * 10_000) / 100 : null;
const checkoutTotal = (preTax: number, taxPct: number): number =>
  preTax + part(preTax, taxPct);

function computeFeeLines(
  id: Platform,
  x: Inputs,
  item: number,
  ship: number,
  tax: number,
) {
  const pre = item + ship;
  const gross = pre + tax;
  let commission = 0;
  let processing = 0;
  let fixed = 0;
  let ad = 0;
  let international = 0;

  switch (id) {
    case "ebay": {
      const f = rules.ebay;
      const store = !!x.ebayStore;
      const rate = [
        store ? f.storePct : f.standardPct,
        f.mediaPct,
        store ? f.storePct : f.standardPct,
        f.guitarPublishedPct,
      ][x.ebayCategory];
      if (rate === undefined) throw new RangeError("Unsupported eBay category");
      const shoes = x.ebayCategory === 2 && gross >= cents(f.shoeAtUsd);
      commission = shoes
        ? part(gross, store ? f.storeShoePct : f.shoePct)
        : tierFee(
            gross,
            cents(store ? f.storeTierUsd : f.tierUsd),
            rate,
            f.excessPct,
          );
      fixed = shoes
        ? 0
        : cents(
            gross <= cents(f.smallOrderThroughUsd)
              ? f.smallFixedUsd
              : f.fixedUsd,
          );
      ad = part(gross, x.promotedPct);
      if (x.ebayInternational) international = part(gross, f.internationalPct);
      break;
    }
    case "depop": {
      const f = rules.depop;
      commission = part(item, f.commissionPct);
      processing = part(gross, f.processingPct) + cents(f.processingFixedUsd);
      if (x.depopBoost) ad = part(x.depopLabel ? item : pre, f.boostPct);
      break;
    }
    case "etsy": {
      const f = rules.etsy;
      commission = part(pre, f.transactionPct);
      processing = part(gross, f.processingPct) + cents(f.processingFixedUsd);
      fixed = x.etsyListing ? cents(f.listingUsd) : 0;
      ad = Math.min(
        cents(f.adsCapUsd),
        part(pre, [0, f.mandatoryAdsPct, f.optionalAdsPct][x.etsyAds]),
      );
      break;
    }
    case "whatnot":
      commission = part(item, x.whatnotPct);
      processing =
        part(gross, rules.whatnot.processingPct) +
        cents(rules.whatnot.processingFixedUsd);
      break;
    case "poshmark":
      if (item < cents(rules.poshmark.tierUsd)) {
        fixed = cents(rules.poshmark.belowFixedUsd);
      } else {
        commission = part(item, rules.poshmark.commissionPct);
      }
      break;
    case "mercari":
      commission = part(pre, rules.mercari.commissionPct);
      break;
    case "grailed": {
      const f = rules.grailed;
      const base = x.grailedLabel ? item : pre;
      commission =
        base < cents(f.tierUsd)
          ? Math.max(cents(f.minUsd), part(base, f.lowPct))
          : part(base, f.standardPct);
      processing =
        part(
          gross,
          x.grailedInternational ? f.internationalPct : f.processingPct,
        ) + cents(f.processingFixedUsd);
      break;
    }
    case "tiktok_shop": {
      const f = rules.tiktok_shop;
      const rate = x.tiktokRate ? f.specialPct : f.standardPct;
      const at = [
        0,
        f.coinThresholdUsd,
        f.generalThresholdUsd,
        f.luxuryThresholdUsd,
      ][x.tiktokTier];
      commission = at
        ? tierFee(pre, cents(at), rate, f.excessPct)
        : part(pre, rate);
      ad = part(item, x.creatorPct);
      break;
    }
  }

  return {
    commission,
    processing,
    fixed,
    ad,
    international,
    total: commission + processing + fixed + ad + international,
  };
}

export function calculateMarketplaceBreakdown(
  id: Platform,
  input: Partial<Inputs> = {},
) {
  const x = { ...DEFAULT_INPUTS, ...input };
  const listed = cents(x.itemPrice);
  const ship = cents(x.buyerShipping);
  const discount =
    id === "tiktok_shop" ? Math.min(listed, cents(x.sellerDiscount)) : 0;
  const item = listed - discount;
  const pre = item + ship;
  const tax = part(pre, x.salesTaxPct);
  const f = computeFeeLines(id, x, item, ship, tax);
  const noTax = computeFeeLines(id, x, item, ship, 0);

  const retained =
    id === "whatnot" ||
    id === "poshmark" ||
    (id === "grailed" && !!x.grailedLabel) ||
    (id === "depop" && !!x.depopLabel) ||
    (id === "mercari" && !!x.mercariPrepaid);
  const revenue = item + (retained ? 0 : ship);
  const subsidy = id === "poshmark" ? cents(x.poshSubsidy) : 0;
  const cost =
    cents(x.itemCost) +
    cents(x.actualShippingCost) +
    cents(x.packagingCost) +
    subsidy;
  const net = revenue - f.total - cost;

  return {
    grossCollected: dollars(pre + tax),
    buyerSalesTax: dollars(tax),
    sellerRevenue: dollars(revenue),
    platformCommission: dollars(f.commission),
    paymentProcessingFee: dollars(f.processing),
    fixedFee: dollars(f.fixed),
    adFee: dollars(f.ad),
    internationalFee: dollars(f.international),
    salesTaxFeeDrag: dollars(f.total - noTax.total),
    totalMarketplaceFees: dollars(f.total),
    effectiveFeeRatePct: ratio(f.total, revenue),
    invested: dollars(cost),
    netProfit: dollars(net),
    profitMarginPct: ratio(net, revenue),
    roiPct: ratio(net, cost),
  };
}

/**
 * Exact minimum integer-cent listing price solver.
 *
 * In any interval where total fees are nondecreasing in item price, raising the
 * listing price by 1 cent can increase net profit by AT MOST 1 cent—even when
 * independent cent rounding across tax, commission, and processing causes local
 * non-monotonicity. Therefore, if net profit falls short of the target by `gap`
 * cents, no price in [p, p + gap - 1] can satisfy the target, making `p += gap`
 * a mathematically safe jump. The only downward fee discontinuity (eBay's $150
 * sneaker rate drop from 13.6% + $0.40 to 8% + $0.00) is clamped explicitly.
 */
export function solveMinListingPrice(
  id: Platform,
  input: Partial<Inputs> = {},
): number | null {
  const x = { ...DEFAULT_INPUTS, ...input };
  const target = cents(x.targetNetProfit);
  const limit = cents(MAX_USD);

  let downwardCliff = Infinity;
  if (id === "ebay" && x.ebayCategory === 2) {
    let lo = 0;
    let hi = cents(rules.ebay.shoeAtUsd);
    while (lo < hi) {
      const mid = Math.floor((hi + lo) / 2);
      if (
        checkoutTotal(mid + cents(x.buyerShipping), x.salesTaxPct) >=
        cents(rules.ebay.shoeAtUsd)
      ) {
        hi = mid;
      } else {
        lo = mid + 1;
      }
    }
    downwardCliff = lo;
  }

  for (let p = 1; p <= limit; ) {
    const gap =
      target -
      cents(
        calculateMarketplaceBreakdown(id, { ...x, itemPrice: dollars(p) })
          .netProfit,
      );
    if (gap <= 0) return dollars(p);
    p = Math.min(p + gap, p < downwardCliff ? downwardCliff : Infinity);
  }
  return null;
}

# 2026 US Reseller Fee Schedules & Penny-Exact Reverse-Price Solver

Structured **2026 US marketplace fee schedules** (`JSON`) and a dependency-free **integer-cent TypeScript calculation + reverse-pricing engine** covering 8 major US resale platforms:

- **eBay** (standard 13.6%, store tiers, media 15.3%, $150+ sneaker 8% cliff, guitars 6.7%, tax-inclusive fee base)
- **Depop** (0% US selling fee + 3.3% + $0.45 processing on checkout total, 12% Boosted Listings effective March 23, 2026)
- **Poshmark** ($2.95 flat under $15, 20% at $15+)
- **Mercari** (10% flat seller fee on item + buyer-paid shipping)
- **Etsy** ($0.20 listing + 6.5% transaction + 3% + $0.25 processing + 12%/15% Offsite Ads with $100 cap)
- **Grailed** (6% with $1.99 minimum below $120 effective May 20, 2026, 9% at $120+, plus Stripe processing)
- **Whatnot** (configurable 8% commission on winning bid + 2.9% + $0.30 processing on checkout total)
- **TikTok Shop** (6% standard / 5% special category, creator affiliate commission, optional high-ticket tier)

Interactive browser calculator built on this schedule: **[ResellerFeeHub](https://resellerfeehub.com/)** (zero-login, client-side, plus dedicated [eBay Fee Calculator](https://resellerfeehub.com/ebay-fee-calculator/), [Poshmark Fee Calculator](https://resellerfeehub.com/poshmark-fee-calculator/), and [Shipping DIM Weight Calculator](https://resellerfeehub.com/ebay-shipping-calculator/)).

---

## Same `$50` Item Ranked Across All 8 Marketplaces (2026)

Unified example: `$50.00` sale price, `$12.00` item cost, `$6.00` seller shipping cost, `$1.00` packaging, `$0.00` buyer shipping, `8.25%` buyer sales tax, ads off.

| Rank | Marketplace | Total Fees | Effective Rate | Sales-Tax Fee Drag | Net Profit | Min List Price to Net `$25.00` |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| 1 | **Depop** | `$2.24` | `4.5%` | `$0.14` | **`$28.76`** | `$46.10` |
| 2 | **TikTok Shop** | `$3.00` | `6.0%` | `$0.00` | **`$28.00`** | `$46.81` |
| 3 | **Mercari** | `$5.00` | `10.0%` | `$0.00` | **`$26.00`** | `$48.89` |
| 4 | **Etsy** | `$5.32` | `10.6%` | `$0.12` | **`$25.68`** | `$49.25` |
| 5 | **Grailed** | `$5.38` | `10.8%` | `$0.14` | **`$25.62`** | `$49.31` |
| 6 | **Whatnot** | `$5.87` | `11.7%` | `$0.12` | **`$25.13`** | `$49.85` |
| 7 | **eBay** | `$7.76` | `15.5%` | `$0.56` | **`$23.24`** | `$52.06` |
| 8 | **Poshmark** | `$10.00` | `20.0%` | `$0.00` | **`$21.00`** | `$55.00` |

> Spread on the exact same `$50` item: **`$7.76`** (`$28.76` on Depop vs. `$21.00` on Poshmark).

---

## Why Naive Reverse-Pricing Formulas Fail

Most fee calculators invert fees with continuous floating-point algebra (`price = (target + cost + fixed) / (1 - r)`), or run binary search on `netProfit(price)`. Both break on real US marketplaces:

1. **Independent cent rounding breaks monotonicity**: Buyer sales tax, platform commission, and payment processing round separately to the nearest cent, so stepping price up by `$0.01` can plateau or even dip net profit by `$0.01`.
2. **Upward whole-order cliffs**: Crossing `$15.00` on Poshmark or `$120.00` on Grailed switches the rate across the *entire* order rather than just the marginal dollar.
3. **Downward fee discontinuity**: On eBay athletic shoes, crossing `$150.00` checkout total drops fees from `13.6% + $0.40` down to `8% + $0.00`—creating a sudden jump upward in seller profit where binary search can overshoot or miss the true minimum cent.

### The Safe-Step (`p += gap`) Exact Solver

In any price interval where total fees are nondecreasing, raising the listing price by `1¢` can increase net profit by **at most `1¢`**. Therefore, whenever `gap = targetCents - netProfitCents(p) > 0`, no price in `[p, p + gap - 1]` can satisfy the target—jumping directly to `p + gap` (while clamping at eBay's `$150` sneaker downward cliff) converges in roughly a dozen iterations and is guaranteed to find the **exact minimum legal cent**.

---

## Quick Start (Zero Dependencies · Node 22.18+ / 24+)

```bash
npm test
```

```ts
import {
  calculateMarketplaceBreakdown,
  solveMinListingPrice,
} from "./src/fee-engine.ts";

console.log(calculateMarketplaceBreakdown("ebay", { itemPrice: 50 }));
console.log(solveMinListingPrice("poshmark", { targetNetProfit: 25 })); // 55
```

## Disclaimer & License

Fee schedules in `data/marketplace-fees-2026.json` are compiled from published US marketplace help docs (last audited `2026-12-11`) for estimation and engineering reference only; verify against your live seller settlement statements. Released under the **MIT License**.

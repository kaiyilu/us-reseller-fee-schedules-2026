import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateMarketplaceBreakdown,
  solveMinListingPrice,
  PLATFORMS,
  DEFAULT_INPUTS,
} from "../src/fee-engine.ts";

test("default $50 scenario matches 2026 8-marketplace ranking and $7.76 spread", () => {
  const ranked = PLATFORMS.map((id) => ({
    id,
    ...calculateMarketplaceBreakdown(id, DEFAULT_INPUTS),
  })).sort((a, b) => b.netProfit - a.netProfit);

  assert.equal(ranked[0].id, "depop");
  assert.equal(ranked[0].netProfit, 28.76);
  assert.equal(ranked[0].totalMarketplaceFees, 2.24);

  assert.equal(ranked.at(-1).id, "poshmark");
  assert.equal(ranked.at(-1).netProfit, 21.0);
  assert.equal(ranked.at(-1).totalMarketplaceFees, 10.0);

  assert.equal(
    Number((ranked[0].netProfit - ranked.at(-1).netProfit).toFixed(2)),
    7.76,
  );

  const ebay = ranked.find((r) => r.id === "ebay");
  assert.equal(ebay.totalMarketplaceFees, 7.76);
  assert.equal(ebay.salesTaxFeeDrag, 0.56);
  assert.equal(ebay.netProfit, 23.24);
});

test("reverse-price solver finds exact minimum cent for $25 target profit on all 8 platforms", () => {
  for (const id of PLATFORMS) {
    const minPrice = solveMinListingPrice(id, { targetNetProfit: 25 });
    assert.ok(minPrice !== null, id);
    const atPrice = calculateMarketplaceBreakdown(id, { itemPrice: minPrice });
    const below = calculateMarketplaceBreakdown(id, {
      itemPrice: Number((minPrice - 0.01).toFixed(2)),
    });
    assert.ok(atPrice.netProfit >= 25, `${id}: ${atPrice.netProfit}`);
    assert.ok(below.netProfit < 25, `${id}: previous cent should be < 25`);
  }
});

test("reverse-price solver handles eBay $150 sneaker downward fee cliff and Grailed $120 upward cliff", () => {
  const sneakerScenario = {
    ...DEFAULT_INPUTS,
    ebayCategory: 2,
    itemCost: 70,
    actualShippingCost: 12,
    packagingCost: 2,
    targetNetProfit: 45,
  };
  const solvedSneaker = solveMinListingPrice("ebay", sneakerScenario);
  let bruteSneaker = null;
  for (let p = 1; p <= 30000; p++) {
    const net = calculateMarketplaceBreakdown("ebay", {
      ...sneakerScenario,
      itemPrice: p / 100,
    }).netProfit;
    if (net >= 45) {
      bruteSneaker = p / 100;
      break;
    }
  }
  assert.equal(solvedSneaker, bruteSneaker);

  const grailedScenario = {
    ...DEFAULT_INPUTS,
    itemCost: 20,
    actualShippingCost: 8,
    packagingCost: 1,
    targetNetProfit: 78,
  };
  const solvedGrailed = solveMinListingPrice("grailed", grailedScenario);
  let bruteGrailed = null;
  for (let p = 1; p <= 30000; p++) {
    const net = calculateMarketplaceBreakdown("grailed", {
      ...grailedScenario,
      itemPrice: p / 100,
    }).netProfit;
    if (net >= 78) {
      bruteGrailed = p / 100;
      break;
    }
  }
  assert.equal(solvedGrailed, bruteGrailed);
});

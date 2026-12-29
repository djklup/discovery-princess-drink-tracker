import assert from "node:assert/strict";
import test from "node:test";

import {
  addCatalogItem,
  addEntry,
  createEmptyState,
  getNewestEntries,
  getSummary,
  removeEntry,
} from "../src/tracker.js";

test("summarizes logged drinks by unique drink and venue, and adds known prices", () => {
  let state = createEmptyState();
  state = addCatalogItem(state, "venues", "The Wake");
  state = addCatalogItem(state, "venues", "Good Spirits");
  state = addCatalogItem(state, "drinks", "Mango Mojito");
  state = addCatalogItem(state, "drinks", "Sea Breeze");
  state = addEntry(state, {
    id: "first",
    venue: "The Wake",
    drink: "Mango Mojito",
    priceCents: 1250,
    createdAt: "2026-12-28T18:00:00.000Z",
  });
  state = addEntry(state, {
    id: "second",
    venue: "The Wake",
    drink: "Mango Mojito",
    priceCents: null,
    createdAt: "2026-12-28T19:00:00.000Z",
  });
  state = addEntry(state, {
    id: "third",
    venue: "Good Spirits",
    drink: "Sea Breeze",
    priceCents: 900,
    createdAt: "2026-12-28T20:00:00.000Z",
  });

  assert.deepEqual(getSummary(state), {
    drinkCount: 3,
    differentDrinks: 2,
    differentVenues: 2,
    spendCents: 2150,
  });
  assert.deepEqual(getNewestEntries(state).map((entry) => entry.id), [
    "third",
    "second",
    "first",
  ]);
});

test("catalog additions trim names and avoid case-insensitive duplicates", () => {
  const state = addCatalogItem(createEmptyState(), "drinks", "  Sea Breeze  ");
  const duplicate = addCatalogItem(state, "drinks", "sea breeze");

  assert.deepEqual(state.drinks, ["Sea Breeze"]);
  assert.equal(duplicate, state);
});

test("removing a drink updates the summary without changing the prior state", () => {
  let state = addCatalogItem(createEmptyState(), "venues", "The Wake");
  state = addCatalogItem(state, "drinks", "Lemonade");
  state = addEntry(state, {
    id: "sip-1",
    venue: "The Wake",
    drink: "Lemonade",
    priceCents: 500,
    createdAt: "2026-12-28T18:00:00.000Z",
  });

  const remaining = removeEntry(state, "sip-1");

  assert.equal(state.entries.length, 1);
  assert.deepEqual(getSummary(remaining), {
    drinkCount: 0,
    differentDrinks: 0,
    differentVenues: 0,
    spendCents: 0,
  });
});

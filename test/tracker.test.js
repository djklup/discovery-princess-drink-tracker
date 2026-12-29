import assert from "node:assert/strict";
import test from "node:test";

import {
  addDrink,
  addEntry,
  addVenue,
  createEmptyState,
  findDrink,
  getNewestEntries,
  getSummary,
  normalizeState,
  removeEntry,
  updateDrinkPrice,
  updateEntry,
} from "../src/tracker.js";

const defaults = {
  venues: [{ name: "The Wake", category: "Dining" }],
  drinks: [
    {
      name: "Mojito",
      category: "Cocktails",
      priceCents: 1500,
      priceIsEstimate: true,
      isNonAlcoholic: false,
    },
  ],
};

test("migrates older string catalogs and entries without dropping saved details", () => {
  const state = normalizeState(
    {
      venues: ["The Wake", "Good Spirits"],
      drinks: ["Mojito", "Sea Breeze"],
      entries: [
        {
          id: "legacy",
          venue: "The Wake",
          drink: "Mojito",
          priceCents: 1250,
          createdAt: "2026-12-28T18:00:00.000Z",
        },
      ],
    },
    defaults,
  );

  assert.equal(state.venues.length, 2);
  assert.equal(state.venues[0].category, "Dining");
  assert.equal(findDrink(state, "Mojito").priceCents, 1500);
  assert.equal(findDrink(state, "Sea Breeze").priceCents, null);
  assert.deepEqual(state.entries[0], {
    id: "legacy",
    venue: "The Wake",
    drink: "Mojito",
    priceCents: 1250,
    createdAt: "2026-12-28T18:00:00.000Z",
    priceIsEstimate: false,
    isNonAlcoholic: false,
    notes: "",
  });
});

test("tracks estimated and receipt prices, non-alcoholic drinks, and notes", () => {
  let state = normalizeState(createEmptyState(), defaults);
  state = addEntry(state, {
    id: "first",
    venue: "The Wake",
    drink: "Mojito",
    priceCents: 1500,
    priceIsEstimate: true,
    notes: "Extra mint",
  });
  state = addEntry(state, {
    id: "second",
    venue: "The Wake",
    drink: "Mojito",
    priceCents: 900,
    isNonAlcoholic: true,
  });

  assert.deepEqual(getSummary(state), {
    drinkCount: 2,
    differentDrinks: 1,
    differentVenues: 1,
    nonAlcoholicCount: 1,
    spendCents: 2400,
    estimatedSpendCents: 1500,
  });
  assert.equal(state.entries[0].notes, "Extra mint");
  assert.equal(state.entries[0].priceIsEstimate, true);
  assert.equal(state.entries[1].isNonAlcoholic, true);
});

test("adds catalog items without case-insensitive duplicates and can update prices", () => {
  let state = normalizeState(createEmptyState(), defaults);
  state = addVenue(state, "  Pool Bar  ", "Bars & lounges");
  state = addDrink(state, {
    name: "  Sea Breeze  ",
    category: "Cocktails",
    priceCents: 1400,
    priceIsEstimate: true,
    isNonAlcoholic: false,
  });
  const duplicate = addDrink(state, {
    name: "sea breeze",
    category: "Cocktails",
    priceCents: 1200,
    priceIsEstimate: true,
    isNonAlcoholic: false,
  });
  const repriced = updateDrinkPrice(state, "Sea Breeze", 1650);

  assert.equal(duplicate, state);
  assert.equal(state.drinks.length, 2);
  assert.equal(findDrink(repriced, "sea breeze").priceCents, 1650);
  assert.equal(findDrink(repriced, "sea breeze").priceIsEstimate, false);
});

test("edits and removes entries without mutating prior state", () => {
  let state = normalizeState(createEmptyState(), defaults);
  state = addEntry(state, {
    id: "sip-1",
    venue: "The Wake",
    drink: "Mojito",
    priceCents: 1500,
    createdAt: "2026-12-28T18:00:00.000Z",
  });
  const edited = updateEntry(state, "sip-1", {
    priceCents: 1200,
    priceIsEstimate: false,
    isNonAlcoholic: true,
    notes: "No rum",
  });
  const removed = removeEntry(edited, "sip-1");

  assert.equal(state.entries[0].priceCents, 1500);
  assert.equal(edited.entries[0].priceCents, 1200);
  assert.equal(edited.entries[0].isNonAlcoholic, true);
  assert.equal(edited.entries[0].notes, "No rum");
  assert.equal(removed.entries.length, 0);
  assert.equal(getSummary(removed).spendCents, 0);
  assert.deepEqual(getNewestEntries(edited).map((entry) => entry.id), ["sip-1"]);
});

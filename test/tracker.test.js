import assert from "node:assert/strict";
import test from "node:test";

import {
  addDrink,
  addEntry,
  addVenue,
  createEmptyState,
  findDrink,
  getAverageDrinksPerDay,
  getNewestEntries,
  getRecentDrinks,
  getSummary,
  normalizeState,
  removeEntry,
  setSpecialtyCocktail,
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
    didNotFinish: false,
    notes: "",
    tasteRating: null,
    presentationRating: null,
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
    tasteRating: "high",
    presentationRating: "low",
  });
  state = addEntry(state, {
    id: "second",
    venue: "The Wake",
    drink: "Mojito",
    priceCents: 900,
    isNonAlcoholic: true,
    didNotFinish: true,
  });

  assert.deepEqual(getSummary(state), {
    drinkCount: 2,
    differentDrinks: 1,
    differentVenues: 1,
    nonAlcoholicCount: 1,
    unfinishedCount: 1,
    drinkValueCents: 2400,
    estimatedDrinkValueCents: 1500,
    specialtyCocktailsTried: 0,
    specialtyCocktailCount: 0,
  });
  assert.equal(state.entries[0].notes, "Extra mint");
  assert.equal(state.entries[0].tasteRating, "high");
  assert.equal(state.entries[0].presentationRating, "low");
  assert.equal(state.entries[0].priceIsEstimate, true);
  assert.equal(state.entries[1].isNonAlcoholic, true);
  assert.equal(state.entries[1].didNotFinish, true);
});

test("counts unique specialty cocktails tried from the seeded catalog", () => {
  const specialtyDefaults = {
    venues: defaults.venues,
    drinks: [
      {
        ...defaults.drinks[0],
        name: "Royal Bellini",
        isSpecialtyCocktail: true,
        specialtyVenue: "Bellini's",
      },
    ],
  };
  let state = normalizeState(
    {
      venues: [],
      drinks: [
        {
          name: "Royal Bellini",
          category: "Cocktails",
          priceCents: 1700,
          priceIsEstimate: true,
          isNonAlcoholic: false,
        },
      ],
      entries: [],
    },
    specialtyDefaults,
  );
  assert.equal(findDrink(state, "Royal Bellini").isSpecialtyCocktail, true);
  state = addEntry(state, {
    id: "specialty-1",
    venue: "The Wake",
    drink: "Royal Bellini",
  });
  state = addEntry(state, {
    id: "specialty-2",
    venue: "The Wake",
    drink: "Royal Bellini",
  });

  assert.equal(getSummary(state).specialtyCocktailsTried, 1);
  assert.equal(getSummary(state).specialtyCocktailCount, 1);
});

test("removes a drink from the hunt without deleting its catalog or log data", () => {
  const specialtyDefaults = {
    venues: defaults.venues,
    drinks: [
      {
        ...defaults.drinks[0],
        name: "Royal Bellini",
        isSpecialtyCocktail: true,
        specialtyVenue: "Bellini's",
      },
    ],
  };
  let state = normalizeState(createEmptyState(), specialtyDefaults);
  state = addEntry(state, {
    id: "royal-bellini",
    venue: "The Wake",
    drink: "Royal Bellini",
  });

  const removed = setSpecialtyCocktail(state, "Royal Bellini", false);
  const reopened = normalizeState(JSON.parse(JSON.stringify(removed)), specialtyDefaults);

  assert.equal(findDrink(reopened, "Royal Bellini").isSpecialtyCocktail, false);
  assert.equal(reopened.entries.length, 1);
  assert.equal(reopened.entries[0].drink, "Royal Bellini");
  assert.equal(getSummary(reopened).specialtyCocktailsTried, 0);
  assert.equal(getSummary(reopened).specialtyCocktailCount, 0);

  const restored = setSpecialtyCocktail(reopened, "Royal Bellini", true);
  assert.equal(getSummary(restored).specialtyCocktailsTried, 1);
  assert.equal(getSummary(restored).specialtyCocktailCount, 1);
});

test("rejects ratings outside the supported optional scale", () => {
  const state = normalizeState(createEmptyState(), defaults);

  assert.throws(
    () =>
      addEntry(state, {
        venue: "The Wake",
        drink: "Mojito",
        tasteRating: "excellent",
      }),
    TypeError,
  );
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
    didNotFinish: true,
    notes: "No rum",
    tasteRating: "medium",
    presentationRating: "high",
    createdAt: "2026-12-27T18:30:00.000Z",
  });
  const removed = removeEntry(edited, "sip-1");

  assert.equal(state.entries[0].priceCents, 1500);
  assert.equal(edited.entries[0].priceCents, 1200);
  assert.equal(edited.entries[0].isNonAlcoholic, true);
  assert.equal(edited.entries[0].didNotFinish, true);
  assert.equal(edited.entries[0].notes, "No rum");
  assert.equal(edited.entries[0].tasteRating, "medium");
  assert.equal(edited.entries[0].presentationRating, "high");
  assert.equal(edited.entries[0].createdAt, "2026-12-27T18:30:00.000Z");
  assert.equal(removed.entries.length, 0);
  assert.equal(getSummary(removed).drinkValueCents, 0);
  assert.deepEqual(getNewestEntries(edited).map((entry) => entry.id), ["sip-1"]);
});

test("averages drinks over calendar days since the first logged day", () => {
  const firstDay = new Date(2026, 11, 27, 12).toISOString();
  const laterDay = new Date(2026, 11, 29, 12).toISOString();
  let state = normalizeState(createEmptyState(), defaults);
  state = addEntry(state, {
    id: "day-one",
    venue: "The Wake",
    drink: "Mojito",
    createdAt: firstDay,
  });
  state = addEntry(state, {
    id: "day-three",
    venue: "The Wake",
    drink: "Mojito",
    createdAt: laterDay,
  });

  assert.equal(getAverageDrinksPerDay(state.entries, new Date(2026, 11, 29)), 2 / 3);
  assert.equal(getAverageDrinksPerDay([], new Date(2026, 11, 29)), 0);
});

test("returns distinct recent drinks in newest-first order with a limit", () => {
  const recentDefaults = {
    venues: defaults.venues,
    drinks: [
      ...defaults.drinks,
      {
        name: "Sea Breeze",
        category: "Cocktails",
        priceCents: 1400,
        priceIsEstimate: true,
        isNonAlcoholic: false,
      },
    ],
  };
  let state = normalizeState(createEmptyState(), recentDefaults);
  state = addEntry(state, {
    id: "older-mojito",
    venue: "The Wake",
    drink: "Mojito",
    createdAt: "2026-12-28T10:00:00.000Z",
  });
  state = addEntry(state, {
    id: "sea-breeze",
    venue: "The Wake",
    drink: "Sea Breeze",
    createdAt: "2026-12-29T10:00:00.000Z",
  });
  state = addEntry(state, {
    id: "newer-mojito",
    venue: "The Wake",
    drink: "Mojito",
    createdAt: "2026-12-30T10:00:00.000Z",
  });

  assert.deepEqual(getRecentDrinks(state, 1).map((drink) => drink.name), ["Mojito"]);
  assert.deepEqual(getRecentDrinks(state).map((drink) => drink.name), [
    "Mojito",
    "Sea Breeze",
  ]);
  assert.deepEqual(getRecentDrinks(state, 0), []);
});

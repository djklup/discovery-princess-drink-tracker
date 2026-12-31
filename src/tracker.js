export function createEmptyState() {
  return { venues: [], drinks: [], entries: [] };
}

export function createSeededState(defaults) {
  return normalizeState(createEmptyState(), defaults);
}

export function normalizeState(savedState, defaults = {}) {
  if (
    !savedState ||
    !Array.isArray(savedState.venues) ||
    !Array.isArray(savedState.drinks) ||
    !Array.isArray(savedState.entries)
  ) {
    throw new TypeError("Saved tracker data has an unexpected format.");
  }

  const state = {
    venues: mergeCatalog(defaults.venues ?? [], savedState.venues, normalizeVenue),
    drinks: mergeCatalog(defaults.drinks ?? [], savedState.drinks, normalizeDrink),
    entries: savedState.entries.map(normalizeEntry),
  };
  validateState(state);
  return state;
}

export function validateState(value) {
  const validVenue = (venue) =>
    venue &&
    typeof venue.name === "string" &&
    typeof venue.category === "string";
  const validDrink = (drink) =>
    drink &&
    typeof drink.name === "string" &&
    typeof drink.category === "string" &&
    isValidPrice(drink.priceCents) &&
    typeof drink.priceIsEstimate === "boolean" &&
    typeof drink.isNonAlcoholic === "boolean" &&
    typeof drink.isSpecialtyCocktail === "boolean" &&
    typeof drink.specialtyVenue === "string";

  if (
    !value ||
    !Array.isArray(value.venues) ||
    !value.venues.every(validVenue) ||
    !Array.isArray(value.drinks) ||
    !value.drinks.every(validDrink) ||
    !Array.isArray(value.entries)
  ) {
    throw new TypeError("Saved tracker data has an unexpected format.");
  }

  const validEntry = value.entries.every(
    (entry) =>
      entry &&
      typeof entry.id === "string" &&
      typeof entry.drink === "string" &&
      typeof entry.venue === "string" &&
      typeof entry.createdAt === "string" &&
      Number.isFinite(new Date(entry.createdAt).getTime()) &&
      isValidPrice(entry.priceCents) &&
      typeof entry.priceIsEstimate === "boolean" &&
      typeof entry.isNonAlcoholic === "boolean" &&
      typeof entry.didNotFinish === "boolean" &&
      typeof entry.notes === "string" &&
      isValidRating(entry.tasteRating) &&
      isValidRating(entry.presentationRating),
  );
  if (!validEntry) {
    throw new TypeError("Saved tracker data has an unexpected format.");
  }
}

export function addVenue(state, name, category = "Other places") {
  const venue = normalizeVenue({ name, category });
  if (!venue.name) {
    throw new TypeError("Enter a place name before adding it.");
  }

  if (state.venues.some((item) => sameName(item.name, venue.name))) {
    return state;
  }
  return { ...state, venues: [...state.venues, venue] };
}

export function addDrink(state, details) {
  const drink = normalizeDrink(details);
  if (!drink.name) {
    throw new TypeError("Enter a drink name before adding it.");
  }
  if (!isValidPrice(drink.priceCents)) {
    throw new TypeError("Drink price must be a non-negative amount in cents.");
  }
  if (state.drinks.some((item) => sameName(item.name, drink.name))) {
    return state;
  }
  return { ...state, drinks: [...state.drinks, drink] };
}

export function updateDrinkPrice(state, drinkName, priceCents) {
  if (!isValidPrice(priceCents)) {
    throw new TypeError("Drink price must be a non-negative amount in cents.");
  }
  if (!findDrink(state, drinkName)) {
    throw new TypeError("Choose a saved drink before changing its price.");
  }

  return {
    ...state,
    drinks: state.drinks.map((drink) =>
      sameName(drink.name, drinkName)
        ? { ...drink, priceCents, priceIsEstimate: false }
        : drink,
    ),
  };
}

export function setSpecialtyCocktail(state, drinkName, included, venue) {
  if (typeof included !== "boolean") {
    throw new TypeError("Choose whether the drink belongs in the cocktail hunt.");
  }
  if (venue !== undefined && typeof venue !== "string") {
    throw new TypeError("Cocktail hunt venue must be text.");
  }

  const drink = findDrink(state, drinkName);
  if (!drink) {
    throw new TypeError("Choose a saved drink before changing the cocktail hunt.");
  }

  const specialtyVenue =
    venue?.trim() || drink.specialtyVenue || (included ? "Added by you" : "");
  return {
    ...state,
    drinks: state.drinks.map((item) =>
      sameName(item.name, drinkName)
        ? { ...item, isSpecialtyCocktail: included, specialtyVenue }
        : item,
    ),
  };
}

export function findDrink(state, name) {
  return state.drinks.find((drink) => sameName(drink.name, name)) ?? null;
}

export function getRecentDrinks(state, limit = 10) {
  if (!Number.isInteger(limit) || limit < 0) {
    throw new RangeError("Recent drink limit must be a non-negative integer.");
  }
  if (limit === 0) {
    return [];
  }

  const recent = [];
  const seen = new Set();
  for (const entry of getNewestEntries(state)) {
    const key = entry.drink.toLocaleLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);

    const drink = findDrink(state, entry.drink);
    if (drink) {
      recent.push(drink);
      if (recent.length === limit) {
        return recent;
      }
    }
  }
  return recent;
}

export function addEntry(state, details) {
  return { ...state, entries: [...state.entries, createEntry(state, details)] };
}

export function updateEntry(state, id, changes) {
  const existing = state.entries.find((entry) => entry.id === id);
  if (!existing) {
    throw new TypeError("That drink is no longer in the log.");
  }

  const updated = createEntry(state, { ...existing, ...changes, id });
  return {
    ...state,
    entries: state.entries.map((entry) => (entry.id === id ? updated : entry)),
  };
}

export function removeEntry(state, id) {
  return {
    ...state,
    entries: state.entries.filter((entry) => entry.id !== id),
  };
}

export function getSummary(state) {
  const drinks = new Set(
    state.entries.map((entry) => entry.drink.toLocaleLowerCase()),
  );
  const venues = new Set(
    state.entries.map((entry) => entry.venue.toLocaleLowerCase()),
  );
  const drinkValueCents = state.entries.reduce(
    (total, entry) => total + (entry.priceCents ?? 0),
    0,
  );
  const estimatedDrinkValueCents = state.entries.reduce(
    (total, entry) =>
      total + (entry.priceIsEstimate ? (entry.priceCents ?? 0) : 0),
    0,
  );
  const specialtyDrinkNames = new Set(
    state.drinks
      .filter((drink) => drink.isSpecialtyCocktail)
      .map((drink) => drink.name.toLocaleLowerCase()),
  );
  const specialtyCocktailsTried = new Set(
    state.entries
      .filter((entry) =>
        specialtyDrinkNames.has(entry.drink.toLocaleLowerCase()),
      )
      .map((entry) => entry.drink.toLocaleLowerCase()),
  );

  return {
    drinkCount: state.entries.length,
    differentDrinks: drinks.size,
    differentVenues: venues.size,
    nonAlcoholicCount: state.entries.filter((entry) => entry.isNonAlcoholic)
      .length,
    unfinishedCount: state.entries.filter((entry) => entry.didNotFinish).length,
    drinkValueCents,
    estimatedDrinkValueCents,
    specialtyCocktailsTried: specialtyCocktailsTried.size,
    specialtyCocktailCount: specialtyDrinkNames.size,
  };
}

export function getAverageDrinksPerDay(entries, today = new Date()) {
  if (!entries.length) {
    return 0;
  }

  const earliest = entries.reduce((result, entry) => {
    const date = new Date(entry.createdAt);
    return date < result ? date : result;
  }, new Date(entries[0].createdAt));
  const firstDay = new Date(
    earliest.getFullYear(),
    earliest.getMonth(),
    earliest.getDate(),
  );
  const currentDay = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  const daysSinceFirstLog =
    Math.max(
      0,
      Math.round((currentDay.getTime() - firstDay.getTime()) / 86400000),
    ) + 1;
  return entries.length / daysSinceFirstLog;
}

export function getNewestEntries(state) {
  return [...state.entries].sort(
    (first, second) =>
      new Date(second.createdAt).getTime() -
      new Date(first.createdAt).getTime(),
  );
}

function createEntry(state, details) {
  const venue = state.venues.find((item) => sameName(item.name, details.venue));
  const drink = findDrink(state, details.drink);
  if (!venue || !drink) {
    throw new TypeError("Choose a saved place and drink before logging.");
  }

  const priceCents =
    details.priceCents === undefined
      ? drink.priceCents
      : details.priceCents;
  if (!isValidPrice(priceCents)) {
    throw new TypeError("Price must be a non-negative amount in cents.");
  }
  if (
    details.isNonAlcoholic !== undefined &&
    typeof details.isNonAlcoholic !== "boolean"
  ) {
    throw new TypeError("Choose whether the drink is non-alcoholic.");
  }
  if (
    details.didNotFinish !== undefined &&
    typeof details.didNotFinish !== "boolean"
  ) {
    throw new TypeError("Choose whether the drink was finished.");
  }
  if (details.notes !== undefined && typeof details.notes !== "string") {
    throw new TypeError("Notes must be text.");
  }
  if (
    (details.tasteRating !== undefined && !isValidRating(details.tasteRating)) ||
    (details.presentationRating !== undefined &&
      !isValidRating(details.presentationRating))
  ) {
    throw new TypeError("Drink ratings must be low, medium, high, or unset.");
  }

  return {
    id: details.id ?? createId(),
    drink: drink.name,
    venue: venue.name,
    priceCents,
    priceIsEstimate:
      priceCents !== null &&
      (details.priceIsEstimate ??
        (details.priceCents === undefined && drink.priceIsEstimate)),
    isNonAlcoholic: details.isNonAlcoholic ?? drink.isNonAlcoholic,
    didNotFinish: details.didNotFinish ?? false,
    notes: details.notes ?? "",
    tasteRating: details.tasteRating ?? null,
    presentationRating: details.presentationRating ?? null,
    createdAt: details.createdAt ?? new Date().toISOString(),
  };
}

function mergeCatalog(defaultItems, savedItems, normalize) {
  const result = [];
  const positions = new Map();

  for (const rawItem of [...defaultItems, ...savedItems]) {
    const item = normalize(rawItem);
    if (!item.name) {
      throw new TypeError("Saved tracker data has an empty catalog item.");
    }

    const key = item.name.toLocaleLowerCase();
    const existingIndex = positions.get(key);
    if (existingIndex === undefined) {
      positions.set(key, result.length);
      result.push(item);
    } else if (typeof rawItem !== "string") {
      const existing = result[existingIndex];
      const merged = { ...existing, ...item };
      if ("isSpecialtyCocktail" in existing) {
        merged.isSpecialtyCocktail = Object.prototype.hasOwnProperty.call(
          rawItem,
          "isSpecialtyCocktail",
        )
          ? item.isSpecialtyCocktail
          : existing.isSpecialtyCocktail;
        merged.specialtyVenue = item.specialtyVenue || existing.specialtyVenue;
      }
      result[existingIndex] = merged;
    }
  }
  return result;
}

function normalizeVenue(value) {
  if (typeof value === "string") {
    return { name: value.trim(), category: "Other places" };
  }
  if (!value || typeof value.name !== "string") {
    throw new TypeError("Saved tracker data has an invalid place.");
  }

  return {
    name: value.name.trim(),
    category:
      typeof value.category === "string" && value.category
        ? value.category
        : "Other places",
  };
}

function normalizeDrink(value) {
  if (typeof value === "string") {
    return {
      name: value.trim(),
      category: "Other drinks",
      priceCents: null,
      priceIsEstimate: false,
      isNonAlcoholic: false,
      isSpecialtyCocktail: false,
      specialtyVenue: "",
    };
  }
  if (!value || typeof value.name !== "string") {
    throw new TypeError("Saved tracker data has an invalid drink.");
  }

  return {
    name: value.name.trim(),
    category:
      typeof value.category === "string" && value.category
        ? value.category
        : "Other drinks",
    priceCents: value.priceCents ?? null,
    priceIsEstimate: value.priceIsEstimate ?? false,
    isNonAlcoholic: value.isNonAlcoholic ?? false,
    isSpecialtyCocktail: value.isSpecialtyCocktail ?? false,
    specialtyVenue: value.specialtyVenue ?? "",
  };
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== "object") {
    throw new TypeError("Saved tracker data has an invalid drink entry.");
  }

  return {
    ...entry,
    priceCents: entry.priceCents ?? null,
    priceIsEstimate: entry.priceIsEstimate ?? false,
    isNonAlcoholic: entry.isNonAlcoholic ?? false,
    didNotFinish: entry.didNotFinish ?? false,
    notes: entry.notes ?? "",
    tasteRating: entry.tasteRating ?? null,
    presentationRating: entry.presentationRating ?? null,
  };
}

function isValidRating(value) {
  return value === null || ["low", "medium", "high"].includes(value);
}

function isValidPrice(value) {
  return (
    value === null ||
    (Number.isInteger(value) && value >= 0 && value <= 999999)
  );
}

function sameName(first, second) {
  return first.toLocaleLowerCase() === second.toLocaleLowerCase();
}

function createId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

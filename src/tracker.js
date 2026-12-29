export function createEmptyState() {
  return { venues: [], drinks: [], entries: [] };
}

export function validateState(value) {
  if (
    !value ||
    !Array.isArray(value.venues) ||
    !value.venues.every((name) => typeof name === "string") ||
    !Array.isArray(value.drinks) ||
    !value.drinks.every((name) => typeof name === "string") ||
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
      (entry.priceCents === null ||
        (Number.isInteger(entry.priceCents) && entry.priceCents >= 0)),
  );
  if (!validEntry) {
    throw new TypeError("Saved tracker data has an unexpected format.");
  }
}

export function addCatalogItem(state, collection, value) {
  if (collection !== "venues" && collection !== "drinks") {
    throw new TypeError("Choose a valid list for the new item.");
  }

  const name = value.trim();
  if (!name) {
    throw new TypeError("Enter a name before adding it.");
  }

  const exists = state[collection].some(
    (item) => item.toLocaleLowerCase() === name.toLocaleLowerCase(),
  );
  if (exists) {
    return state;
  }

  return { ...state, [collection]: [...state[collection], name] };
}

export function addEntry(state, details) {
  const venue = details.venue.trim();
  const drink = details.drink.trim();
  if (!state.venues.includes(venue) || !state.drinks.includes(drink)) {
    throw new TypeError("Choose a saved place and drink before logging.");
  }
  if (
    details.priceCents !== null &&
    (!Number.isInteger(details.priceCents) || details.priceCents < 0)
  ) {
    throw new TypeError("Price must be a non-negative amount in cents.");
  }

  const entry = {
    id: details.id ?? createId(),
    drink,
    venue,
    priceCents: details.priceCents,
    createdAt: details.createdAt ?? new Date().toISOString(),
  };
  return { ...state, entries: [...state.entries, entry] };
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
  const spendCents = state.entries.reduce(
    (total, entry) => total + (entry.priceCents ?? 0),
    0,
  );

  return {
    drinkCount: state.entries.length,
    differentDrinks: drinks.size,
    differentVenues: venues.size,
    spendCents,
  };
}

export function getNewestEntries(state) {
  return [...state.entries].sort(
    (first, second) =>
      new Date(second.createdAt).getTime() -
      new Date(first.createdAt).getTime(),
  );
}

function createId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

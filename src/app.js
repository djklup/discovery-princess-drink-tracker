import {
  CATEGORY_ESTIMATES_CENTS,
  DEFAULT_DRINKS,
  DEFAULT_VENUES,
  DRINK_CATEGORIES,
} from "./catalog.js";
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
} from "./tracker.js";

const STORAGE_KEY = "sip-deck-tracker-v2";
const LEGACY_STORAGE_KEY = "sip-deck-tracker-v1";
const DEFAULTS = { venues: DEFAULT_VENUES, drinks: DEFAULT_DRINKS };
const elements = {
  notice: document.querySelector("#notice"),
  dialog: document.querySelector("#drink-dialog"),
  form: document.querySelector("#entry-form"),
  venueSearch: document.querySelector("#venue-search"),
  venueSelect: document.querySelector("#venue-select"),
  drinkSearch: document.querySelector("#drink-search"),
  drinkSelect: document.querySelector("#drink-select"),
  priceInput: document.querySelector("#price-input"),
  priceHint: document.querySelector("#price-hint"),
  updatePriceRow: document.querySelector("#update-price-row"),
  updateMenuPrice: document.querySelector("#update-menu-price"),
  nonAlcoholicInput: document.querySelector("#nonalcoholic-input"),
  notesInput: document.querySelector("#notes-input"),
  venueQuickAdd: document.querySelector("#venue-quick-add"),
  newVenueName: document.querySelector("#new-venue-name"),
  newVenueCategory: document.querySelector("#new-venue-category"),
  drinkQuickAdd: document.querySelector("#drink-quick-add"),
  newDrinkName: document.querySelector("#new-drink-name"),
  newDrinkCategory: document.querySelector("#new-drink-category"),
  newDrinkPrice: document.querySelector("#new-drink-price"),
  newDrinkNonAlcoholic: document.querySelector("#new-drink-nonalcoholic"),
  drinkList: document.querySelector("#drink-list"),
  emptyState: document.querySelector("#empty-state"),
};

let state;
let canSave = true;
let editingEntryId = null;
let priceIsEstimate = false;
let priceTouched = false;
let newDrinkPriceTouched = false;
let noticeTimeout;

try {
  const saved =
    localStorage.getItem(STORAGE_KEY) ??
    localStorage.getItem(LEGACY_STORAGE_KEY);
  state = normalizeState(
    saved === null ? createEmptyState() : JSON.parse(saved),
    DEFAULTS,
  );
} catch {
  state = normalizeState(createEmptyState(), DEFAULTS);
  canSave = false;
  showNotice(
    "Saved tracker data couldn't be read or accessed. Logging is paused to protect it; try reopening this page in Safari.",
  );
}

document.querySelector("#open-log").addEventListener("click", () => {
  openDrinkDialog();
});
document.querySelector("#close-dialog").addEventListener("click", closeDialog);
document.querySelector("#cancel-dialog").addEventListener("click", closeDialog);
elements.dialog.addEventListener("click", (event) => {
  if (event.target === elements.dialog) {
    closeDialog();
  }
});
elements.form.addEventListener("submit", saveEntry);
document.querySelector("#delete-entry").addEventListener("click", deleteEntry);

elements.venueSearch.addEventListener("input", renderVenueOptions);
elements.drinkSearch.addEventListener("input", () => {
  const previousSelection = elements.drinkSelect.value;
  renderDrinkOptions();
  if (previousSelection && !elements.drinkSelect.value) {
    clearDrinkSelection();
  }
});
elements.drinkSelect.addEventListener("change", selectDrink);
elements.priceInput.addEventListener("input", () => {
  priceTouched = true;
  priceIsEstimate = false;
  renderPriceHint();
  renderDefaultPriceChoice();
});

document.querySelector("#toggle-venue-add").addEventListener("click", () => {
  toggleQuickAdd(elements.venueQuickAdd, elements.newVenueName);
});
document.querySelector("#toggle-drink-add").addEventListener("click", () => {
  toggleQuickAdd(elements.drinkQuickAdd, elements.newDrinkName);
});
document.querySelector("#save-new-venue").addEventListener("click", saveNewVenue);
document.querySelector("#save-new-drink").addEventListener("click", saveNewDrink);
document.querySelector("#cancel-venue-add").addEventListener("click", () => {
  closeQuickAdd(elements.venueQuickAdd, elements.newVenueName);
});
document.querySelector("#cancel-drink-add").addEventListener("click", () => {
  closeQuickAdd(elements.drinkQuickAdd, elements.newDrinkName);
});
elements.newVenueName.addEventListener("keydown", handleQuickAddEnter(saveNewVenue));
elements.newDrinkName.addEventListener("keydown", handleQuickAddEnter(saveNewDrink));
elements.newDrinkCategory.addEventListener("change", updateNewDrinkSuggestion);
elements.newDrinkPrice.addEventListener("input", () => {
  newDrinkPriceTouched = true;
});

renderDrinkCategoryOptions();
render();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      showNotice(
        "Offline mode couldn't be set up. You can still use the tracker while this page is open.",
      );
    });
  });
}

function openDrinkDialog(entry = null) {
  if (!canSave) {
    return;
  }

  editingEntryId = entry?.id ?? null;
  elements.form.reset();
  elements.venueSearch.value = "";
  elements.drinkSearch.value = "";
  elements.venueQuickAdd.hidden = true;
  elements.drinkQuickAdd.hidden = true;
  elements.updateMenuPrice.checked = false;
  elements.updatePriceRow.hidden = true;
  newDrinkPriceTouched = false;
  updateNewDrinkSuggestion();
  renderVenueOptions();
  renderDrinkOptions();

  const previousVenue = getNewestEntries(state)[0]?.venue ?? "";
  elements.venueSelect.value = entry?.venue ?? previousVenue;
  elements.drinkSelect.value = entry?.drink ?? "";
  elements.notesInput.value = entry?.notes ?? "";
  elements.nonAlcoholicInput.checked = entry?.isNonAlcoholic ?? false;
  elements.priceInput.value =
    entry?.priceCents === null || entry?.priceCents === undefined
      ? ""
      : (entry.priceCents / 100).toFixed(2);
  priceIsEstimate = entry?.priceIsEstimate ?? false;
  priceTouched = false;
  newDrinkPriceTouched = false;

  document.querySelector("#dialog-title").textContent = entry
    ? "Edit your sip"
    : "Log a drink";
  document.querySelector("#dialog-kicker").textContent = entry
    ? "MAKE IT JUST RIGHT"
    : "A LITTLE SIP, SAVED";
  document.querySelector("#submit-entry").textContent = entry
    ? "Save changes"
    : "Log drink";
  document.querySelector("#delete-entry").hidden = !entry;

  renderPriceHint();
  renderDefaultPriceChoice();
  elements.dialog.showModal();
  requestAnimationFrame(() => elements.venueSearch.focus());
}

function closeDialog() {
  if (elements.dialog.open) {
    elements.dialog.close();
  }
  editingEntryId = null;
}

function saveEntry(event) {
  event.preventDefault();
  if (!canSave || !elements.form.reportValidity()) {
    return;
  }

  const priceCents = readPrice(elements.priceInput.value);
  const details = {
    venue: elements.venueSelect.value,
    drink: elements.drinkSelect.value,
    priceCents,
    priceIsEstimate: priceCents !== null && priceIsEstimate && !priceTouched,
    isNonAlcoholic: elements.nonAlcoholicInput.checked,
    notes: elements.notesInput.value.trim(),
  };

  let nextState = editingEntryId
    ? updateEntry(state, editingEntryId, details)
    : addEntry(state, details);

  if (
    elements.updateMenuPrice.checked &&
    priceCents !== null &&
    details.drink
  ) {
    nextState = updateDrinkPrice(nextState, details.drink, priceCents);
  }

  if (commit(nextState)) {
    const message = editingEntryId
      ? "Your drink log is all tidied up."
      : `${details.drink} added to your log. Cheers!`;
    closeDialog();
    showNotice(message, "success");
  }
}

function deleteEntry() {
  const entry = state.entries.find((item) => item.id === editingEntryId);
  if (!entry || !canSave) {
    return;
  }
  if (!globalThis.confirm(`Remove ${entry.drink} from your drink log?`)) {
    return;
  }

  if (commit(removeEntry(state, entry.id))) {
    closeDialog();
    showNotice("Drink removed from your log.", "success");
  }
}

function saveNewVenue() {
  const input = elements.newVenueName;
  input.value = input.value.trim();
  input.setCustomValidity(input.value ? "" : "Enter a place name first.");
  if (!canSave || !input.reportValidity()) {
    return;
  }

  const category = elements.newVenueCategory.value;
  const nextState = addVenue(state, input.value, category);
  const placeName =
    nextState.venues.find(
      (item) => item.name.toLocaleLowerCase() === input.value.toLocaleLowerCase(),
    )?.name ?? input.value;

  if (commit(nextState)) {
    elements.venueSearch.value = "";
    renderVenueOptions();
    elements.venueSelect.value = placeName;
    closeQuickAdd(elements.venueQuickAdd, input);
  }
}

function saveNewDrink() {
  const input = elements.newDrinkName;
  input.value = input.value.trim();
  input.setCustomValidity(input.value ? "" : "Enter a drink name first.");
  if (
    !canSave ||
    !input.reportValidity() ||
    !elements.newDrinkPrice.reportValidity()
  ) {
    return;
  }

  const priceCents = readPrice(elements.newDrinkPrice.value);
  const category = elements.newDrinkCategory.value;
  const drinkDetails = {
    name: input.value,
    category,
    priceCents,
    priceIsEstimate: priceCents !== null && !newDrinkPriceTouched,
    isNonAlcoholic: elements.newDrinkNonAlcoholic.checked,
  };
  const nextState = addDrink(state, drinkDetails);
  const savedDrink =
    nextState.drinks.find(
      (item) => item.name.toLocaleLowerCase() === input.value.toLocaleLowerCase(),
    ) ?? null;

  if (commit(nextState) && savedDrink) {
    elements.drinkSearch.value = "";
    renderDrinkOptions();
    elements.drinkSelect.value = savedDrink.name;
    elements.priceInput.value =
      savedDrink.priceCents === null
        ? ""
        : (savedDrink.priceCents / 100).toFixed(2);
    priceIsEstimate = savedDrink.priceIsEstimate;
    priceTouched = false;
    elements.nonAlcoholicInput.checked = savedDrink.isNonAlcoholic;
    renderPriceHint();
    renderDefaultPriceChoice();
    closeQuickAdd(elements.drinkQuickAdd, input);
  }
}

function selectDrink() {
  const drink = findDrink(state, elements.drinkSelect.value);
  elements.priceInput.value =
    drink?.priceCents === null || !drink
      ? ""
      : (drink.priceCents / 100).toFixed(2);
  priceIsEstimate = Boolean(drink?.priceIsEstimate && drink.priceCents !== null);
  priceTouched = false;
  elements.nonAlcoholicInput.checked = drink?.isNonAlcoholic ?? false;
  elements.updateMenuPrice.checked = false;
  renderPriceHint();
  renderDefaultPriceChoice();
}

function clearDrinkSelection() {
  elements.priceInput.value = "";
  elements.nonAlcoholicInput.checked = false;
  priceIsEstimate = false;
  priceTouched = false;
  elements.updateMenuPrice.checked = false;
  renderPriceHint();
  renderDefaultPriceChoice();
}

function renderPriceHint() {
  const drink = findDrink(state, elements.drinkSelect.value);
  if (!elements.priceInput.value) {
    elements.priceHint.textContent =
      "No price entered; this drink won't add to the spend total.";
  } else if (priceIsEstimate && !priceTouched) {
    elements.priceHint.textContent =
      "Starting estimate. Edit it to match your receipt.";
  } else if (drink?.priceIsEstimate) {
    elements.priceHint.textContent =
      "Price entered by you. You can also update the saved estimate below.";
  } else {
    elements.priceHint.textContent = "Price entered by you.";
  }
}

function renderDefaultPriceChoice() {
  const drink = findDrink(state, elements.drinkSelect.value);
  const enteredPrice = readPrice(elements.priceInput.value);
  elements.updatePriceRow.hidden =
    !drink ||
    enteredPrice === null ||
    enteredPrice === drink.priceCents ||
    !priceTouched;
  if (elements.updatePriceRow.hidden) {
    elements.updateMenuPrice.checked = false;
  }
}

function render() {
  renderVenueOptions();
  renderDrinkOptions();
  renderSummary();
  renderHistory();
  document.querySelector("#open-log").disabled = !canSave;
}

function renderVenueOptions() {
  renderGroupedOptions(
    elements.venueSelect,
    "Choose a place",
    state.venues,
    elements.venueSearch.value,
  );
}

function renderDrinkOptions() {
  renderGroupedOptions(
    elements.drinkSelect,
    "Choose a drink",
    state.drinks,
    elements.drinkSearch.value,
  );
}

function renderDrinkCategoryOptions() {
  const categories = [...DRINK_CATEGORIES, "Other drinks"];
  elements.newDrinkCategory.replaceChildren(
    ...categories.map((category) => new Option(category, category)),
  );
}

function renderGroupedOptions(select, placeholder, items, search) {
  const selected = select.value;
  const query = search.trim().toLocaleLowerCase();
  const groups = new Map();

  for (const item of items) {
    if (
      query &&
      !item.name.toLocaleLowerCase().includes(query) &&
      !item.category.toLocaleLowerCase().includes(query)
    ) {
      continue;
    }
    if (!groups.has(item.category)) {
      groups.set(item.category, []);
    }
    groups.get(item.category).push(item);
  }

  select.replaceChildren(new Option(placeholder, ""));
  for (const [category, categoryItems] of groups) {
    const group = document.createElement("optgroup");
    group.label = category;
    for (const item of categoryItems) {
      group.append(new Option(item.name, item.name));
    }
    select.append(group);
  }

  select.value = items.some(
    (item) => item.name === selected && (!query || groups.get(item.category)?.includes(item)),
  )
    ? selected
    : "";
  select.disabled = !canSave;
}

function renderSummary() {
  const summary = getSummary(state);
  document.querySelector("#drink-count").textContent = String(summary.drinkCount);
  document.querySelector("#different-drinks").textContent = String(
    summary.differentDrinks,
  );
  document.querySelector("#different-venues").textContent = String(
    summary.differentVenues,
  );
  document.querySelector("#nonalcoholic-count").textContent = String(
    summary.nonAlcoholicCount,
  );
  document.querySelector("#spend-total").textContent = formatPrice(
    summary.spendCents,
  );
  document.querySelector("#entry-count").textContent = String(summary.drinkCount);

  const missingPriceCount = state.entries.filter(
    (entry) => entry.priceCents === null,
  ).length;
  const notes = [];
  if (summary.estimatedSpendCents > 0) {
    notes.push(`${formatPrice(summary.estimatedSpendCents)} is based on estimates.`);
  }
  if (missingPriceCount > 0) {
    notes.push(`${missingPriceCount} logged ${missingPriceCount === 1 ? "drink has" : "drinks have"} no price yet.`);
  }
  const estimateNote = document.querySelector("#estimate-note");
  estimateNote.textContent = notes.join(" ");
  estimateNote.hidden = notes.length === 0;
}

function renderHistory() {
  const entries = getNewestEntries(state);
  elements.emptyState.hidden = entries.length > 0;
  elements.drinkList.replaceChildren();

  for (const entry of entries) {
    const item = document.createElement("li");
    item.className = "drink-entry";

    const button = document.createElement("button");
    button.className = "entry-edit";
    button.type = "button";
    button.disabled = !canSave;
    button.setAttribute(
      "aria-label",
      `Edit ${entry.drink} from ${entry.venue}${entry.isNonAlcoholic ? ", non-alcoholic" : ""}`,
    );
    button.addEventListener("click", () => openDrinkDialog(entry));

    const icon = document.createElement("span");
    icon.className = "drink-entry-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = entry.isNonAlcoholic ? "🥤" : "🍹";

    const copy = document.createElement("span");
    copy.className = "drink-entry-copy";
    const title = document.createElement("span");
    title.className = "drink-entry-title";
    const name = document.createElement("span");
    name.className = "drink-entry-name";
    name.textContent = entry.drink;
    title.append(name);
    if (entry.isNonAlcoholic) {
      const badge = document.createElement("span");
      badge.className = "nonalcoholic-tag";
      badge.textContent = "ZERO-PROOF";
      title.append(badge);
    }

    const meta = document.createElement("span");
    meta.className = "drink-entry-meta";
    meta.textContent = `${entry.venue} · ${formatDate(entry.createdAt)}`;
    copy.append(title, meta);
    if (entry.notes) {
      const note = document.createElement("span");
      note.className = "drink-entry-notes";
      note.textContent = entry.notes;
      copy.append(note);
    }

    const price = document.createElement("span");
    price.className = "drink-entry-price";
    if (entry.priceCents === null) {
      price.textContent = "—";
    } else {
      price.append(document.createTextNode(formatPrice(entry.priceCents)));
      if (entry.priceIsEstimate) {
        const estimate = document.createElement("span");
        estimate.className = "estimate-tag";
        estimate.textContent = "estimate";
        price.append(estimate);
      }
    }

    const arrow = document.createElement("span");
    arrow.className = "entry-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "›";
    button.append(icon, copy, price, arrow);
    item.append(button);
    elements.drinkList.append(item);
  }
}

function toggleQuickAdd(panel, input) {
  panel.hidden = !panel.hidden;
  if (!panel.hidden) {
    input.focus();
  }
}

function closeQuickAdd(panel, input) {
  panel.hidden = true;
  input.value = "";
  input.setCustomValidity("");
}

function handleQuickAddEnter(action) {
  return (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      action();
    }
  };
}

function updateNewDrinkSuggestion() {
  const category = elements.newDrinkCategory.value;
  if (!newDrinkPriceTouched) {
    const cents = CATEGORY_ESTIMATES_CENTS[category] ?? 1200;
    elements.newDrinkPrice.value = (cents / 100).toFixed(2);
  }
  elements.newDrinkNonAlcoholic.checked = isNonAlcoholicCategory(category);
}

function isNonAlcoholicCategory(category) {
  return (
    category === "Zero-proof cocktails" ||
    category === "Soft drinks & juice" ||
    category === "Coffee & tea"
  );
}

function readPrice(value) {
  if (value === "") {
    return null;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 9999.99) {
    throw new TypeError("Enter a price between $0.00 and $9,999.99.");
  }
  return Math.round(amount * 100);
}

function formatPrice(cents) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function commit(nextState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    showNotice(
      "This change couldn't be saved on your device. Check your available storage and try again.",
    );
    return false;
  }

  state = nextState;
  render();
  return true;
}

function showNotice(message, kind = "error") {
  clearTimeout(noticeTimeout);
  elements.notice.textContent = message;
  elements.notice.dataset.kind = kind;
  elements.notice.hidden = false;
  if (kind === "success") {
    noticeTimeout = setTimeout(() => {
      elements.notice.hidden = true;
    }, 3500);
  }
}

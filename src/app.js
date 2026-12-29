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
  getAverageDrinksPerDay,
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
const MAX_SUGGESTIONS = 8;
const elements = {
  notice: document.querySelector("#notice"),
  dialog: document.querySelector("#drink-dialog"),
  form: document.querySelector("#entry-form"),
  venueSearch: document.querySelector("#venue-search"),
  venueOptions: document.querySelector("#venue-options"),
  drinkSearch: document.querySelector("#drink-search"),
  drinkOptions: document.querySelector("#drink-options"),
  drinkTabs: document.querySelector("#drink-category-tabs"),
  priceInput: document.querySelector("#price-input"),
  priceHint: document.querySelector("#price-hint"),
  updatePriceRow: document.querySelector("#update-price-row"),
  updateMenuPrice: document.querySelector("#update-menu-price"),
  nonAlcoholicInput: document.querySelector("#nonalcoholic-input"),
  didNotFinishInput: document.querySelector("#did-not-finish-input"),
  createdAtInput: document.querySelector("#created-at-input"),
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
  infoDialog: document.querySelector("#app-info-dialog"),
  appVersion: document.querySelector("#app-version"),
  appInfoVersion: document.querySelector("#app-info-version"),
};

let state;
let canSave = true;
let editingEntryId = null;
let selectedVenue = "";
let selectedDrink = "";
let activeDrinkCategory = "All";
let suppressSuggestionFocus = false;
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
document.querySelector("#close-dialog").addEventListener("click", closeDrinkDialog);
document.querySelector("#cancel-dialog").addEventListener("click", closeDrinkDialog);
elements.dialog.addEventListener("click", (event) => {
  if (event.target === elements.dialog) {
    closeDrinkDialog();
  }
});
elements.form.addEventListener("submit", saveEntry);
document.querySelector("#delete-entry").addEventListener("click", deleteEntry);

elements.venueSearch.addEventListener("focus", () => {
  if (!suppressSuggestionFocus) {
    renderVenueOptions();
  }
});
elements.venueSearch.addEventListener("input", () => {
  selectedVenue = "";
  elements.venueSearch.setCustomValidity("");
  renderVenueOptions();
});
elements.venueSearch.addEventListener(
  "keydown",
  handleSuggestionInputKeydown(elements.venueOptions),
);
elements.venueOptions.addEventListener("keydown", handleSuggestionListKeydown);

elements.drinkSearch.addEventListener("focus", () => {
  if (!suppressSuggestionFocus) {
    renderDrinkOptions();
  }
});
elements.drinkSearch.addEventListener("input", () => {
  selectedDrink = "";
  elements.drinkSearch.setCustomValidity("");
  clearDrinkSelection();
  renderDrinkOptions();
});
elements.drinkSearch.addEventListener(
  "keydown",
  handleSuggestionInputKeydown(elements.drinkOptions),
);
elements.drinkOptions.addEventListener("keydown", handleSuggestionListKeydown);
elements.drinkTabs.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-category]");
  if (!tab) {
    return;
  }
  activeDrinkCategory = tab.dataset.category;
  const selected = findDrink(state, selectedDrink);
  if (
    selected &&
    activeDrinkCategory !== "All" &&
    selected.category !== activeDrinkCategory
  ) {
    selectedDrink = "";
    elements.drinkSearch.value = "";
    clearDrinkSelection();
  }
  renderDrinkTabs();
  renderDrinkOptions();
});

elements.priceInput.addEventListener("input", () => {
  priceTouched = true;
  priceIsEstimate = false;
  renderPriceHint();
  renderDefaultPriceChoice();
});

document.querySelector("#toggle-venue-add").addEventListener("click", () => {
  hideSuggestions(elements.venueSearch, elements.venueOptions);
  toggleQuickAdd(elements.venueQuickAdd, elements.newVenueName);
});
document.querySelector("#toggle-drink-add").addEventListener("click", () => {
  hideSuggestions(elements.drinkSearch, elements.drinkOptions);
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

document.querySelector("#open-app-info").addEventListener("click", () => {
  elements.infoDialog.showModal();
});
document.querySelector("#close-app-info").addEventListener("click", closeInfoDialog);
elements.infoDialog.addEventListener("click", (event) => {
  if (event.target === elements.infoDialog) {
    closeInfoDialog();
  }
});

renderDrinkCategoryOptions();
renderDrinkTabs();
render();
loadVersion();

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
  elements.venueQuickAdd.hidden = true;
  elements.drinkQuickAdd.hidden = true;
  elements.updateMenuPrice.checked = false;
  elements.updatePriceRow.hidden = true;
  activeDrinkCategory = "All";
  renderDrinkTabs();

  const previousVenue = getNewestEntries(state)[0]?.venue ?? "";
  setSelectedVenue(entry?.venue ?? previousVenue);
  setSelectedDrink(entry?.drink ?? "");
  elements.notesInput.value = entry?.notes ?? "";
  elements.nonAlcoholicInput.checked = entry?.isNonAlcoholic ?? false;
  elements.didNotFinishInput.checked = entry?.didNotFinish ?? false;
  elements.priceInput.value =
    entry?.priceCents === null || entry?.priceCents === undefined
      ? ""
      : (entry.priceCents / 100).toFixed(2);
  elements.createdAtInput.max = toDateTimeLocal(new Date());
  elements.createdAtInput.value = toDateTimeLocal(
    entry?.createdAt ? new Date(entry.createdAt) : new Date(),
  );
  priceIsEstimate = entry?.priceIsEstimate ?? false;
  priceTouched = false;
  newDrinkPriceTouched = false;
  updateNewDrinkSuggestion();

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
  requestAnimationFrame(() => {
    elements.venueSearch.focus();
    renderVenueOptions();
  });
}

function closeDrinkDialog() {
  if (elements.dialog.open) {
    elements.dialog.close();
  }
  editingEntryId = null;
  hideSuggestions(elements.venueSearch, elements.venueOptions);
  hideSuggestions(elements.drinkSearch, elements.drinkOptions);
}

function closeInfoDialog() {
  if (elements.infoDialog.open) {
    elements.infoDialog.close();
  }
}

function saveEntry(event) {
  event.preventDefault();
  setSelectionValidity(
    elements.venueSearch,
    selectedVenue,
    state.venues,
    "Choose a place from the suggestions or add a new one.",
  );
  setSelectionValidity(
    elements.drinkSearch,
    selectedDrink,
    state.drinks,
    "Choose a drink from the suggestions or add a new one.",
  );
  if (!canSave || !elements.form.reportValidity()) {
    return;
  }

  const priceCents = readPrice(elements.priceInput.value);
  const details = {
    venue: selectedVenue,
    drink: selectedDrink,
    priceCents,
    priceIsEstimate: priceCents !== null && priceIsEstimate && !priceTouched,
    isNonAlcoholic: elements.nonAlcoholicInput.checked,
    didNotFinish: elements.didNotFinishInput.checked,
    notes: elements.notesInput.value.trim(),
    createdAt: new Date(elements.createdAtInput.value).toISOString(),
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
    closeDrinkDialog();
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
    closeDrinkDialog();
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

  const nextState = addVenue(state, input.value, elements.newVenueCategory.value);
  const venue =
    nextState.venues.find(
      (item) => item.name.toLocaleLowerCase() === input.value.toLocaleLowerCase(),
    ) ?? null;

  if (venue && commit(nextState)) {
    setSelectedVenue(venue.name);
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
  const nextState = addDrink(state, {
    name: input.value,
    category: elements.newDrinkCategory.value,
    priceCents,
    priceIsEstimate: priceCents !== null && !newDrinkPriceTouched,
    isNonAlcoholic: elements.newDrinkNonAlcoholic.checked,
  });
  const drink =
    nextState.drinks.find(
      (item) => item.name.toLocaleLowerCase() === input.value.toLocaleLowerCase(),
    ) ?? null;

  if (drink && commit(nextState)) {
    setSelectedDrink(drink.name);
    elements.priceInput.value =
      drink.priceCents === null ? "" : (drink.priceCents / 100).toFixed(2);
    priceIsEstimate = drink.priceIsEstimate;
    priceTouched = false;
    elements.nonAlcoholicInput.checked = drink.isNonAlcoholic;
    renderPriceHint();
    renderDefaultPriceChoice();
    closeQuickAdd(elements.drinkQuickAdd, input);
  }
}

function setSelectedVenue(name) {
  selectedVenue = name;
  elements.venueSearch.value = name;
  elements.venueSearch.setCustomValidity("");
  hideSuggestions(elements.venueSearch, elements.venueOptions);
}

function setSelectedDrink(name) {
  selectedDrink = name;
  elements.drinkSearch.value = name;
  elements.drinkSearch.setCustomValidity("");
  hideSuggestions(elements.drinkSearch, elements.drinkOptions);
}

function selectDrink() {
  const drink = findDrink(state, selectedDrink);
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

function setSelectionValidity(input, selectedName, items, message) {
  const isSelected = items.some(
    (item) =>
      item.name === selectedName &&
      item.name.toLocaleLowerCase() === input.value.trim().toLocaleLowerCase(),
  );
  input.setCustomValidity(isSelected ? "" : message);
}

function render() {
  renderSummary();
  renderHistory();
  document.querySelector("#open-log").disabled = !canSave;
}

function renderDrinkCategoryOptions() {
  const categories = [...DRINK_CATEGORIES, "Other drinks"];
  elements.newDrinkCategory.replaceChildren(
    ...categories.map((category) => new Option(category, category)),
  );
}

function renderDrinkTabs() {
  const categories = ["All", ...DRINK_CATEGORIES, "Other drinks"];
  elements.drinkTabs.replaceChildren(
    ...categories.map((category) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "category-tab";
      tab.setAttribute("aria-pressed", String(category === activeDrinkCategory));
      tab.dataset.category = category;
      tab.textContent = category;
      return tab;
    }),
  );
}

function renderVenueOptions() {
  renderSuggestions({
    input: elements.venueSearch,
    list: elements.venueOptions,
    items: state.venues,
    selected: setSelectedVenue,
    query: elements.venueSearch.value,
    emptyMessage: "No matching places. Add a custom place below.",
    getDetail: (item) => item.category,
  });
}

function renderDrinkOptions() {
  renderSuggestions({
    input: elements.drinkSearch,
    list: elements.drinkOptions,
    items: state.drinks.filter(
      (item) =>
        activeDrinkCategory === "All" ||
        item.category === activeDrinkCategory,
    ),
    selected: (name) => {
      setSelectedDrink(name);
      selectDrink();
    },
    query: elements.drinkSearch.value,
    emptyMessage: "No matching drinks. Try another category or add one.",
    getDetail: (item) => {
      const price =
        item.priceCents === null ? "" : ` · ${formatPrice(item.priceCents)}`;
      const estimate = item.priceIsEstimate ? " estimate" : "";
      return `${item.category}${price}${estimate}`;
    },
  });
}

function renderSuggestions({
  input,
  list,
  items,
  selected,
  query,
  emptyMessage,
  getDetail,
}) {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const matches = items.filter(
    (item) =>
      !normalizedQuery ||
      item.name.toLocaleLowerCase().includes(normalizedQuery) ||
      item.category.toLocaleLowerCase().includes(normalizedQuery),
  );
  const suggestions = matches.slice(0, MAX_SUGGESTIONS);
  list.replaceChildren();

  if (!suggestions.length) {
    const empty = document.createElement("p");
    empty.className = "suggestion-empty";
    empty.textContent = emptyMessage;
    list.append(empty);
  } else {
    for (const item of suggestions) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "suggestion-option";
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");

      const name = document.createElement("span");
      name.className = "suggestion-name";
      name.textContent = item.name;
      const detail = document.createElement("span");
      detail.className = "suggestion-detail";
      detail.textContent = getDetail(item);
      option.append(name, detail);
      option.addEventListener("click", () => {
        selected(item.name);
        suppressSuggestionFocus = true;
        input.focus({ preventScroll: true });
        suppressSuggestionFocus = false;
      });
      list.append(option);
    }
  }

  if (matches.length > suggestions.length) {
    const hint = document.createElement("p");
    hint.className = "suggestion-more";
    hint.textContent = `Showing ${suggestions.length} of ${matches.length} matches. Type a little more to narrow it down.`;
    list.append(hint);
  }
  list.hidden = false;
  input.setAttribute("aria-expanded", "true");
}

function handleSuggestionInputKeydown(list) {
  return (event) => {
    if (event.key === "ArrowDown" && !list.hidden) {
      event.preventDefault();
      list.querySelector("button[role='option']")?.focus();
    } else if (event.key === "Escape") {
      hideSuggestions(event.currentTarget, list);
    }
  };
}

function handleSuggestionListKeydown(event) {
  const options = [...event.currentTarget.querySelectorAll("button[role='option']")];
  const activeIndex = options.indexOf(document.activeElement);
  if (event.key === "ArrowDown" && activeIndex < options.length - 1) {
    event.preventDefault();
    options[activeIndex + 1]?.focus();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    if (activeIndex <= 0) {
      const input =
        event.currentTarget.id === "venue-options"
          ? elements.venueSearch
          : elements.drinkSearch;
      input.focus();
    } else {
      options[activeIndex - 1]?.focus();
    }
  } else if (event.key === "Escape") {
    const input =
      event.currentTarget.id === "venue-options"
        ? elements.venueSearch
        : elements.drinkSearch;
    hideSuggestions(input, event.currentTarget);
    input.focus();
  }
}

function hideSuggestions(input, list) {
  list.hidden = true;
  input.setAttribute("aria-expanded", "false");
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
  document.querySelector("#unfinished-count").textContent = String(
    summary.unfinishedCount,
  );
  document.querySelector("#drink-value-total").textContent = formatPrice(
    summary.drinkValueCents,
  );
  document.querySelector("#entry-count").textContent = String(summary.drinkCount);

  const average = getAverageDrinksPerDay(state.entries);
  document.querySelector("#average-per-day").textContent =
    new Intl.NumberFormat(undefined, {
      maximumFractionDigits: 1,
    }).format(average);
  document.querySelector("#average-period").textContent =
    state.entries.length > 0 ? "since first log" : "after first log";

  const missingPriceCount = state.entries.filter(
    (entry) => entry.priceCents === null,
  ).length;
  const notes = [];
  if (summary.estimatedDrinkValueCents > 0) {
    notes.push(
      `${formatPrice(summary.estimatedDrinkValueCents)} is based on estimates.`,
    );
  }
  if (missingPriceCount > 0) {
    notes.push(
      `${missingPriceCount} logged ${missingPriceCount === 1 ? "drink has" : "drinks have"} no value yet.`,
    );
  }
  const estimateNote = document.querySelector("#estimate-note");
  estimateNote.textContent = notes.join(" ");
  estimateNote.hidden = false;
}

function renderHistory() {
  const entries = getNewestEntries(state);
  elements.emptyState.hidden = entries.length > 0;
  elements.drinkList.replaceChildren();

  const groups = new Map();
  for (const entry of entries) {
    const day = localDateKey(new Date(entry.createdAt));
    if (!groups.has(day)) {
      groups.set(day, []);
    }
    groups.get(day).push(entry);
  }

  let isFirstGroup = true;
  for (const [day, dayEntries] of groups) {
    const item = document.createElement("li");
    item.className = "day-group";

    const details = document.createElement("details");
    details.className = "day-details";
    details.open = isFirstGroup;
    isFirstGroup = false;

    const heading = document.createElement("summary");
    heading.className = "day-heading";
    const dayName = document.createElement("span");
    dayName.className = "day-name";
    dayName.textContent = formatDayHeading(day);

    const dayStats = document.createElement("span");
    dayStats.className = "day-stats";
    const dayValue = dayEntries.reduce(
      (total, entry) => total + (entry.priceCents ?? 0),
      0,
    );
    const unfinishedCount = dayEntries.filter(
      (entry) => entry.didNotFinish,
    ).length;
    dayStats.textContent =
      `${dayEntries.length} ${dayEntries.length === 1 ? "drink" : "drinks"} · ` +
      `${formatPrice(dayValue)} value` +
      (unfinishedCount ? ` · ${unfinishedCount} unfinished` : "");
    heading.append(dayName, dayStats);

    const dayList = document.createElement("ul");
    dayList.className = "drink-list day-drink-list";
    for (const entry of dayEntries) {
      dayList.append(renderEntry(entry));
    }
    details.append(heading, dayList);
    item.append(details);
    elements.drinkList.append(item);
  }
}

function renderEntry(entry) {
  const item = document.createElement("li");
  item.className = "drink-entry";

  const button = document.createElement("button");
  button.className = "entry-edit";
  button.type = "button";
  button.disabled = !canSave;
  button.setAttribute(
    "aria-label",
    `Edit ${entry.drink} from ${entry.venue}${entry.isNonAlcoholic ? ", non-alcoholic" : ""}${entry.didNotFinish ? ", not finished" : ""}`,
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
  if (entry.didNotFinish) {
    const badge = document.createElement("span");
    badge.className = "unfinished-tag";
    badge.textContent = "NOT FINISHED";
    title.append(badge);
  }

  const meta = document.createElement("span");
  meta.className = "drink-entry-meta";
  meta.textContent = `${entry.venue} · ${formatTime(entry.createdAt)}`;
  copy.append(title, meta);
  if (entry.notes) {
    const note = document.createElement("span");
    note.className = "drink-entry-notes";
    note.textContent = entry.notes;
    copy.append(note);
  }

  const value = document.createElement("span");
  value.className = "drink-entry-price";
  if (entry.priceCents === null) {
    value.textContent = "—";
  } else {
    value.append(document.createTextNode(formatPrice(entry.priceCents)));
    if (entry.priceIsEstimate) {
      const estimate = document.createElement("span");
      estimate.className = "estimate-tag";
      estimate.textContent = "estimate";
      value.append(estimate);
    }
  }

  const arrow = document.createElement("span");
  arrow.className = "entry-arrow";
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "›";
  button.append(icon, copy, value, arrow);
  item.append(button);
  return item;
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

function renderPriceHint() {
  const drink = findDrink(state, selectedDrink);
  if (!elements.priceInput.value) {
    elements.priceHint.textContent =
      "No menu value entered; it won't add to the total.";
  } else if (priceIsEstimate && !priceTouched) {
    elements.priceHint.textContent =
      "Starting estimate. Edit it to match the shipboard menu.";
  } else if (drink?.priceIsEstimate) {
    elements.priceHint.textContent =
      "Value entered by you. You can also update this drink's default.";
  } else {
    elements.priceHint.textContent = "Menu value entered by you.";
  }
}

function renderDefaultPriceChoice() {
  const drink = findDrink(state, selectedDrink);
  const enteredPrice = parsePriceOrNull(elements.priceInput.value);
  elements.updatePriceRow.hidden =
    !drink ||
    enteredPrice === null ||
    enteredPrice === drink.priceCents;
  if (elements.updatePriceRow.hidden) {
    elements.updateMenuPrice.checked = false;
  }
}

function parsePriceOrNull(value) {
  if (value === "") {
    return null;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 9999.99) {
    return null;
  }
  return Math.round(amount * 100);
}

function localDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDayHeading(dayKey) {
  const [year, month, day] = dayKey.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  const today = localDateKey(new Date());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dayKey === today) {
    return "Today";
  }
  if (dayKey === localDateKey(yesterday)) {
    return "Yesterday";
  }
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function toDateTimeLocal(date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function formatPrice(cents) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

function loadVersion() {
  fetch("./version.json")
    .then((response) => {
      if (!response.ok) {
        throw new Error("App version file is unavailable.");
      }
      return response.json();
    })
    .then((details) => {
      if (
        typeof details.version !== "string" ||
        !/^v\d+\.\d+$/.test(details.version)
      ) {
        throw new TypeError("App version file has an invalid value.");
      }
      setVersionLabel(details.version);
    })
    .catch(() => {
      const isLocal =
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1";
      setVersionLabel(isLocal ? "v0.dev" : "version unavailable");
    });
}

function setVersionLabel(version) {
  elements.appVersion.textContent = version;
  elements.appInfoVersion.textContent = version;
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

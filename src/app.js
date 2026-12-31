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
  getRecentDrinks,
  getSummary,
  normalizeState,
  removeEntry,
  setSpecialtyCocktail,
  updateDrinkPrice,
  updateEntry,
} from "./tracker.js";
import { initializeLeaderboard } from "./leaderboard.js";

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
  nonAlcoholicInput: document.querySelector("#nonalcoholic-input"),
  didNotFinishInput: document.querySelector("#did-not-finish-input"),
  tasteRating: document.querySelector("#taste-rating"),
  presentationRating: document.querySelector("#presentation-rating"),
  createdAtInput: document.querySelector("#created-at-input"),
  optionalDetails: document.querySelector("#optional-details"),
  notesInput: document.querySelector("#notes-input"),
  venueQuickAdd: document.querySelector("#venue-quick-add"),
  newVenueName: document.querySelector("#new-venue-name"),
  newVenueCategory: document.querySelector("#new-venue-category"),
  drinkQuickAdd: document.querySelector("#drink-quick-add"),
  newDrinkName: document.querySelector("#new-drink-name"),
  newDrinkCategory: document.querySelector("#new-drink-category"),
  newDrinkNonAlcoholic: document.querySelector("#new-drink-nonalcoholic"),
  drinkList: document.querySelector("#drink-list"),
  emptyState: document.querySelector("#empty-state"),
  quickAddDialog: document.querySelector("#quick-add-dialog"),
  quickAddForm: document.querySelector("#quick-add-form"),
  quickDrinkList: document.querySelector("#quick-drink-list"),
  quickRecentVenue: document.querySelector("#use-recent-venue"),
  quickVenueSearch: document.querySelector("#quick-venue-search"),
  quickVenueOptions: document.querySelector("#quick-venue-options"),
  quickAddSubmit: document.querySelector("#submit-quick-add"),
  infoDialog: document.querySelector("#app-info-dialog"),
  leaderboardDialog: document.querySelector("#leaderboard-dialog"),
  appVersion: document.querySelector("#app-version"),
  appInfoVersion: document.querySelector("#app-info-version"),
  managerDialog: document.querySelector("#menu-manager-dialog"),
  managerPlacesTab: document.querySelector("#manage-places-tab"),
  managerDrinksTab: document.querySelector("#manage-drinks-tab"),
  managerHuntTab: document.querySelector("#manage-hunt-tab"),
  managerPlacesPanel: document.querySelector("#manager-places-panel"),
  managerDrinksPanel: document.querySelector("#manager-drinks-panel"),
  managerHuntPanel: document.querySelector("#manager-hunt-panel"),
  managerVenueForm: document.querySelector("#manager-venue-form"),
  managerVenueName: document.querySelector("#manager-venue-name"),
  managerVenueCategory: document.querySelector("#manager-venue-category"),
  managerVenueSearch: document.querySelector("#manager-venue-search"),
  managerVenueList: document.querySelector("#manager-venue-list"),
  managerVenueCount: document.querySelector("#manager-venue-count"),
  managerDrinkForm: document.querySelector("#manager-drink-form"),
  managerDrinkName: document.querySelector("#manager-drink-name"),
  managerDrinkCategory: document.querySelector("#manager-drink-category"),
  managerDrinkPrice: document.querySelector("#manager-drink-price"),
  managerDrinkNonAlcoholic: document.querySelector("#manager-drink-nonalcoholic"),
  managerDrinkTabs: document.querySelector("#manager-drink-tabs"),
  managerDrinkSearch: document.querySelector("#manager-drink-search"),
  managerDrinkList: document.querySelector("#manager-drink-list"),
  managerDrinkCount: document.querySelector("#manager-drink-count"),
  managerHuntForm: document.querySelector("#manager-hunt-form"),
  managerHuntName: document.querySelector("#manager-hunt-name"),
  managerHuntVenue: document.querySelector("#manager-hunt-venue"),
  managerHuntSearch: document.querySelector("#manager-hunt-search"),
  managerHuntList: document.querySelector("#manager-hunt-list"),
  managerHuntCount: document.querySelector("#manager-hunt-count"),
  specialtySummary: document.querySelector("#specialty-summary"),
};

let state;
let canSave = true;
let editingEntryId = null;
let selectedVenue = "";
let selectedDrink = "";
let activeDrinkCategory = "All";
let activeManagerTab = "places";
let activeManagerDrinkCategory = "All";
let suppressSuggestionFocus = false;
let managerDrinkPriceTouched = false;
let selectedQuickDrink = "";
let selectedQuickVenue = "";
let lockedScrollY = null;
let activeSwipeEntry = null;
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
document.addEventListener("keydown", handleDialogEscape);
document.querySelector("#open-quick-add").addEventListener("click", openQuickAddDialog);
document.querySelector("#close-quick-add").addEventListener("click", closeQuickAddDialog);
document.querySelector("#cancel-quick-add").addEventListener("click", closeQuickAddDialog);
elements.quickRecentVenue.addEventListener("click", () => {
  const recentVenue = elements.quickRecentVenue.dataset.venue;
  if (recentVenue) {
    setSelectedQuickVenue(recentVenue);
  }
});
elements.quickAddDialog.addEventListener("click", (event) => {
  if (event.target === elements.quickAddDialog) {
    closeQuickAddDialog();
  }
});
elements.quickAddForm.addEventListener("submit", saveQuickAdd);
elements.quickDrinkList.addEventListener("click", selectQuickDrink);
elements.quickVenueSearch.addEventListener("focus", () => {
  if (!suppressSuggestionFocus) {
    renderQuickVenueOptions();
  }
});
elements.quickVenueSearch.addEventListener("input", () => {
  selectedQuickVenue = "";
  elements.quickVenueSearch.setCustomValidity("");
  updateQuickRecentVenueChoice();
  updateQuickAddSubmit();
  renderQuickVenueOptions();
});
elements.quickVenueSearch.addEventListener(
  "keydown",
  handleSuggestionInputKeydown(elements.quickVenueOptions),
);
elements.quickVenueOptions.addEventListener("keydown", handleSuggestionListKeydown);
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
    (activeDrinkCategory === "Cocktail hunt"
      ? !selected.isSpecialtyCocktail
      : selected.category !== activeDrinkCategory)
  ) {
    selectedDrink = "";
    elements.drinkSearch.value = "";
    clearDrinkSelection();
  }
  renderDrinkTabs();
  renderDrinkOptions();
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

document.querySelector("#open-menu-manager").addEventListener("click", openMenuManager);
document.querySelector("#close-menu-manager").addEventListener("click", closeMenuManager);
elements.managerDialog.addEventListener("click", (event) => {
  if (event.target === elements.managerDialog) {
    closeMenuManager();
  }
});
elements.managerPlacesTab.addEventListener("click", () => setManagerTab("places"));
elements.managerDrinksTab.addEventListener("click", () => setManagerTab("drinks"));
elements.managerHuntTab.addEventListener("click", () => setManagerTab("hunt"));
elements.managerVenueForm.addEventListener("submit", saveManagerVenue);
elements.managerVenueSearch.addEventListener("input", renderManagerVenues);
elements.managerDrinkForm.addEventListener("submit", saveManagerDrink);
elements.managerDrinkCategory.addEventListener("change", updateManagerDrinkSuggestion);
elements.managerDrinkPrice.addEventListener("input", () => {
  managerDrinkPriceTouched = true;
});
elements.managerDrinkTabs.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-manager-category]");
  if (!tab) {
    return;
  }
  activeManagerDrinkCategory = tab.dataset.managerCategory;
  renderManagerDrinkTabs();
  renderManagerDrinks();
});
elements.managerDrinkSearch.addEventListener("input", renderManagerDrinks);
elements.managerDrinkList.addEventListener("click", saveManagerDrinkPrice);
elements.managerHuntForm.addEventListener("submit", saveManagerHuntDrink);
elements.managerHuntSearch.addEventListener("input", renderManagerHunt);
elements.managerHuntList.addEventListener("click", removeManagerHuntDrink);

document.querySelector("#open-app-info").addEventListener("click", () => {
  openAppDialog(elements.infoDialog);
});
document.querySelector("#close-app-info").addEventListener("click", closeInfoDialog);
elements.infoDialog.addEventListener("click", (event) => {
  if (event.target === elements.infoDialog) {
    closeInfoDialog();
  }
});
document.querySelector("#close-leaderboard").addEventListener("click", closeLeaderboardDialog);
elements.leaderboardDialog.addEventListener("click", (event) => {
  if (event.target === elements.leaderboardDialog) {
    closeLeaderboardDialog();
  }
});
initializeLeaderboard({
  getSummary: () => getSummary(state),
  openDialog: () => openAppDialog(elements.leaderboardDialog),
});

for (const dialog of [
  elements.dialog,
  elements.quickAddDialog,
  elements.infoDialog,
  elements.managerDialog,
  elements.leaderboardDialog,
]) {
  dialog.addEventListener("close", unlockPageScroll);
}

renderDrinkCategoryOptions();
renderDrinkTabs();
updateManagerDrinkSuggestion();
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
  activeDrinkCategory = "All";
  renderDrinkTabs();

  setSelectedVenue(entry?.venue ?? "");
  setSelectedDrink(entry?.drink ?? "");
  elements.notesInput.value = entry?.notes ?? "";
  elements.nonAlcoholicInput.checked = entry?.isNonAlcoholic ?? false;
  elements.didNotFinishInput.checked = entry?.didNotFinish ?? false;
  elements.tasteRating.value = entry?.tasteRating ?? "";
  elements.presentationRating.value = entry?.presentationRating ?? "";
  elements.optionalDetails.open = Boolean(entry);
  elements.createdAtInput.max = toDateTimeLocal(new Date());
  elements.createdAtInput.value = toDateTimeLocal(
    entry?.createdAt ? new Date(entry.createdAt) : new Date(),
  );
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

  openAppDialog(elements.dialog);
}

function closeDrinkDialog() {
  if (elements.dialog.open) {
    elements.dialog.close();
  }
  editingEntryId = null;
  hideSuggestions(elements.venueSearch, elements.venueOptions);
  hideSuggestions(elements.drinkSearch, elements.drinkOptions);
  unlockPageScroll();
}

function openQuickAddDialog() {
  if (!canSave) {
    return;
  }

  selectedQuickDrink = "";
  selectedQuickVenue = "";
  elements.quickAddForm.reset();
  elements.quickVenueSearch.setCustomValidity("");
  renderQuickAddDrinks();
  renderQuickRecentVenueChoice();
  hideSuggestions(elements.quickVenueSearch, elements.quickVenueOptions);
  updateQuickAddSubmit();
  openAppDialog(elements.quickAddDialog);
}

function closeQuickAddDialog() {
  if (elements.quickAddDialog.open) {
    elements.quickAddDialog.close();
  }
  selectedQuickDrink = "";
  selectedQuickVenue = "";
  elements.quickVenueSearch.setCustomValidity("");
  hideSuggestions(elements.quickVenueSearch, elements.quickVenueOptions);
  unlockPageScroll();
}

function renderQuickAddDrinks() {
  const drinks = getRecentDrinks(state, 10);
  elements.quickDrinkList.replaceChildren();

  if (drinks.length === 0) {
    const empty = document.createElement("li");
    empty.className = "quick-drink-empty";
    empty.textContent = "Your recent drinks will appear here after you log a few.";
    elements.quickDrinkList.append(empty);
    return;
  }

  for (const drink of drinks) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "quick-drink-option";
    button.dataset.quickDrink = drink.name;
    button.setAttribute("aria-pressed", "false");
    button.textContent = drink.name;
    item.append(button);
    elements.quickDrinkList.append(item);
  }
}

function renderQuickRecentVenueChoice() {
  const recentVenue = getNewestEntries(state)[0]?.venue ?? "";
  elements.quickRecentVenue.dataset.venue = recentVenue;
  elements.quickRecentVenue.textContent = recentVenue
    ? `Use recent place: ${recentVenue}`
    : "";
  updateQuickRecentVenueChoice();
}

function updateQuickRecentVenueChoice() {
  const recentVenue = elements.quickRecentVenue.dataset.venue;
  elements.quickRecentVenue.hidden =
    !recentVenue || selectedQuickVenue === recentVenue;
}

function selectQuickDrink(event) {
  const button = event.target.closest("[data-quick-drink]");
  if (!button || !canSave) {
    return;
  }

  selectedQuickDrink = button.dataset.quickDrink;
  for (const option of elements.quickDrinkList.querySelectorAll("[data-quick-drink]")) {
    option.setAttribute(
      "aria-pressed",
      String(option.dataset.quickDrink === selectedQuickDrink),
    );
  }
  updateQuickAddSubmit();
}

function renderQuickVenueOptions() {
  const recentVenue = getNewestEntries(state)[0]?.venue ?? "";
  const query = elements.quickVenueSearch.value;
  const venues = [...state.venues];
  if (!query.trim() && recentVenue) {
    venues.sort((first, second) =>
      first.name === recentVenue ? -1 : second.name === recentVenue ? 1 : 0,
    );
  }
  renderSuggestions({
    input: elements.quickVenueSearch,
    list: elements.quickVenueOptions,
    items: venues,
    selected: setSelectedQuickVenue,
    query,
    emptyMessage: "No matching places. Add one from the full drink form.",
    getDetail: (item) =>
      !query.trim() && item.name === recentVenue
        ? `Most recent · ${item.category}`
        : item.category,
  });
}

function setSelectedQuickVenue(name) {
  selectedQuickVenue = name;
  elements.quickVenueSearch.value = name;
  elements.quickVenueSearch.setCustomValidity("");
  hideSuggestions(elements.quickVenueSearch, elements.quickVenueOptions);
  updateQuickRecentVenueChoice();
  updateQuickAddSubmit();
}

function updateQuickAddSubmit() {
  elements.quickAddSubmit.disabled =
    !canSave || !selectedQuickDrink || !selectedQuickVenue;
}

function closeInfoDialog() {
  if (elements.infoDialog.open) {
    elements.infoDialog.close();
  }
  unlockPageScroll();
}

function closeLeaderboardDialog() {
  if (elements.leaderboardDialog.open) {
    elements.leaderboardDialog.close();
  }
  unlockPageScroll();
}

function openAppDialog(dialog) {
  lockPageScroll();
  dialog.showModal();
}

function handleDialogEscape(event) {
  if (event.key !== "Escape" || event.defaultPrevented) {
    return;
  }
  const openDialog = [
    elements.dialog,
    elements.quickAddDialog,
    elements.infoDialog,
    elements.managerDialog,
    elements.leaderboardDialog,
  ].find((dialog) => dialog.open);
  if (openDialog) {
    event.preventDefault();
    openDialog.close();
    unlockPageScroll();
  }
}

function lockPageScroll() {
  if (lockedScrollY !== null) {
    return;
  }
  lockedScrollY = window.scrollY;
  document.body.style.setProperty(
    "--dialog-scroll-top",
    `-${lockedScrollY}px`,
  );
  document.body.classList.add("dialog-open");
}

function unlockPageScroll() {
  if (
    lockedScrollY === null ||
    elements.dialog.open ||
    elements.quickAddDialog.open ||
    elements.infoDialog.open ||
    elements.managerDialog.open
  ) {
    return;
  }
  const scrollY = lockedScrollY;
  lockedScrollY = null;
  document.body.classList.remove("dialog-open");
  document.body.style.removeProperty("--dialog-scroll-top");
  window.scrollTo(0, scrollY);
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

  const existingEntry = editingEntryId
    ? state.entries.find((entry) => entry.id === editingEntryId)
    : null;
  const changedDrink =
    existingEntry &&
    existingEntry.drink.toLocaleLowerCase() !== selectedDrink.toLocaleLowerCase();
  const selectedDrinkDetails = findDrink(state, selectedDrink);
  if (changedDrink && !selectedDrinkDetails) {
    showNotice("That saved drink is no longer available. Please choose it again.");
    return;
  }
  const details = {
    venue: selectedVenue,
    drink: selectedDrink,
    ...(changedDrink
      ? {
          priceCents: selectedDrinkDetails.priceCents,
          priceIsEstimate: selectedDrinkDetails.priceIsEstimate,
        }
      : {}),
    isNonAlcoholic: elements.nonAlcoholicInput.checked,
    didNotFinish: elements.didNotFinishInput.checked,
    notes: elements.notesInput.value.trim(),
    tasteRating: elements.tasteRating.value || null,
    presentationRating: elements.presentationRating.value || null,
    createdAt: elements.createdAtInput.value
      ? new Date(elements.createdAtInput.value).toISOString()
      : new Date().toISOString(),
  };

  const isNewEntry = !editingEntryId;
  const nextState = editingEntryId
    ? updateEntry(state, editingEntryId, details)
    : addEntry(state, details);
  const addedEntry = isNewEntry
    ? nextState.entries[nextState.entries.length - 1]
    : null;

  if (commit(nextState)) {
    const message = editingEntryId
      ? "Your drink log is all tidied up."
      : `${details.drink} added to your log. Cheers!`;
    closeDrinkDialog();
    showNotice(
      message,
      "success",
      addedEntry
        ? { label: "Undo", onClick: () => undoAddedEntry(addedEntry.id) }
        : null,
    );
  }
}

function saveQuickAdd(event) {
  event.preventDefault();
  if (!selectedQuickDrink) {
    showNotice("Choose a recent drink first.");
    return;
  }
  setSelectionValidity(
    elements.quickVenueSearch,
    selectedQuickVenue,
    state.venues,
    "Choose a place from the suggestions.",
  );
  if (!canSave || !elements.quickAddForm.reportValidity()) {
    return;
  }

  if (!findDrink(state, selectedQuickDrink)) {
    showNotice("That saved drink is no longer available. Close Quick add and try again.");
    return;
  }

  const nextState = addEntry(state, {
    venue: selectedQuickVenue,
    drink: selectedQuickDrink,
  });
  const addedEntry = nextState.entries[nextState.entries.length - 1];
  if (commit(nextState)) {
    const drinkName = selectedQuickDrink;
    closeQuickAddDialog();
    showNotice(
      `${drinkName} added to your log. Cheers!`,
      "success",
      { label: "Undo", onClick: () => undoAddedEntry(addedEntry.id) },
    );
  }
}

function deleteEntry() {
  const entry = state.entries.find((item) => item.id === editingEntryId);
  if (entry) {
    deleteEntryById(entry.id);
  }
}

function deleteEntryById(id) {
  const entry = state.entries.find((item) => item.id === id);
  if (!entry || !canSave) {
    return;
  }
  if (!globalThis.confirm(`Remove ${entry.drink} from your drink log?`)) {
    return;
  }

  if (commit(removeEntry(state, id))) {
    if (editingEntryId === id) {
      closeDrinkDialog();
    }
    showNotice("Drink removed from your log.", "success");
  }
}

function undoAddedEntry(id) {
  const entry = state.entries.find((item) => item.id === id);
  if (!entry || !canSave) {
    return;
  }

  if (commit(removeEntry(state, id))) {
    showNotice(`${entry.drink} removed from your log.`, "success");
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
  if (!canSave || !input.reportValidity()) {
    return;
  }

  const category = elements.newDrinkCategory.value;
  const nextState = addDrink(state, {
    name: input.value,
    category,
    priceCents: CATEGORY_ESTIMATES_CENTS[category] ?? 1200,
    priceIsEstimate: true,
    isNonAlcoholic: elements.newDrinkNonAlcoholic.checked,
  });
  const drink =
    nextState.drinks.find(
      (item) => item.name.toLocaleLowerCase() === input.value.toLocaleLowerCase(),
    ) ?? null;

  if (drink && commit(nextState)) {
    setSelectedDrink(drink.name);
    elements.nonAlcoholicInput.checked = drink.isNonAlcoholic;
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
  elements.nonAlcoholicInput.checked = drink?.isNonAlcoholic ?? false;
}

function clearDrinkSelection() {
  elements.nonAlcoholicInput.checked = false;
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
  document.querySelector("#open-quick-add").disabled = !canSave;
  document.querySelector("#open-menu-manager").disabled = !canSave;
  for (const control of elements.managerDialog.querySelectorAll(
    ".manager-add-form input, .manager-add-form select, .manager-add-form button, #manager-venue-search, #manager-drink-search, #manager-drink-list input, #manager-drink-list button, #manager-hunt-search, #manager-hunt-list button",
  )) {
    control.disabled = !canSave;
  }
  renderManagerLists();
}

function openMenuManager() {
  setManagerTab(activeManagerTab);
  openAppDialog(elements.managerDialog);
}

function closeMenuManager() {
  if (elements.managerDialog.open) {
    elements.managerDialog.close();
  }
  unlockPageScroll();
}

function setManagerTab(tab) {
  activeManagerTab = tab;
  const showPlaces = tab === "places";
  const showDrinks = tab === "drinks";
  const showHunt = tab === "hunt";
  elements.managerPlacesTab.setAttribute("aria-pressed", String(showPlaces));
  elements.managerDrinksTab.setAttribute("aria-pressed", String(showDrinks));
  elements.managerHuntTab.setAttribute("aria-pressed", String(showHunt));
  elements.managerPlacesPanel.hidden = !showPlaces;
  elements.managerDrinksPanel.hidden = !showDrinks;
  elements.managerHuntPanel.hidden = !showHunt;
  renderManagerLists();
}

function renderManagerLists() {
  renderManagerVenues();
  renderManagerDrinkTabs();
  renderManagerDrinks();
  renderManagerHunt();
}

function renderManagerVenues() {
  const query = elements.managerVenueSearch.value.trim().toLocaleLowerCase();
  const venues = state.venues.filter((venue) =>
    `${venue.name} ${venue.category}`.toLocaleLowerCase().includes(query),
  );
  elements.managerVenueCount.textContent =
    `(${state.venues.length} ${state.venues.length === 1 ? "place" : "places"})`;
  elements.managerVenueList.replaceChildren();

  if (venues.length === 0) {
    const empty = document.createElement("li");
    empty.className = "manager-empty";
    empty.textContent = query
      ? "No places match that filter."
      : "No places saved yet.";
    elements.managerVenueList.append(empty);
    return;
  }

  for (const venue of venues) {
    const row = document.createElement("li");
    row.className = "manager-row";
    const name = document.createElement("span");
    name.className = "manager-item-name";
    name.textContent = venue.name;
    const category = document.createElement("span");
    category.className = "manager-item-detail";
    category.textContent = venue.category;
    row.append(name, category);
    elements.managerVenueList.append(row);
  }
}

function renderManagerDrinkTabs() {
  const categories = ["All", ...DRINK_CATEGORIES, "Other drinks"];
  elements.managerDrinkTabs.replaceChildren(
    ...categories.map((category) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = "category-tab";
      tab.dataset.managerCategory = category;
      tab.setAttribute(
        "aria-pressed",
        String(category === activeManagerDrinkCategory),
      );
      tab.textContent = category;
      return tab;
    }),
  );
}

function renderManagerDrinks() {
  const query = elements.managerDrinkSearch.value.trim().toLocaleLowerCase();
  const drinks = state.drinks.filter((drink) => {
    const matchesCategory =
      activeManagerDrinkCategory === "All" ||
      drink.category === activeManagerDrinkCategory;
    const matchesQuery =
      `${drink.name} ${drink.category}`.toLocaleLowerCase().includes(query);
    return matchesCategory && matchesQuery;
  });
  elements.managerDrinkCount.textContent =
    `${drinks.length} ${drinks.length === 1 ? "drink" : "drinks"} shown`;
  elements.managerDrinkList.replaceChildren();

  if (drinks.length === 0) {
    const empty = document.createElement("li");
    empty.className = "manager-empty";
    empty.textContent = query || activeManagerDrinkCategory !== "All"
      ? "No drinks match those filters."
      : "No drinks saved yet.";
    elements.managerDrinkList.append(empty);
    return;
  }

  for (const drink of drinks) {
    const row = document.createElement("li");
    row.className = "manager-row manager-drink-row";
    const details = document.createElement("div");
    details.className = "manager-drink-details";
    const name = document.createElement("span");
    name.className = "manager-item-name";
    name.textContent = drink.name;
    const category = document.createElement("span");
    category.className = "manager-item-detail";
    const priceStatus = drink.priceCents === null
      ? "no value"
      : drink.priceIsEstimate
        ? "estimate"
        : "your value";
    category.textContent = `${drink.category} · ${priceStatus}`;
    details.append(name, category);

    const priceEditor = document.createElement("div");
    priceEditor.className = "manager-price-edit";
    const priceWrap = document.createElement("div");
    priceWrap.className = "price-input-wrap";
    const currency = document.createElement("span");
    currency.setAttribute("aria-hidden", "true");
    currency.textContent = "$";
    const price = document.createElement("input");
    price.type = "number";
    price.min = "0";
    price.max = "9999.99";
    price.step = "0.01";
    price.inputMode = "decimal";
    price.value = drink.priceCents === null
      ? ""
      : (drink.priceCents / 100).toFixed(2);
    price.required = true;
    price.setAttribute("aria-label", `Default menu value for ${drink.name}`);
    priceWrap.append(currency, price);
    const save = document.createElement("button");
    save.type = "button";
    save.className = "small-button";
    save.dataset.saveDrinkPrice = drink.name;
    save.textContent = "Save";
    save.disabled = !canSave;
    priceEditor.append(priceWrap, save);
    row.append(details, priceEditor);
    elements.managerDrinkList.append(row);
  }
}

function renderManagerHunt() {
  const query = elements.managerHuntSearch.value.trim().toLocaleLowerCase();
  const huntDrinks = state.drinks.filter((drink) => drink.isSpecialtyCocktail);
  const matches = huntDrinks.filter((drink) =>
    `${drink.name} ${drink.specialtyVenue}`.toLocaleLowerCase().includes(query),
  );
  elements.managerHuntCount.textContent =
    `(${huntDrinks.length} ${huntDrinks.length === 1 ? "item" : "items"})`;
  elements.managerHuntList.replaceChildren();

  if (matches.length === 0) {
    const empty = document.createElement("li");
    empty.className = "manager-empty";
    empty.textContent = query
      ? "No hunt items match that filter."
      : "Your cocktail hunt is empty. Add a drink above to start one.";
    elements.managerHuntList.append(empty);
    return;
  }

  for (const drink of matches) {
    const row = document.createElement("li");
    row.className = "manager-row manager-hunt-row";
    const details = document.createElement("div");
    details.className = "manager-drink-details";
    const name = document.createElement("span");
    name.className = "manager-item-name";
    name.textContent = drink.name;
    const venue = document.createElement("span");
    venue.className = "manager-item-detail";
    venue.textContent = drink.specialtyVenue || "No menu source noted";
    details.append(name, venue);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "small-button manager-hunt-remove";
    remove.dataset.removeHuntDrink = drink.name;
    remove.textContent = "Remove";
    remove.disabled = !canSave;
    row.append(details, remove);
    elements.managerHuntList.append(row);
  }
}

function renderDrinkCategoryOptions() {
  const categories = [...DRINK_CATEGORIES, "Other drinks"];
  elements.newDrinkCategory.replaceChildren(
    ...categories.map((category) => new Option(category, category)),
  );
}

function renderDrinkTabs() {
  const categories = [
    "All",
    ...DRINK_CATEGORIES.slice(0, 1),
    "Cocktail hunt",
    ...DRINK_CATEGORIES.slice(1),
    "Other drinks",
  ];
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
  const recentVenue = getNewestEntries(state)[0]?.venue ?? "";
  const query = elements.venueSearch.value;
  const venues = [...state.venues];
  if (!query.trim() && recentVenue) {
    venues.sort((first, second) =>
      first.name === recentVenue ? -1 : second.name === recentVenue ? 1 : 0,
    );
  }
  renderSuggestions({
    input: elements.venueSearch,
    list: elements.venueOptions,
    items: venues,
    selected: setSelectedVenue,
    query,
    emptyMessage: "No matching places. Add a custom place below.",
    getDetail: (item) =>
      !query.trim() && item.name === recentVenue
        ? `Most recent · ${item.category}`
        : item.category,
  });
}

function renderDrinkOptions() {
  renderSuggestions({
    input: elements.drinkSearch,
    list: elements.drinkOptions,
    items: state.drinks.filter(
      (item) =>
        activeDrinkCategory === "All" ||
        (activeDrinkCategory === "Cocktail hunt"
          ? item.isSpecialtyCocktail
          : item.category === activeDrinkCategory),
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
      const specialty = item.isSpecialtyCocktail
        ? `Cocktail hunt · ${item.specialtyVenue}`
        : item.category;
      return `${specialty}${price}${estimate}`;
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
    } else if (event.key === "Escape" && !list.hidden) {
      event.preventDefault();
      hideSuggestions(event.currentTarget, list);
    }
  };
}

function handleSuggestionListKeydown(event) {
  const options = [...event.currentTarget.querySelectorAll("button[role='option']")];
  const activeIndex = options.indexOf(document.activeElement);
  const input = event.currentTarget
    .closest(".autocomplete")
    ?.querySelector("input");
  if (!input) {
    return;
  }
  if (event.key === "ArrowDown" && activeIndex < options.length - 1) {
    event.preventDefault();
    options[activeIndex + 1]?.focus();
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    if (activeIndex <= 0) {
      input.focus();
    } else {
      options[activeIndex - 1]?.focus();
    }
  } else if (event.key === "Escape") {
    event.preventDefault();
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
  document.querySelector("#specialty-progress").textContent =
    `${summary.specialtyCocktailsTried} / ${summary.specialtyCocktailCount}`;
  elements.specialtySummary.textContent =
    `${summary.specialtyCocktailsTried} / ${summary.specialtyCocktailCount}`;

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
  activeSwipeEntry = null;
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

  const actions = document.createElement("div");
  actions.className = "entry-swipe-actions";
  actions.setAttribute("aria-hidden", "true");
  const deleteButton = document.createElement("button");
  deleteButton.className = "entry-swipe-delete";
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";
  deleteButton.setAttribute("aria-label", `Delete ${entry.drink}`);
  deleteButton.tabIndex = -1;
  deleteButton.addEventListener("click", () => deleteEntryById(entry.id));
  actions.append(deleteButton);

  const content = document.createElement("div");
  content.className = "entry-swipe-content";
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
  if (findDrink(state, entry.drink)?.isSpecialtyCocktail) {
    const badge = document.createElement("span");
    badge.className = "specialty-tag";
    badge.textContent = "HUNT";
    title.append(badge);
  }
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
  const ratings = [];
  if (entry.tasteRating) {
    ratings.push(`Taste: ${capitalize(entry.tasteRating)}`);
  }
  if (entry.presentationRating) {
    ratings.push(`Presentation: ${capitalize(entry.presentationRating)}`);
  }
  if (ratings.length) {
    const rating = document.createElement("span");
    rating.className = "drink-entry-rating";
    rating.textContent = ratings.join(" · ");
    copy.append(rating);
  }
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
  content.append(button);
  item.append(actions, content);

  let swipeStart = null;
  let swipeMoved = false;
  item.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch") {
      swipeStart = { x: event.clientX, y: event.clientY };
    }
  });
  item.addEventListener("pointerup", (event) => {
    if (!swipeStart) {
      return;
    }
    const deltaX = event.clientX - swipeStart.x;
    const deltaY = event.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(deltaX) < 55 || Math.abs(deltaX) <= Math.abs(deltaY)) {
      return;
    }
    swipeMoved = true;
    const reveal = deltaX < 0;
    if (reveal && activeSwipeEntry && activeSwipeEntry !== item) {
      closeSwipeEntry(activeSwipeEntry);
    }
    item.classList.toggle("is-delete-revealed", reveal);
    actions.setAttribute("aria-hidden", String(!reveal));
    deleteButton.tabIndex = reveal ? 0 : -1;
    activeSwipeEntry = reveal ? item : null;
    setTimeout(() => {
      swipeMoved = false;
    }, 0);
  });
  item.addEventListener("pointercancel", () => {
    swipeStart = null;
  });
  item.addEventListener(
    "click",
    (event) => {
      if (swipeMoved) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );
  return item;
}

function closeSwipeEntry(item) {
  item.classList.remove("is-delete-revealed");
  const actions = item.querySelector(".entry-swipe-actions");
  const deleteButton = item.querySelector(".entry-swipe-delete");
  actions.setAttribute("aria-hidden", "true");
  deleteButton.tabIndex = -1;
  if (activeSwipeEntry === item) {
    activeSwipeEntry = null;
  }
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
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
  elements.newDrinkNonAlcoholic.checked = isNonAlcoholicCategory(category);
}

function updateManagerDrinkSuggestion() {
  const category = elements.managerDrinkCategory.value;
  if (!managerDrinkPriceTouched) {
    const cents = CATEGORY_ESTIMATES_CENTS[category] ?? 1200;
    elements.managerDrinkPrice.value = (cents / 100).toFixed(2);
  }
  elements.managerDrinkNonAlcoholic.checked = isNonAlcoholicCategory(category);
}

function saveManagerVenue(event) {
  event.preventDefault();
  const name = elements.managerVenueName.value.trim();
  if (!canSave || !elements.managerVenueForm.reportValidity()) {
    return;
  }
  if (
    state.venues.some(
      (venue) =>
        venue.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
    )
  ) {
    showNotice(`${name} is already in your places.`, "error");
    return;
  }

  if (commit(addVenue(state, name, elements.managerVenueCategory.value))) {
    elements.managerVenueForm.reset();
    showNotice(`${name} added to your places.`, "success");
  }
}

function saveManagerDrink(event) {
  event.preventDefault();
  const name = elements.managerDrinkName.value.trim();
  if (!canSave || !elements.managerDrinkForm.reportValidity()) {
    return;
  }
  if (
    state.drinks.some(
      (drink) =>
        drink.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
    )
  ) {
    showNotice(`${name} is already in your drinks.`, "error");
    return;
  }

  const priceCents = readPrice(elements.managerDrinkPrice.value);
  const nextState = addDrink(state, {
    name,
    category: elements.managerDrinkCategory.value,
    priceCents,
    priceIsEstimate: !managerDrinkPriceTouched,
    isNonAlcoholic: elements.managerDrinkNonAlcoholic.checked,
  });
  if (commit(nextState)) {
    elements.managerDrinkForm.reset();
    managerDrinkPriceTouched = false;
    updateManagerDrinkSuggestion();
    showNotice(`${name} added to your drinks.`, "success");
  }
}

function saveManagerHuntDrink(event) {
  event.preventDefault();
  const name = elements.managerHuntName.value.trim();
  const venue = elements.managerHuntVenue.value.trim();
  if (!canSave || !elements.managerHuntForm.reportValidity()) {
    return;
  }

  const existing = findDrink(state, name);
  if (existing?.isSpecialtyCocktail && !venue) {
    showNotice(`${existing.name} is already in your cocktail hunt.`, "error");
    return;
  }

  const nextState = existing
    ? setSpecialtyCocktail(state, existing.name, true, venue)
    : addDrink(state, {
        name,
        category: "Cocktails",
        priceCents: CATEGORY_ESTIMATES_CENTS.Cocktails,
        priceIsEstimate: true,
        isNonAlcoholic: false,
        isSpecialtyCocktail: true,
        specialtyVenue: venue || "Added by you",
      });

  if (commit(nextState)) {
    elements.managerHuntForm.reset();
    showNotice(
      existing?.isSpecialtyCocktail
        ? `Updated the menu source for ${existing.name}.`
        : `${name} was added to your cocktail hunt. You can edit its value under Drinks & prices.`,
      "success",
    );
  }
}

function removeManagerHuntDrink(event) {
  const button = event.target.closest("[data-remove-hunt-drink]");
  if (!button || !canSave) {
    return;
  }

  const name = button.dataset.removeHuntDrink;
  if (commit(setSpecialtyCocktail(state, name, false))) {
    showNotice(
      `${name} was removed from the hunt. Its drink-menu entry and log history are unchanged.`,
      "success",
    );
  }
}

function saveManagerDrinkPrice(event) {
  const button = event.target.closest("[data-save-drink-price]");
  if (!button || !canSave) {
    return;
  }
  const price = button.closest(".manager-drink-row").querySelector("input");
  if (!price.reportValidity()) {
    return;
  }
  const name = button.dataset.saveDrinkPrice;
  const priceCents = readPrice(price.value);
  if (commit(updateDrinkPrice(state, name, priceCents))) {
    showNotice(`${name}'s default menu value was updated.`, "success");
  }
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

function showNotice(message, kind = "error", action = null) {
  clearTimeout(noticeTimeout);
  const messageElement = document.createElement("span");
  messageElement.className = "notice-message";
  messageElement.textContent = message;
  elements.notice.replaceChildren(messageElement);
  if (action) {
    const actionButton = document.createElement("button");
    actionButton.type = "button";
    actionButton.className = "notice-action";
    actionButton.textContent = action.label;
    actionButton.addEventListener("click", action.onClick, { once: true });
    elements.notice.append(actionButton);
  }
  elements.notice.dataset.kind = kind;
  elements.notice.hidden = false;
  if (kind === "success") {
    noticeTimeout = setTimeout(() => {
      elements.notice.hidden = true;
    }, action ? 6500 : 3500);
  }
}

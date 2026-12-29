import {
  addCatalogItem,
  addEntry,
  createEmptyState,
  getNewestEntries,
  getSummary,
  removeEntry,
  validateState,
} from "./tracker.js";

const STORAGE_KEY = "sip-deck-tracker-v1";
const elements = {
  notice: document.querySelector("#notice"),
  form: document.querySelector("#log-form"),
  venueSelect: document.querySelector("#venue-select"),
  drinkSelect: document.querySelector("#drink-select"),
  priceInput: document.querySelector("#price-input"),
  venueForm: document.querySelector("#venue-form"),
  venueName: document.querySelector("#venue-name"),
  drinkForm: document.querySelector("#drink-form"),
  drinkName: document.querySelector("#drink-name"),
  drinkList: document.querySelector("#drink-list"),
  emptyState: document.querySelector("#empty-state"),
};

let state;
let canSave = true;
let noticeTimeout;

try {
  const saved = localStorage.getItem(STORAGE_KEY);
  state = saved ? JSON.parse(saved) : createEmptyState();
  validateState(state);
} catch {
  state = createEmptyState();
  canSave = false;
  showNotice(
    "Saved tracker data couldn't be read or accessed. Logging is paused to protect it; try reopening this page in Safari.",
  );
}

document.querySelector("#toggle-venue-form").addEventListener("click", () => {
  toggleQuickAdd(elements.venueForm, elements.venueName);
});
document.querySelector("#toggle-drink-form").addEventListener("click", () => {
  toggleQuickAdd(elements.drinkForm, elements.drinkName);
});
document.querySelector("#save-venue").addEventListener("click", () => {
  saveCatalogItem("venues", elements.venueName, elements.venueForm, elements.venueSelect);
});
document.querySelector("#save-drink").addEventListener("click", () => {
  saveCatalogItem("drinks", elements.drinkName, elements.drinkForm, elements.drinkSelect);
});
document.querySelector("#cancel-venue").addEventListener("click", () => {
  closeQuickAdd(elements.venueForm, elements.venueName);
});
document.querySelector("#cancel-drink").addEventListener("click", () => {
  closeQuickAdd(elements.drinkForm, elements.drinkName);
});
elements.venueName.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    saveCatalogItem("venues", elements.venueName, elements.venueForm, elements.venueSelect);
  }
});
elements.drinkName.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    saveCatalogItem("drinks", elements.drinkName, elements.drinkForm, elements.drinkSelect);
  }
});
elements.form.addEventListener("submit", logDrink);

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

function saveCatalogItem(collection, input, panel, select) {
  if (!canSave) {
    return;
  }
  input.value = input.value.trim();
  input.setCustomValidity(input.value ? "" : "Enter a name first.");
  if (!input.reportValidity()) {
    return;
  }

  const alreadySaved = state[collection].some(
    (item) => item.toLocaleLowerCase() === input.value.toLocaleLowerCase(),
  );
  const nextState = addCatalogItem(state, collection, input.value);
  if (commit(nextState)) {
    select.value =
      nextState[collection].find(
        (item) => item.toLocaleLowerCase() === input.value.toLocaleLowerCase(),
      ) ?? "";
    closeQuickAdd(panel, input);
    showNotice(
      alreadySaved
        ? "That name is already in your list. It's ready to choose."
        : "Added to your list. Pick it whenever you're ready!",
      "success",
    );
  }
}

function logDrink(event) {
  event.preventDefault();
  if (!canSave) {
    return;
  }

  if (!elements.form.reportValidity()) {
    return;
  }

  const priceValue = elements.priceInput.value;
  const priceCents = priceValue === "" ? null : Math.round(Number(priceValue) * 100);
  const entry = {
    venue: elements.venueSelect.value,
    drink: elements.drinkSelect.value,
    priceCents,
  };

  if (commit(addEntry(state, entry))) {
    const drinkName = entry.drink;
    elements.drinkSelect.value = "";
    elements.priceInput.value = "";
    showNotice(`${drinkName} added to your log. Cheers!`, "success");
  }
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

function render() {
  renderOptions(elements.venueSelect, "Choose a bar or restaurant", state.venues);
  renderOptions(elements.drinkSelect, "Choose a drink", state.drinks);
  renderSummary();
  renderHistory();
}

function renderOptions(select, placeholder, options) {
  const selected = select.value;
  select.replaceChildren(new Option(placeholder, ""));
  for (const value of options) {
    select.add(new Option(value, value));
  }
  select.value = options.includes(selected) ? selected : "";
  select.disabled = !canSave;
}

function renderSummary() {
  const summary = getSummary(state);
  document.querySelector("#drinks-total").textContent = String(summary.drinkCount);
  document.querySelector("#different-drinks").textContent = String(summary.differentDrinks);
  document.querySelector("#different-venues").textContent = String(summary.differentVenues);
  document.querySelector("#spend-total").textContent = formatPrice(summary.spendCents);
  document.querySelector("#entry-count").textContent = String(summary.drinkCount);
}

function renderHistory() {
  const entries = getNewestEntries(state);
  elements.emptyState.hidden = entries.length > 0;
  elements.drinkList.replaceChildren();

  for (const entry of entries) {
    const item = document.createElement("li");
    item.className = "drink-entry";

    const icon = document.createElement("span");
    icon.className = "drink-entry-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "🍹";

    const copy = document.createElement("div");
    copy.className = "drink-entry-copy";
    const name = document.createElement("p");
    name.className = "drink-entry-name";
    name.textContent = entry.drink;
    const meta = document.createElement("p");
    meta.className = "drink-entry-meta";
    meta.textContent = `${entry.venue} · ${formatDate(entry.createdAt)}`;
    copy.append(name, meta);

    if (entry.priceCents !== null) {
      const price = document.createElement("span");
      price.className = "drink-entry-price";
      price.textContent = formatPrice(entry.priceCents);
      item.append(icon, copy, price);
    } else {
      item.append(icon, copy);
    }

    const removeButton = document.createElement("button");
    removeButton.className = "remove-entry";
    removeButton.type = "button";
    removeButton.textContent = "×";
    removeButton.setAttribute("aria-label", `Remove ${entry.drink} from your log`);
    removeButton.addEventListener("click", () => {
      commit(removeEntry(state, entry.id));
    });
    item.append(removeButton);
    elements.drinkList.append(item);
  }

  elements.form.querySelectorAll("button").forEach((button) => {
    button.disabled = !canSave;
  });
}

function formatPrice(cents) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

function formatDate(value) {
  const date = new Date(value);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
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

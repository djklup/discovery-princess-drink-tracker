import {
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "./supabase-config.js";

const PENDING_ENROLLMENT_KEY = "sip-deck-leaderboard-pending";
const DEVICE_ID_KEY = "sip-deck-leaderboard-device-id";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DISPLAY_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _-]{1,23}$/;

let supabaseClient;

export function createLeaderboardRecord(
  userId,
  deviceId,
  displayName,
  summary,
) {
  const name = displayName.trim();
  const counts = [
    summary.drinkCount,
    summary.differentDrinks,
    summary.differentVenues,
  ];
  if (
    typeof userId !== "string" ||
    !UUID_PATTERN.test(userId) ||
    typeof deviceId !== "string" ||
    !UUID_PATTERN.test(deviceId) ||
    !DISPLAY_NAME_PATTERN.test(name) ||
    !counts.every(
      (count) =>
        Number.isSafeInteger(count) &&
        count >= 0 &&
        count <= 1_000_000,
    ) ||
    summary.differentDrinks > summary.drinkCount ||
    summary.differentVenues > summary.drinkCount
  ) {
    throw new TypeError("Leaderboard profile details are invalid.");
  }

  return {
    user_id: userId,
    device_id: deviceId,
    display_name: name,
    total_drinks: summary.drinkCount,
    unique_drinks: summary.differentDrinks,
    unique_places: summary.differentVenues,
  };
}

export function initializeLeaderboard({ getSummary, openDialog }) {
  const elements = {
    openButton: document.querySelector("#open-leaderboard"),
    refreshButton: document.querySelector("#refresh-leaderboard"),
    status: document.querySelector("#leaderboard-status"),
    list: document.querySelector("#leaderboard-list"),
    empty: document.querySelector("#leaderboard-empty"),
    form: document.querySelector("#leaderboard-form"),
    formTitle: document.querySelector("#leaderboard-form-title"),
    formNote: document.querySelector("#leaderboard-form-note"),
    emailField: document.querySelector("#leaderboard-email-field"),
    emailInput: document.querySelector("#leaderboard-email"),
    nameInput: document.querySelector("#leaderboard-display-name"),
    consentField: document.querySelector("#leaderboard-consent-field"),
    consentInput: document.querySelector("#leaderboard-consent"),
    deviceSwitchField: document.querySelector(
      "#leaderboard-device-switch-field",
    ),
    deviceSwitchInput: document.querySelector("#leaderboard-device-switch"),
    submitButton: document.querySelector("#leaderboard-submit"),
    stopButton: document.querySelector("#leaderboard-stop-sharing"),
  };

  let session = null;
  let ownProfile = null;
  let sourceMismatch = false;
  let busy = false;

  elements.openButton.addEventListener("click", () => {
    renderAccount();
    openDialog();
    void refreshLeaderboard();
  });
  elements.refreshButton.addEventListener("click", () => {
    void refreshLeaderboard();
  });
  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    void submitProfile();
  });
  elements.stopButton.addEventListener("click", () => {
    void stopSharing();
  });

  async function getClient() {
    if (!supabaseClient) {
      const { createClient } = await import(
        "https://esm.sh/@supabase/supabase-js@2"
      );
      supabaseClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          persistSession: true,
        },
      });
    }
    return supabaseClient;
  }

  async function refreshLeaderboard() {
    setBusy(true);
    setStatus("Connecting to the leaderboard…");

    let syncMessage = "";
    let syncKind = "info";
    let pending = null;
    try {
      pending = readPendingEnrollment();
      const client = await getClient();
      const {
        data: { session: activeSession },
        error: sessionError,
      } = await client.auth.getSession();
      if (sessionError) {
        throw sessionError;
      }
      session = activeSession;
      ownProfile = null;
      sourceMismatch = false;

      if (session) {
        const { data: profile, error: profileError } = await client
          .from("leaderboard_profiles")
          .select("display_name,device_id")
          .eq("user_id", session.user.id)
          .maybeSingle();
        if (profileError) {
          throw profileError;
        }
        ownProfile = profile;

        if (ownProfile) {
          clearPendingEnrollment();
          pending = null;
          sourceMismatch = ownProfile.device_id !== getDeviceId();
          if (sourceMismatch) {
            syncMessage =
              "This account last shared totals from another device. Your local totals were not uploaded.";
          } else {
            try {
              await saveProfile(ownProfile.display_name);
              syncMessage = "Your leaderboard stats are up to date.";
              syncKind = "success";
            } catch (error) {
              syncMessage = formatError(error);
              syncKind = "error";
            }
          }
        } else if (pending) {
          if (
            pending.email.toLocaleLowerCase() ===
            (session.user.email ?? "").toLocaleLowerCase()
          ) {
            try {
              await saveProfile(pending.displayName);
              clearPendingEnrollment();
              ownProfile = {
                display_name: pending.displayName,
                device_id: getDeviceId(),
              };
              syncMessage = "You joined the leaderboard and your stats were published.";
              syncKind = "success";
            } catch (error) {
              syncMessage = formatError(error);
              syncKind = "error";
              clearPendingEnrollment();
            }
          } else {
            clearPendingEnrollment();
            syncMessage =
              "The sign-in email did not match the pending request. Confirm your choice again before publishing.";
          }
        }
      }

      renderAccount(pending);
      const { data: rows, error: boardError } = await client
        .from("leaderboard_public")
        .select("display_name,total_drinks,unique_drinks,unique_places")
        .order("total_drinks", { ascending: false })
        .order("unique_drinks", { ascending: false })
        .order("unique_places", { ascending: false })
        .limit(100);
      if (boardError) {
        throw boardError;
      }
      renderRows(rows);
      setStatus(
        syncMessage || "Top 100 · all-time totals",
        syncKind,
      );
    } catch (error) {
      setStatus(formatError(error), "error");
      renderAccount(pending);
    } finally {
      setBusy(false);
    }
  }

  async function submitProfile() {
    if (busy) {
      return;
    }
    if (sourceMismatch && !elements.deviceSwitchInput.checked) {
      elements.deviceSwitchInput.setCustomValidity(
        "Confirm before replacing totals from another device.",
      );
      elements.form.reportValidity();
      elements.deviceSwitchInput.setCustomValidity("");
      return;
    }
    if (!elements.form.reportValidity()) {
      return;
    }

    setBusy(true);
    try {
      if (!session) {
        const email = elements.emailInput.value.trim();
        const displayName = elements.nameInput.value.trim();
        savePendingEnrollment({ email, displayName });

        const client = await getClient();
        const { error } = await client.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: new URL("./", location.href).href },
        });
        if (error) {
          clearPendingEnrollment();
          throw error;
        }
        setStatus(
          "Check your email for the sign-in link. Open it on this device, then open the leaderboard to publish your stats.",
          "success",
        );
        return;
      }

      if (!ownProfile && !elements.consentInput.checked) {
        elements.consentInput.setCustomValidity(
          "Confirm that you want to publish your display name and totals.",
        );
        elements.form.reportValidity();
        elements.consentInput.setCustomValidity("");
        return;
      }
      await saveProfile(elements.nameInput.value);
      ownProfile = {
        display_name: elements.nameInput.value.trim(),
        device_id: getDeviceId(),
      };
      sourceMismatch = false;
      clearPendingEnrollment();
      await refreshLeaderboard();
    } catch (error) {
      setStatus(formatError(error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(displayName) {
    const client = await getClient();
    const record = createLeaderboardRecord(
      session.user.id,
      getDeviceId(),
      displayName,
      getSummary(),
    );
    const { error } = await client
      .from("leaderboard_profiles")
      .upsert(record, { onConflict: "user_id" });
    if (error) {
      throw error;
    }
  }

  async function stopSharing() {
    if (
      busy ||
      !session ||
      !window.confirm(
        "Remove your name and stats from the public leaderboard?",
      )
    ) {
      return;
    }

    setBusy(true);
    try {
      const client = await getClient();
      const { error } = await client
        .from("leaderboard_profiles")
        .delete()
        .eq("user_id", session.user.id);
      if (error) {
        throw error;
      }
      ownProfile = null;
      clearPendingEnrollment();
      renderAccount();
      await refreshLeaderboard();
      setStatus("Your public leaderboard profile was removed.", "success");
    } catch (error) {
      setStatus(formatError(error), "error");
    } finally {
      setBusy(false);
    }
  }

  function renderAccount(pending = null) {
    elements.emailField.hidden = Boolean(session);
    elements.emailInput.required = !session;
    elements.consentField.hidden = Boolean(ownProfile);
    elements.consentInput.required = !ownProfile;
    elements.consentInput.checked = Boolean(pending && !ownProfile);
    elements.deviceSwitchField.hidden = !sourceMismatch;
    elements.deviceSwitchInput.required = sourceMismatch;
    elements.deviceSwitchInput.checked = false;
    elements.stopButton.hidden = !ownProfile;

    if (ownProfile) {
      if (sourceMismatch) {
        elements.formTitle.textContent = "This account uses another device";
        elements.formNote.textContent =
          "Your totals were not changed. Logs do not merge between devices; confirm below only if you want this device’s totals to replace them.";
        elements.submitButton.textContent = "Switch to this device";
      } else {
        elements.formTitle.textContent = "Your stats are public";
        elements.formNote.textContent =
          "Opening this page refreshes your totals from this device. Change your display name below or stop sharing.";
        elements.submitButton.textContent = "Update display name";
      }
      elements.nameInput.value = ownProfile.display_name;
    } else if (session) {
      elements.formTitle.textContent = "Publish your stats";
      elements.formNote.textContent =
        "Choose a public display name and confirm below. Your email stays private.";
      elements.submitButton.textContent = "Publish my stats";
      if (pending) {
        elements.nameInput.value = pending.displayName;
      } else if (!elements.nameInput.value) {
        elements.nameInput.value = "";
      }
    } else {
      elements.formTitle.textContent = "Join the leaderboard";
      elements.formNote.textContent =
        "Browse without an account. Publishing uses an email sign-in link; no password is needed.";
      elements.submitButton.textContent = "Email me a sign-in link";
      if (pending) {
        elements.nameInput.value = pending.displayName;
        elements.emailInput.value = pending.email;
      }
    }
  }

  function renderRows(rows) {
    elements.list.replaceChildren();
    elements.empty.hidden = rows.length > 0;
    for (const [index, row] of rows.entries()) {
      const item = document.createElement("li");
      item.className = "leaderboard-row";

      const rank = document.createElement("span");
      rank.className = "leaderboard-rank";
      rank.textContent = String(index + 1);

      const details = document.createElement("span");
      details.className = "leaderboard-details";
      const name = document.createElement("strong");
      name.className = "leaderboard-name";
      name.textContent = row.display_name;
      const breakdown = document.createElement("span");
      breakdown.className = "leaderboard-breakdown";
      breakdown.textContent =
        `${row.unique_drinks} unique drinks · ${row.unique_places} places`;
      details.append(name, breakdown);

      const total = document.createElement("strong");
      total.className = "leaderboard-total";
      total.textContent =
        `${new Intl.NumberFormat().format(row.total_drinks)} drinks`;

      item.append(rank, details, total);
      elements.list.append(item);
    }
  }

  function setStatus(message, kind = "info") {
    elements.status.textContent = message;
    elements.status.dataset.kind = kind;
  }

  function setBusy(value) {
    busy = value;
    elements.refreshButton.disabled = value;
    elements.submitButton.disabled = value;
    elements.stopButton.disabled = value;
  }
}

function getDeviceId() {
  const saved = localStorage.getItem(DEVICE_ID_KEY);
  if (saved) {
    return saved;
  }

  const id = createDeviceId();
  localStorage.setItem(DEVICE_ID_KEY, id);
  return id;
}

function createDeviceId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

function savePendingEnrollment(enrollment) {
  localStorage.setItem(PENDING_ENROLLMENT_KEY, JSON.stringify(enrollment));
}

function readPendingEnrollment() {
  try {
    const stored = localStorage.getItem(PENDING_ENROLLMENT_KEY);
    if (!stored) {
      return null;
    }
    const enrollment = JSON.parse(stored);
    if (
      enrollment &&
      typeof enrollment.email === "string" &&
      typeof enrollment.displayName === "string" &&
      DISPLAY_NAME_PATTERN.test(enrollment.displayName)
    ) {
      return enrollment;
    }
  } catch {
    return null;
  }
  localStorage.removeItem(PENDING_ENROLLMENT_KEY);
  return null;
}

function clearPendingEnrollment() {
  localStorage.removeItem(PENDING_ENROLLMENT_KEY);
}

function formatError(error) {
  if (error?.code === "23505") {
    return "That display name is already in use. Try another.";
  }
  if (
    error?.code === "42P01" ||
    error?.code === "PGRST205" ||
    error?.code === "PGRST204"
  ) {
    return "The leaderboard database is not set up yet. Run supabase/leaderboard.sql in the Supabase SQL Editor.";
  }
  if (error instanceof TypeError && /fetch|network/i.test(error.message)) {
    return "Could not reach Supabase. Check your internet connection and try again.";
  }
  return `Leaderboard error: ${error?.message || "Please try again."}`;
}

import {
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "./supabase-config.js";

const PENDING_ENROLLMENT_KEY = "sip-deck-leaderboard-pending";
const DEVICE_ID_KEY = "sip-deck-leaderboard-device-id";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DISPLAY_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _-]{1,23}$/;
const LEADERBOARD_NUMBER_FORMAT = new Intl.NumberFormat();
const TOP_RANK_CLASSES = [
  "leaderboard-row--gold",
  "leaderboard-row--silver",
  "leaderboard-row--bronze",
];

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
    accountDetails: document.querySelector("#leaderboard-account-details"),
    form: document.querySelector("#leaderboard-form"),
    formTitle: document.querySelector("#leaderboard-form-title"),
    formSummary: document.querySelector("#leaderboard-form-summary"),
    formNote: document.querySelector("#leaderboard-form-note"),
    emailField: document.querySelector("#leaderboard-email-field"),
    emailInput: document.querySelector("#leaderboard-email"),
    nameField: document.querySelector("#leaderboard-name-field"),
    nameInput: document.querySelector("#leaderboard-display-name"),
    codeField: document.querySelector("#leaderboard-code-field"),
    codeInput: document.querySelector("#leaderboard-code"),
    resendCodeButton: document.querySelector("#leaderboard-resend-code"),
    changeEmailButton: document.querySelector("#leaderboard-change-email"),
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
  let lastAwaitingCode = false;
  let busy = false;

  elements.openButton.addEventListener("click", () => {
    elements.accountDetails.open = false;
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
  elements.codeInput.addEventListener("input", () => {
    elements.codeInput.value = elements.codeInput.value
      .replace(/\D/g, "")
      .slice(0, 8);
  });
  elements.resendCodeButton.addEventListener("click", () => {
    void resendCode();
  });
  elements.changeEmailButton.addEventListener("click", () => {
    clearPendingEnrollment();
    lastAwaitingCode = false;
    elements.codeInput.value = "";
    renderAccount();
    setStatus("Enter the email address you want to use.", "info");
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
    setStatus("Loading the leaderboard…");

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
              "Your account has stats from another device. Switch only if you want this device’s totals to replace them.";
          } else {
            try {
              await saveProfile(ownProfile.display_name);
              syncMessage = "Your totals are up to date.";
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
              elements.accountDetails.open = false;
              syncMessage = "Cheers, you’re on the board!";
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
        .order("unique_drinks", { ascending: false })
        .order("total_drinks", { ascending: false })
        .order("unique_places", { ascending: false })
        .limit(100);
      if (boardError) {
        throw boardError;
      }
      renderRows(rows);
      setStatus(syncMessage, syncKind);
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
        const client = await getClient();
        const pending = readPendingEnrollment();
        if (pending?.awaitingCode) {
          const { data, error } = await client.auth.verifyOtp({
            email: pending.email,
            token: elements.codeInput.value.trim(),
            type: "email",
          });
          if (error) {
            throw error;
          }
          session = data.session;
          await refreshLeaderboard();
          return;
        }

        const enrollment = {
          email: elements.emailInput.value.trim(),
          displayName: elements.nameInput.value.trim(),
          awaitingCode: true,
        };
        savePendingEnrollment(enrollment);
        const { error } = await client.auth.signInWithOtp({
          email: enrollment.email,
        });
        if (error) {
          clearPendingEnrollment();
          throw error;
        }
        renderAccount(enrollment);
        setStatus(
          `A sign-in code was sent to ${enrollment.email}. Return to Sip Deck and enter the code here.`,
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
      elements.accountDetails.open = false;
      await refreshLeaderboard();
    } catch (error) {
      setStatus(formatError(error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (busy) {
      return;
    }

    const pending = readPendingEnrollment();
    if (!pending?.awaitingCode) {
      return;
    }

    setBusy(true);
    try {
      const client = await getClient();
      const { error } = await client.auth.signInWithOtp({
        email: pending.email,
      });
      if (error) {
        throw error;
      }
      setStatus(`Another sign-in code was sent to ${pending.email}.`, "success");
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
      elements.accountDetails.open = false;
      renderAccount();
      await refreshLeaderboard();
      setStatus("Your profile has been removed from the board.", "success");
    } catch (error) {
      setStatus(formatError(error), "error");
    } finally {
      setBusy(false);
    }
  }

  function renderAccount(pending = null) {
    const awaitingCode = Boolean(!session && pending?.awaitingCode);
    if (awaitingCode && !lastAwaitingCode) {
      elements.codeInput.value = "";
    }
    lastAwaitingCode = awaitingCode;

    elements.emailField.hidden = Boolean(session) || awaitingCode;
    elements.emailInput.required = !session && !awaitingCode;
    elements.nameField.hidden = awaitingCode;
    elements.nameInput.required = !awaitingCode;
    elements.codeField.hidden = !awaitingCode;
    elements.codeInput.required = awaitingCode;
    elements.resendCodeButton.hidden = !awaitingCode;
    elements.changeEmailButton.hidden = !awaitingCode;
    elements.consentField.hidden = Boolean(ownProfile) || awaitingCode;
    elements.consentInput.required = !ownProfile && !awaitingCode;
    elements.consentInput.checked = Boolean(
      pending && !ownProfile && !awaitingCode,
    );
    elements.deviceSwitchField.hidden = !sourceMismatch;
    elements.deviceSwitchInput.required = sourceMismatch;
    elements.deviceSwitchInput.checked = false;
    elements.stopButton.hidden = !ownProfile;

    if (ownProfile) {
      if (sourceMismatch) {
        elements.formTitle.textContent = "Your stats are on another device";
        elements.formSummary.textContent = "Review your sharing options";
        elements.formNote.textContent =
          "Your existing totals are safe. Switch only if you want this device’s stats to replace them.";
        elements.submitButton.textContent = "Switch to this device";
      } else {
        elements.formTitle.textContent = "You’re on the board";
        elements.formSummary.textContent = "Manage your name or stop sharing";
        elements.formNote.textContent =
          "Your totals refresh from this device. Change your name or stop sharing anytime.";
        elements.submitButton.textContent = "Update my stats";
      }
      elements.nameInput.value = ownProfile.display_name;
    } else if (session) {
      elements.formTitle.textContent = "Share your totals";
      elements.formSummary.textContent = "Choose a name to join the board";
      elements.formNote.textContent =
        "Choose a name and share your cruise totals. Your email stays private.";
      elements.submitButton.textContent = "Share my stats";
      if (pending) {
        elements.nameInput.value = pending.displayName;
      } else if (!elements.nameInput.value) {
        elements.nameInput.value = "";
      }
    } else if (awaitingCode) {
      elements.formTitle.textContent = "Enter your email code";
      elements.formSummary.textContent = "Check your inbox to finish signing in";
      elements.formNote.textContent =
        `A sign-in code was sent to ${pending.email}. Enter it below to finish signing in and publish your totals.`;
      elements.submitButton.textContent = "Verify code";
    } else {
      elements.formTitle.textContent = "Share your stats";
      elements.formSummary.textContent =
        "Optional · your drink log stays private";
      elements.formNote.textContent =
        "Pick a public name and share your cruise stats with the crew.";
      elements.submitButton.textContent = "Send sign-in code";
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
      if (TOP_RANK_CLASSES[index]) {
        item.classList.add(TOP_RANK_CLASSES[index]);
      }

      const rank = document.createElement("span");
      rank.className = "leaderboard-rank";
      rank.textContent = String(index + 1);

      const person = document.createElement("div");
      person.className = "leaderboard-person";
      const avatar = document.createElement("span");
      avatar.className = "leaderboard-avatar";
      avatar.setAttribute("aria-hidden", "true");
      avatar.textContent = row.display_name.charAt(0).toUpperCase();
      const name = document.createElement("strong");
      name.className = "leaderboard-name";
      name.textContent = row.display_name;
      person.append(rank, avatar, name);

      const stats = document.createElement("div");
      stats.className = "leaderboard-stats";
      for (const stat of [
        {
          value: row.unique_drinks,
          label: row.unique_drinks === 1 ? "Unique drink" : "Unique drinks",
          primary: true,
        },
        {
          value: row.total_drinks,
          label: row.total_drinks === 1 ? "Total drink" : "Total drinks",
        },
        {
          value: row.unique_places,
          label: row.unique_places === 1 ? "Unique venue" : "Unique venues",
        },
      ]) {
        const metric = document.createElement("div");
        metric.className = stat.primary
          ? "leaderboard-stat leaderboard-stat--primary"
          : "leaderboard-stat";
        const value = document.createElement("strong");
        value.textContent = LEADERBOARD_NUMBER_FORMAT.format(stat.value);
        const label = document.createElement("span");
        label.textContent = stat.label;
        metric.append(value, label);
        stats.append(metric);
      }

      item.append(person, stats);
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
    elements.codeInput.disabled = value;
    elements.resendCodeButton.disabled = value;
    elements.changeEmailButton.disabled = value;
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
    error?.code === "otp_expired" ||
    /(?:invalid|expired).*(?:otp|token)|(?:otp|token).*(?:invalid|expired)/i.test(
      error?.message ?? "",
    )
  ) {
    return "That code is incorrect or expired. Request a new code and try again.";
  }
  if (/rate limit|too many requests/i.test(error?.message ?? "")) {
    return "Please wait a minute before requesting another sign-in code.";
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

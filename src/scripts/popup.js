import { getLocalizedPluralText, getLocalizedText, localizePage } from "./i18n.js";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./settings.js";
import { applyHttpSettings, getUrlsFromText } from "./urls.js";

const input = document.getElementById("input");
const message = document.getElementById("message");
const failuresBtn = document.getElementById("failuresBtn");
const failuresCount = document.getElementById("failuresCount");
const failuresDialog = document.getElementById("failuresDialog");
const failuresList = document.getElementById("failuresList");
const openBtn = document.getElementById("openBtn");
const confirmDialog = document.getElementById("confirmDialog");
const confirmTitle = document.getElementById("confirmTitle");
const confirmBtn = document.getElementById("confirmBtn");
const cancelBtn = document.getElementById("cancelBtn");
const settingsBtn = document.getElementById("settingsBtn");
const confirmAboveSelect = document.getElementById("confirmAbove");
const settingControls = document.querySelectorAll("[data-setting]");

const CONFIRM_ABOVE_CHOICES = [10, 30, 50];

let opening = false;
let settings = DEFAULT_SETTINGS;
const settingsReady = initSettings();

openBtn.addEventListener("click", requestOpen);
cancelBtn.addEventListener("click", () => confirmDialog.close());
confirmBtn.addEventListener("click", () => {
    confirmDialog.close();
    openTabs();
});
input.addEventListener("input", () => {
    clearStatus();
    updateOpenButton();
});
failuresBtn.addEventListener("click", () => failuresDialog.showModal());
input.addEventListener("keydown", (event) => {
    if (
        event.key !== "Enter" ||
        event.isComposing ||
        event.shiftKey ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey
    ) {
        return;
    }
    event.preventDefault();
    requestOpen();
});

localizePage();
addConfirmAboveOptions();
updateOpenButton();
input.focus();

function addConfirmAboveOptions() {
    confirmAboveSelect.append(
        ...CONFIRM_ABOVE_CHOICES.map((count) => new Option(count, count)),
        new Option(getLocalizedText("confirmNoLimit"), 0),
    );
}

async function initSettings() {
    settings = await loadSettings();
    for (const element of settingControls) {
        const value = settings[element.dataset.setting];
        if (element.type === "checkbox") {
            element.checked = value;
        } else {
            element.value = value;
        }
        element.addEventListener("change", () => changeSetting(element));
    }
    // Before this, a change to a setting would be lost.
    settingsBtn.disabled = false;
    updateOpenButton();
}

function changeSetting(element) {
    const value = element.type === "checkbox" ? element.checked : Number(element.value);
    const change = { [element.dataset.setting]: value };
    Object.assign(settings, change);
    saveSettings(change);
    updateOpenButton();
}

function getUrlsToOpen() {
    return applyHttpSettings(getUrlsFromText(input.value), settings);
}

function updateOpenButton() {
    if (opening) {
        return;
    }

    const { urls, blockedCount } = getUrlsToOpen();
    openBtn.disabled = urls.length === 0;
    openBtn.textContent =
        urls.length === 0
            ? getLocalizedText("noUrls")
            : getLocalizedPluralText("openTabs", urls.length);
    if (blockedCount > 0) {
        const blocked = document.createElement("span");
        blocked.className = "blocked";
        blocked.textContent = `(${getLocalizedPluralText("blocked", blockedCount)})`;
        openBtn.append(" ", blocked);
    }
}

// Read-only rather than disabled, so the textarea keeps focus and its text stays selectable.
function setBusy(count) {
    const busy = count > 0;
    input.readOnly = busy;
    openBtn.classList.toggle("busy", busy);
    if (busy) {
        openBtn.disabled = true;
        openBtn.textContent = getLocalizedPluralText("openingTabs", count);
    } else {
        updateOpenButton();
        // Disabling the focused button moved focus to the body.
        if (document.activeElement === document.body) {
            input.focus();
        }
    }
}

async function requestOpen() {
    // Without the saved settings, a link the user blocks could open.
    // Text that changed while they load is not what the user asked to open.
    const text = input.value;
    await settingsReady;
    if (opening || input.value !== text) {
        return;
    }

    const count = getUrlsToOpen().urls.length;
    if (settings.confirmAbove > 0 && count > settings.confirmAbove) {
        confirmTitle.textContent = getLocalizedText("confirmTitle", count);
        confirmBtn.textContent = getLocalizedText("confirmButton", count);
        confirmDialog.showModal();
    } else {
        openTabs();
    }
}

async function openTabs() {
    if (opening) {
        return;
    }

    const { urls } = getUrlsToOpen();
    if (urls.length === 0) {
        return;
    }

    opening = true;
    clearStatus();
    setBusy(urls.length);
    let closing = false;
    try {
        const failures = await createTabs(urls);
        if (failures.length === 0) {
            closing = true;
            close();
        } else {
            showFailures(failures, urls.length);
        }
    } finally {
        opening = false;
        // When closing, the busy state stays so the popup does not flash back before it closes.
        if (!closing) {
            setBusy(0);
        }
    }
}

async function createTabs(urls) {
    const failures = [];
    for (const url of urls) {
        try {
            await chrome.tabs.create({ url, active: false });
        } catch (error) {
            failures.push({ url, error: errorText(error) });
        }
    }
    return failures;
}

function errorText(error) {
    return error instanceof Error ? error.message : String(error);
}

function showFailures(failures, total) {
    clearStatus();
    // The visible button carries the count; this text is for screen readers.
    message.textContent = getLocalizedPluralText("failuresStatus", failures.length, total);
    // Only the number is visible: next to the title there is no room for the text in every language.
    const label = getLocalizedText("failuresLabel", failures.length);
    failuresCount.textContent = failures.length;
    failuresBtn.setAttribute("aria-label", label);
    failuresBtn.title = label;
    failuresBtn.hidden = false;

    failuresList.replaceChildren(
        ...failures.map(({ url, error }) => {
            const item = document.createElement("li");
            const urlText = document.createElement("span");
            urlText.className = "url";
            urlText.textContent = url;
            const errorMessage = document.createElement("span");
            errorMessage.className = "error";
            errorMessage.textContent = error;
            item.append(urlText, errorMessage);
            return item;
        }),
    );
}

function clearStatus() {
    message.textContent = "";
    failuresBtn.hidden = true;
}

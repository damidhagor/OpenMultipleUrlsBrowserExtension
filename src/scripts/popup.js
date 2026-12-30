import { addTitleBars } from "./dialogs.js";
import { getLocalizedPluralText, getLocalizedText, localizePage } from "./i18n.js";
import {
    DEFAULT_SETTINGS,
    loadHideGroupNotice,
    loadSettings,
    saveHideGroupNotice,
    saveSettings,
} from "./settings.js";
import { openInPrivateWindow, openInTabs } from "./tabs.js";
import { applyHttpSettings, getUrlsFromText } from "./urls.js";

const input = document.getElementById("input");
const message = document.getElementById("message");
const failuresBtn = document.getElementById("failuresBtn");
const failuresCount = document.getElementById("failuresCount");
const failuresDialog = document.getElementById("failuresDialog");
const failuresList = document.getElementById("failuresList");
const openBtn = document.getElementById("openBtn");
const privateBtn = document.getElementById("privateBtn");
const confirmDialog = document.getElementById("confirmDialog");
const confirmTitle = document.getElementById("confirmTitle");
const confirmBtn = document.getElementById("confirmBtn");
const cancelBtn = document.getElementById("cancelBtn");
const groupDialog = document.getElementById("groupDialog");
const hideGroupNotice = document.getElementById("hideGroupNotice");
const extensionSettingsBtn = document.getElementById("extensionSettingsBtn");
const openWithoutGroupBtn = document.getElementById("openWithoutGroupBtn");
const settingsBtn = document.getElementById("settingsBtn");
const settingsDialog = document.getElementById("settingsDialog");
const confirmAboveSelect = document.getElementById("confirmAbove");
const settingControls = document.querySelectorAll("[data-setting]");

const CONFIRM_ABOVE_CHOICES = [10, 30, 50];

let opening = false;
let openConfirmed = openInTabs;
let settings = DEFAULT_SETTINGS;
let groupNoticeNeeded = false;
const settingsReady = initSettings();

openBtn.addEventListener("click", () => requestOpen(openInTabs));
privateBtn.addEventListener("click", () => requestOpen(openInPrivateWindow));
cancelBtn.addEventListener("click", () => confirmDialog.close());
confirmBtn.addEventListener("click", () => {
    confirmDialog.close();
    openTabs(openConfirmed);
});
openWithoutGroupBtn.addEventListener("click", () => {
    groupDialog.close();
    if (hideGroupNotice.checked) {
        groupNoticeNeeded = false;
        saveHideGroupNotice();
    }
    openOrConfirm(openInPrivateWindow);
});
extensionSettingsBtn.addEventListener("click", async () => {
    await chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
    close();
});
input.addEventListener("input", () => {
    clearStatus();
    updateOpenButton();
});
failuresBtn.addEventListener("click", () => failuresDialog.showModal());
settingsBtn.addEventListener("click", () => settingsDialog.showModal());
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
    requestOpen(openInTabs);
});

addTitleBars();
localizePage();
initPrivateButton();
addConfirmAboveOptions();
updateOpenButton();
input.focus();

async function initPrivateButton() {
    // Edge says "InPrivate"; "Incognito" is the term of Chrome.
    const isEdge = navigator.userAgentData.brands.some(({ brand }) => brand === "Microsoft Edge");
    const label = getLocalizedText(isEdge ? "openPrivate" : "openIncognito");
    privateBtn.setAttribute("aria-label", label);
    privateBtn.title = label;

    // In a private window, the open button already keeps the links private.
    if ((await chrome.windows.getCurrent()).incognito) {
        privateBtn.remove();
    }
}

function addConfirmAboveOptions() {
    confirmAboveSelect.append(
        ...CONFIRM_ABOVE_CHOICES.map((count) => new Option(count, count)),
        new Option(getLocalizedText("confirmNoLimit"), 0),
    );
}

async function initSettings() {
    [settings, groupNoticeNeeded] = await Promise.all([loadSettings(), isGroupNoticeNeeded()]);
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

// Without the user's permission for private windows, their tabs cannot be grouped.
async function isGroupNoticeNeeded() {
    return !(await chrome.extension.isAllowedIncognitoAccess()) && !(await loadHideGroupNotice());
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
    privateBtn.disabled = openBtn.disabled;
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
        privateBtn.disabled = true;
        openBtn.textContent = getLocalizedPluralText("openingTabs", count);
    } else {
        updateOpenButton();
        // Disabling the focused button moved focus to the body.
        if (document.activeElement === document.body) {
            input.focus();
        }
    }
}

// `open` is one of the functions of tabs.js.
async function requestOpen(open) {
    // Without the saved settings, a link the user blocks could open.
    // Text that changed while they load is not what the user asked to open.
    const text = input.value;
    await settingsReady;
    if (opening || input.value !== text || getUrlsToOpen().urls.length === 0) {
        return;
    }

    if (open === openInPrivateWindow && settings.groupTabs && groupNoticeNeeded) {
        hideGroupNotice.checked = false;
        groupDialog.showModal();
    } else {
        openOrConfirm(open);
    }
}

function openOrConfirm(open) {
    const count = getUrlsToOpen().urls.length;
    if (settings.confirmAbove > 0 && count > settings.confirmAbove) {
        openConfirmed = open;
        confirmTitle.textContent = getLocalizedPluralText("confirmTitle", count);
        confirmBtn.textContent = getLocalizedPluralText("confirmButton", count);
        confirmDialog.showModal();
    } else {
        openTabs(open);
    }
}

async function openTabs(open) {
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
        const failures = await open(urls, settings);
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

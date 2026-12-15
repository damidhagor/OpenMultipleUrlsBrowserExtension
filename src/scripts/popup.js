import { getLocalizedPluralText, getLocalizedText, localizePage } from "./i18n.js";
import { getUrlsFromText } from "./urls.js";

const input = document.getElementById("input");
const message = document.getElementById("message");
const failuresBtn = document.getElementById("failuresBtn");
const failuresLabel = document.getElementById("failuresLabel");
const failuresDialog = document.getElementById("failuresDialog");
const failuresList = document.getElementById("failuresList");
const openBtn = document.getElementById("openBtn");
const confirmDialog = document.getElementById("confirmDialog");
const confirmTitle = document.getElementById("confirmTitle");
const confirmBtn = document.getElementById("confirmBtn");
const cancelBtn = document.getElementById("cancelBtn");

const CONFIRM_ABOVE = 30;

let opening = false;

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
updateOpenButton();
input.focus();

function updateOpenButton() {
    const count = getUrlsFromText(input.value).length;
    openBtn.disabled = count === 0;
    openBtn.textContent =
        count === 0 ? getLocalizedText("noUrls") : getLocalizedPluralText("openTabs", count);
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

function requestOpen() {
    if (opening) {
        return;
    }

    const count = getUrlsFromText(input.value).length;
    if (count > CONFIRM_ABOVE) {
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

    const urls = getUrlsFromText(input.value);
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
    failuresLabel.textContent = getLocalizedText("failuresLabel", failures.length);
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

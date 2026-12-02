import { getUrlsFromText } from "./urls.js";

const input = document.getElementById("input");
const message = document.getElementById("message");
const failuresBtn = document.getElementById("failuresBtn");
const failuresLabel = document.getElementById("failuresLabel");
const failuresDialog = document.getElementById("failuresDialog");
const failuresList = document.getElementById("failuresList");
const openBtn = document.getElementById("openBtn");

let opening = false;

openBtn.addEventListener("click", openTabs);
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
    openTabs();
});

updateOpenButton();
input.focus();

function updateOpenButton() {
    const count = getUrlsFromText(input.value).length;
    openBtn.disabled = count === 0;
    openBtn.textContent =
        count === 0
            ? "No URLs found"
            : `Open ${count} ${count === 1 ? "Tab" : "Tabs"}`;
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
    const failures = [];
    for (const url of urls) {
        try {
            await chrome.tabs.create({ url, active: false });
        } catch (error) {
            failures.push({ url, error: errorText(error) });
        }
    }
    opening = false;

    if (failures.length === 0) {
        close();
    } else {
        showFailures(failures, urls.length);
    }
}

function errorText(error) {
    return error instanceof Error ? error.message : String(error);
}

function showFailures(failures, total) {
    clearStatus();
    // The visible button carries the count; this text is for screen readers.
    message.textContent = `${failures.length} of ${total} tabs failed to open.`;
    failuresLabel.textContent = `${failures.length} failed`;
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

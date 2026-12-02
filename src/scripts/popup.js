import { getUrlsFromText } from "./urls.js";

const input = document.getElementById("input");
const message = document.getElementById("message");
const openBtn = document.getElementById("openBtn");

openBtn.addEventListener("click", openTabs);
input.addEventListener("input", clearMessage);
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

input.focus();

function openTabs() {
    const urls = getUrlsFromText(input.value);
    if (urls.length === 0) {
        showMessage("No URLs found.", "info");
        return;
    }

    for (const url of urls) {
        createTab(url);
    }
    close();
}

function showMessage(text, kind) {
    message.textContent = text;
    message.dataset.kind = kind;
}

function clearMessage() {
    message.textContent = "";
    delete message.dataset.kind;
}

function createTab(url, active = false) {
    try {
        chrome.tabs.create({
            url: url,
            active: active,
        });
    } catch (e) {
        alert(e);
    }
}

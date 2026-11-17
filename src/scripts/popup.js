import { getUrlsFromText } from "./urls.js";

const input = document.getElementById("input");
const openBtn = document.getElementById("openBtn");

openBtn.addEventListener("click", openTabs);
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

    for (const url of urls) {
        createTab(url);
    }
    close();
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

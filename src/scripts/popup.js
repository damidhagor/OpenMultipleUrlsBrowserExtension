import { getUrlsFromText } from "./urls.js";

const input = document.getElementById("input");
const openBtn = document.getElementById("openBtn");

openBtn.addEventListener("click", openTabs);
document.addEventListener("keydown", (event) => {
    if (!event.shiftKey && event.key === "Enter") {
        openTabs();
    }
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

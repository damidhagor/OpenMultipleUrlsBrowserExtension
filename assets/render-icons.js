// Renders the extension icons and the store logo from icon.svg with Playwright's Chromium.
// The SVG is drawn on a 16-unit grid, so artwork sizes that are multiples of 16 stay sharp.
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const svg = readFileSync(new URL("icon.svg", import.meta.url));
const source = `data:image/svg+xml;base64,${svg.toString("base64")}`;

const outputs = [
    { path: "../src/images/icon16.png", artwork: 16, padding: 0 },
    { path: "../src/images/icon32.png", artwork: 32, padding: 0 },
    { path: "../src/images/icon48.png", artwork: 48, padding: 0 },
    { path: "../src/images/icon128.png", artwork: 128, padding: 0 },
    // Edge Add-ons logo: 300 x 300 is not a multiple of 16, so 288 px artwork with a 6 px border.
    { path: "store-logo.png", artwork: 288, padding: 6 },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const { path, artwork, padding } of outputs) {
    await page.setContent(
        `<div style="display:inline-block;padding:${padding}px;line-height:0">` +
            `<img src="${source}" width="${artwork}" height="${artwork}"></div>`,
    );
    const image = await page.locator("div").screenshot({ omitBackground: true });
    writeFileSync(new URL(path, import.meta.url), image);
    console.log(`${path}: ${artwork + 2 * padding} px`);
}
await browser.close();

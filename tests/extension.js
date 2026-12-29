import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { test as base, chromium } from "@playwright/test";

const extensionPath = fileURLToPath(new URL("../src", import.meta.url));

// Chromium derives the ID of an unpacked extension from its path:
// the first 32 hex digits of the SHA-256, mapped from 0-f to a-p.
const extensionId = [...createHash("sha256").update(extensionPath).digest("hex").slice(0, 32)]
    .map((digit) => String.fromCharCode(97 + Number.parseInt(digit, 16)))
    .join("");

export const popupUrl = `chrome-extension://${extensionId}/popup.html`;

// The size set in popup.css, which the browser gives the popup.
export const popupSize = { width: 440, height: 360 };

export const test = base.extend({
    // Every host resolves to this server, so opened tabs load an empty page offline.
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads fixture dependencies from it.
    server: async ({}, use) => {
        const server = createServer((_request, response) => response.end());
        await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
        await use({ port: server.address().port });
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
    },

    // The browser's display language, which picks the extension's locale (LANGUAGE on Linux).
    language: ["en", { option: true }],

    context: async ({ server, language }, use) => {
        const context = await chromium.launchPersistentContext("", {
            channel: "chromium",
            env: { ...process.env, LANGUAGE: language },
            args: [
                `--disable-extensions-except=${extensionPath}`,
                `--load-extension=${extensionPath}`,
                `--host-resolver-rules=MAP * 127.0.0.1:${server.port}`,
                "--disable-features=HttpsUpgrades",
            ],
        });
        await use(context);
        await context.close();
    },

    openedUrls: async ({ context, page }, use) => {
        const existing = new Set([...context.pages(), page]);
        await use(() =>
            context
                .pages()
                .filter((p) => !existing.has(p))
                .map((p) => p.url()),
        );
    },

    // Playwright cannot tell which tab is active, so this asks the extension's tabs API.
    // Without the tabs permission it cannot see the URLs of web tabs,
    // so new tabs are found by comparing tab IDs.
    newTabs: async ({ context }, use) => {
        const queryTabs = async () => {
            const helper = await context.newPage();
            await helper.goto(popupUrl);
            const tabs = await helper.evaluate(() => chrome.tabs.query({}));
            await helper.close();
            return tabs.filter((tab) => tab.url === undefined);
        };
        const existing = new Set((await queryTabs()).map((tab) => tab.id));
        await use(async () => (await queryTabs()).filter((tab) => !existing.has(tab.id)));
    },
});

export const expect = test.expect;

/**
 * Turns on "Allow in Incognito" for the extension, which only the user can do.
 * This reloads the extension, so it must happen before the popup opens.
 * @param {import("@playwright/test").BrowserContext} context
 */
export async function allowInPrivateWindows(context) {
    const page = await context.newPage();
    await page.goto("chrome://extensions");
    await page.evaluate(async (extensionId) => {
        // Without developer mode, Chromium disables the unpacked extension when it reloads.
        await chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true });
        await chrome.developerPrivate.updateExtensionConfiguration({
            extensionId,
            incognitoAccess: true,
        });
    }, extensionId);
    await expect(async () => {
        await page.goto(popupUrl);
        expect(await page.evaluate(() => chrome.extension.isAllowedIncognitoAccess())).toBe(true);
    }).toPass();
    await page.close();
}

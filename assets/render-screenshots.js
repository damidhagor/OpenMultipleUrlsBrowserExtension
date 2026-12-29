// Renders the Edge Add-ons screenshots (1280 x 800) of the real popup in each language.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { popupUrl } from "../tests/extension.js";

const extensionPath = new URL("../src", import.meta.url).pathname;

const sampleText = {
    en:
        "Hi team, here are the links for tomorrow's meeting: " +
        "the report (https://example.com/report), the slides at https://example.org/slides " +
        "and the latest numbers: https://example.net/numbers.",
    de:
        "Hallo zusammen, hier die Links für das Meeting morgen: " +
        "der Bericht (https://example.com/report), die Folien unter https://example.org/slides " +
        "und die aktuellen Zahlen: https://example.net/numbers.",
    es:
        "Hola a todos, estos son los enlaces para la reunión de mañana: " +
        "el informe (https://example.com/report), las diapositivas en https://example.org/slides " +
        "y las últimas cifras: https://example.net/numbers.",
    fr:
        "Bonjour à tous, voici les liens pour la réunion de demain : " +
        "le rapport (https://example.com/report), les diapositives sur https://example.org/slides " +
        "et les derniers chiffres : https://example.net/numbers.",
    pt_BR:
        "Olá, pessoal, aqui estão os links para a reunião de amanhã: " +
        "o relatório (https://example.com/report), os slides em https://example.org/slides " +
        "e os números mais recentes: https://example.net/numbers.",
};

// One screenshot per theme, so the store shows both.
const scenes = [
    { name: "empty", colorScheme: "light", text: "" },
    { name: "urls", colorScheme: "dark", text: (language) => sampleText[language] },
];

for (const language of Object.keys(sampleText)) {
    const context = await chromium.launchPersistentContext("", {
        channel: "chromium",
        env: { ...process.env, LANGUAGE: language },
        args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
        viewport: { width: 400, height: 300 },
        deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    mkdirSync(new URL(`${language}/screenshots`, import.meta.url), { recursive: true });

    for (const scene of scenes) {
        await page.emulateMedia({ colorScheme: scene.colorScheme });
        await page.goto(popupUrl);
        // Edge on Windows renders system-ui as Segoe UI; on Linux it would be another font.
        await page.addStyleTag({ content: 'body { font-family: "Segoe UI" }' });
        const hasSegoe = await page.evaluate(() => {
            const width = (font) => {
                const context = document.createElement("canvas").getContext("2d");
                context.font = `16px ${font}`;
                return context.measureText("Open multiple URLs").width;
            };
            return width('"Segoe UI", monospace') !== width("monospace");
        });
        if (!hasSegoe) {
            throw new Error(
                "Segoe UI is missing: mount it from C:\\Windows\\Fonts (see AGENTS.md).",
            );
        }
        const text = typeof scene.text === "function" ? scene.text(language) : scene.text;
        await page.locator("#input").fill(text);
        await page.locator("#input").evaluate((input) => input.setSelectionRange(0, 0));
        const popup = (await page.screenshot()).toString("base64");

        // The popup at double resolution, centered on a neutral background.
        const frame = await context.newPage();
        await frame.setViewportSize({ width: 1280, height: 800 });
        await frame.setContent(
            `<body style="margin:0;width:1280px;height:800px;display:grid;place-items:center;` +
                `background:#e9ecef">` +
                `<img src="data:image/png;base64,${popup}" width="800" height="600" ` +
                `style="border-radius:8px;box-shadow:0 8px 32px rgb(0 0 0 / 25%)"></body>`,
        );
        const path = `${language}/screenshots/${scene.name}.png`;
        writeFileSync(new URL(path, import.meta.url), await frame.screenshot({ scale: "css" }));
        await frame.close();
        console.log(path);
    }
    await context.close();
}

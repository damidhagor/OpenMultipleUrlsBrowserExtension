// Renders the Edge Add-ons screenshots (1280 x 800) of the real popup in each language.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { popupSize, popupUrl } from "../tests/extension.js";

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
    pl:
        "Cześć wszystkim, oto linki na jutrzejsze spotkanie: " +
        "raport (https://example.com/report), slajdy: https://example.org/slides " +
        "i najnowsze dane: https://example.net/numbers.",
    ru:
        "Всем привет, вот ссылки для завтрашней встречи: " +
        "отчёт (https://example.com/report), слайды на https://example.org/slides " +
        "и свежие цифры: https://example.net/numbers.",
    uk:
        "Усім привіт, ось посилання для завтрашньої зустрічі: " +
        "звіт (https://example.com/report), слайди на https://example.org/slides " +
        "і свіжі цифри: https://example.net/numbers.",
    ja:
        "お疲れさまです。明日の会議のリンクを共有します。" +
        "報告書（https://example.com/report）、スライドはhttps://example.org/slides、" +
        "最新の数値はhttps://example.net/numbersです。",
    zh_CN:
        "大家好，以下是明天会议的链接：" +
        "报告（https://example.com/report）、幻灯片https://example.org/slides，" +
        "最新数据请看https://example.net/numbers。",
    zh_TW:
        "大家好，以下是明天會議的連結：" +
        "報告（https://example.com/report）、投影片https://example.org/slides，" +
        "最新數據請看https://example.net/numbers。",
};

// The fonts that Edge uses for system-ui on Windows in each language.
// The container has none of them, so they are mounted from C:\Windows\Fonts (see AGENTS.md).
const defaultFont = "Segoe UI";
const fonts = {
    ja: "Yu Gothic UI",
    zh_CN: "Microsoft YaHei UI",
    zh_TW: "Microsoft JhengHei UI",
};

// One screenshot per theme, so the store shows both.
const scenes = [
    { name: "empty", colorScheme: "light", text: "" },
    { name: "urls", colorScheme: "dark", text: (language) => sampleText[language] },
];

for (const language of Object.keys(sampleText)) {
    const font = fonts[language] ?? defaultFont;
    const context = await chromium.launchPersistentContext("", {
        channel: "chromium",
        env: { ...process.env, LANGUAGE: language },
        args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
        viewport: popupSize,
        deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    mkdirSync(new URL(`${language}/screenshots`, import.meta.url), { recursive: true });

    for (const scene of scenes) {
        await page.emulateMedia({ colorScheme: scene.colorScheme });
        await page.goto(popupUrl);
        await page.addStyleTag({ content: `body { font-family: "${font}" }` });
        const hasFont = await page.evaluate((font) => {
            const width = (family) => {
                const context = document.createElement("canvas").getContext("2d");
                context.font = `16px ${family}`;
                return context.measureText("Open multiple URLs").width;
            };
            return width(`"${font}", monospace`) !== width("monospace");
        }, font);
        if (!hasFont) {
            throw new Error(
                `${font} is missing: mount it from C:\\Windows\\Fonts (see AGENTS.md).`,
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
                `<img src="data:image/png;base64,${popup}" width="${2 * popupSize.width}" ` +
                `height="${2 * popupSize.height}" ` +
                `style="border-radius:8px;box-shadow:0 8px 32px rgb(0 0 0 / 25%)"></body>`,
        );
        const path = `${language}/screenshots/${scene.name}.png`;
        writeFileSync(new URL(path, import.meta.url), await frame.screenshot({ scale: "css" }));
        await frame.close();
        console.log(path);
    }
    await context.close();
}

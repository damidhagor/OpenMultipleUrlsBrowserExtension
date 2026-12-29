import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const readJson = (path) =>
    JSON.parse(readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8"));

const manifest = readJson("manifest.json");
const locales = readdirSync(new URL("../src/_locales", import.meta.url));
const messages = Object.fromEntries(
    locales.map((locale) => [locale, readJson(`_locales/${locale}/messages.json`)]),
);

test("the manifest requests only the storage permission and runs no background code", () => {
    expect(manifest.permissions).toEqual(["storage"]);
    for (const key of [
        "optional_permissions",
        "host_permissions",
        "optional_host_permissions",
        "background",
        "content_scripts",
        "incognito",
    ]) {
        expect(manifest).not.toHaveProperty(key);
    }
});

// Every language has its own plural categories: English has two, Russian three, Japanese one.
const getPluralCategories = (language) => {
    const rules = new Intl.PluralRules(language);
    return [...new Set(Array.from({ length: 1000 }, (_, count) => rules.select(count)))];
};
const defaultMessages = messages[manifest.default_locale];
const pluralKeys = Object.keys(defaultMessages)
    .filter((key) => key.endsWith("_other"))
    .map((key) => key.replace("_other", ""));

test("every locale has the messages of the default locale in its own plural categories", () => {
    const fixedKeys = Object.keys(defaultMessages).filter((key) => !key.includes("_"));
    expect(locales.toSorted()).toEqual([
        "de",
        "en",
        "es",
        "fr",
        "ja",
        "pl",
        "pt_BR",
        "ru",
        "uk",
        "zh_CN",
        "zh_TW",
    ]);
    for (const locale of locales) {
        // The folder is named pt_BR, but the language code in HTML and Intl is pt-BR.
        const language = locale.replace("_", "-");
        expect(messages[locale].locale.message, locale).toBe(language);
        const categories = getPluralCategories(language);
        expect(Object.keys(messages[locale]).toSorted(), locale).toEqual(
            [
                ...fixedKeys,
                ...pluralKeys.flatMap((key) => categories.map((name) => `${key}_${name}`)),
            ].toSorted(),
        );
    }
});

test("every translation uses the placeholders of the default locale", () => {
    const usedPlaceholders = (text) => (text.match(/\$\w+\$/g) ?? []).toSorted();
    for (const locale of locales) {
        for (const [key, translation] of Object.entries(messages[locale])) {
            const original = defaultMessages[key.replace(/_\w+$/, "_other")];
            expect(usedPlaceholders(translation.message), `${locale}: ${key}`).toEqual(
                usedPlaceholders(original.message),
            );
            expect(translation.placeholders, `${locale}: ${key}`).toEqual(original.placeholders);
        }
    }
});

test("the description fits the store limit of 132 characters in every locale", () => {
    expect(manifest.description).toBe("__MSG_extDescription__");
    for (const locale of locales) {
        expect(messages[locale].extDescription.message.length, locale).toBeLessThanOrEqual(132);
    }
});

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

test("every locale has the same messages as the default locale", () => {
    const keys = Object.keys(messages[manifest.default_locale]).toSorted();
    expect(locales.toSorted()).toEqual(["de", "en", "es", "fr", "pt_BR"]);
    for (const locale of locales) {
        expect(Object.keys(messages[locale]).toSorted(), locale).toEqual(keys);
        // The folder is named pt_BR, but the language code in HTML and Intl is pt-BR.
        expect(messages[locale].locale.message, locale).toBe(locale.replace("_", "-"));
    }
});

test("every translation uses the placeholders of the default locale", () => {
    const usedPlaceholders = (text) => (text.match(/\$\w+\$/g) ?? []).toSorted();
    for (const [key, original] of Object.entries(messages[manifest.default_locale])) {
        for (const locale of locales) {
            const translation = messages[locale][key];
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

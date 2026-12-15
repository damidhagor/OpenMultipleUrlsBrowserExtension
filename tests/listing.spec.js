import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const assets = new URL("../assets/", import.meta.url);
const readText = (path) => readFileSync(new URL(path, assets), "utf8");

const locales = readdirSync(new URL("../src/_locales", import.meta.url));
const languages = readdirSync(assets, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

test("every locale has a store listing", () => {
    expect(languages.toSorted()).toEqual(locales.toSorted());
    for (const language of languages) {
        expect(readText(`${language}/description.txt`).trim(), language).not.toBe("");
        expect(
            readdirSync(new URL(`${language}/screenshots`, assets)).toSorted(),
            language,
        ).toEqual(["empty.png", "urls.png"]);
    }
});

test("the search terms fit the store limits in every language", () => {
    for (const language of languages) {
        const terms = readText(`${language}/search-terms.txt`).trimEnd().split("\n");
        expect(terms.length, language).toBeLessThanOrEqual(7);
        for (const term of terms) {
            expect(term.length, `${language}: ${term}`).toBeLessThanOrEqual(30);
        }
        const words = terms.flatMap((term) => term.split(" "));
        expect(words.length, language).toBeLessThanOrEqual(21);
    }
});

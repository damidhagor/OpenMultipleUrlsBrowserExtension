import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const manifest = JSON.parse(
    readFileSync(new URL("../src/manifest.json", import.meta.url), "utf8"),
);

test("the manifest requests no permissions and runs no background code", () => {
    for (const key of [
        "permissions",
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

test("the manifest description fits the store limit of 132 characters", () => {
    expect(manifest.description.length).toBeLessThanOrEqual(132);
});

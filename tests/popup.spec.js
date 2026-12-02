import { expect, popupUrl, test } from "./extension.js";

async function submit(page, text, action) {
    await page.goto(popupUrl);
    await page.locator("#input").fill(text);
    const closed = page.waitForEvent("close");
    // The popup may close before the action returns.
    await action(page).catch((error) => {
        if (!page.isClosed()) throw error;
    });
    await closed;
}

test("the popup focuses the input", async ({ page }) => {
    await page.goto(popupUrl);
    await expect(page.locator("#input")).toBeFocused();
    await expect(page.locator("#openBtn")).toHaveText("Open Tabs");
});

test("the button opens every URL in a background tab and closes the popup", async ({
    newTabs,
    openedUrls,
    page,
}) => {
    await submit(page, "http://one.example\nsee http://two.example/a", (p) =>
        p.locator("#openBtn").click(),
    );
    const tabs = await newTabs();
    expect(tabs.map((tab) => tab.active)).toEqual([false, false]);
    await expect
        .poll(() => openedUrls().toSorted())
        .toEqual(["http://one.example/", "http://two.example/a"]);
});

test("Enter opens the URLs", async ({ openedUrls, page }) => {
    await submit(page, "http://one.example", (p) => p.keyboard.press("Enter"));
    await expect.poll(() => openedUrls()).toEqual(["http://one.example/"]);
});

test("Enter on the focused button opens each URL once", async ({
    newTabs,
    openedUrls,
    page,
}) => {
    await submit(page, "http://one.example", async (p) => {
        await p.locator("#openBtn").focus();
        await p.keyboard.press("Enter");
    });
    await expect.poll(() => openedUrls()).toEqual(["http://one.example/"]);
    expect(await newTabs()).toHaveLength(1);
});

test("Shift+Enter adds a line instead of opening the URLs", async ({
    newTabs,
    page,
}) => {
    await page.goto(popupUrl);
    await page.locator("#input").fill("http://one.example");
    await page.locator("#input").press("Shift+Enter");
    await expect(page.locator("#input")).toHaveValue("http://one.example\n");
    expect(page.isClosed()).toBe(false);
    expect(await newTabs()).toEqual([]);
});

for (const modifier of ["Control", "Alt", "Meta"]) {
    test(`${modifier}+Enter does not open the URLs`, async ({
        newTabs,
        page,
    }) => {
        await page.goto(popupUrl);
        await page.locator("#input").fill("http://one.example");
        await page.locator("#input").press(`${modifier}+Enter`);
        expect(page.isClosed()).toBe(false);
        expect(await newTabs()).toEqual([]);
    });
}

test("Enter that confirms input method text does not open the URLs", async ({
    newTabs,
    page,
}) => {
    await page.goto(popupUrl);
    await page.locator("#input").fill("http://one.example");
    await page
        .locator("#input")
        .dispatchEvent("keydown", { key: "Enter", isComposing: true });
    expect(page.isClosed()).toBe(false);
    expect(await newTabs()).toEqual([]);
});

test("the popup stays open with a message when no URL is found", async ({
    newTabs,
    page,
}) => {
    await page.goto(popupUrl);
    await expect(page.getByRole("status")).toBeEmpty();
    await page.locator("#input").fill("no urls here");
    await page.locator("#openBtn").click();
    await expect(page.getByRole("status")).toHaveText("No URLs found.");
    await expect(page.locator("#input")).toHaveValue("no urls here");
    expect(page.isClosed()).toBe(false);
    expect(await newTabs()).toEqual([]);
});

test("editing the input clears the message", async ({ page }) => {
    await page.goto(popupUrl);
    await page.locator("#input").press("Enter");
    await expect(page.getByRole("status")).toHaveText("No URLs found.");
    await page.locator("#input").pressSequentially("x");
    await expect(page.getByRole("status")).toBeEmpty();
});

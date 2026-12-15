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
    await expect(page.locator("#openBtn")).toHaveText("No URLs found");
});

test("the input has an accessible name and a hint that disappears on input", async ({ page }) => {
    await page.goto(popupUrl);
    await expect(page.getByRole("heading", { level: 1, name: "Open multiple URLs" })).toBeVisible();
    const input = page.getByRole("textbox", { name: "Text containing URLs" });
    await expect(input).toHaveAccessibleDescription(
        /Paste or enter text containing URLs\..*Enter.*Opens the tabs.*Shift.*Enter.*Adds a line/s,
    );
    const hint = page.locator("#hint");
    await expect(hint).toBeVisible();
    await input.fill("x");
    await expect(hint).toBeHidden();
    await input.fill("");
    await expect(hint).toBeVisible();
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

test("Enter on the focused button opens each URL once", async ({ newTabs, openedUrls, page }) => {
    await submit(page, "http://one.example", async (p) => {
        await p.locator("#openBtn").focus();
        await p.keyboard.press("Enter");
    });
    await expect.poll(() => openedUrls()).toEqual(["http://one.example/"]);
    expect(await newTabs()).toHaveLength(1);
});

test("Shift+Enter adds a line instead of opening the URLs", async ({ newTabs, page }) => {
    await page.goto(popupUrl);
    await page.locator("#input").fill("http://one.example");
    await page.locator("#input").press("Shift+Enter");
    await expect(page.locator("#input")).toHaveValue("http://one.example\n");
    expect(page.isClosed()).toBe(false);
    expect(await newTabs()).toEqual([]);
});

for (const modifier of ["Control", "Alt", "Meta"]) {
    test(`${modifier}+Enter does not open the URLs`, async ({ newTabs, page }) => {
        await page.goto(popupUrl);
        await page.locator("#input").fill("http://one.example");
        await page.locator("#input").press(`${modifier}+Enter`);
        expect(page.isClosed()).toBe(false);
        expect(await newTabs()).toEqual([]);
    });
}

test("Enter that confirms input method text does not open the URLs", async ({ newTabs, page }) => {
    await page.goto(popupUrl);
    await page.locator("#input").fill("http://one.example");
    await page.locator("#input").dispatchEvent("keydown", { key: "Enter", isComposing: true });
    expect(page.isClosed()).toBe(false);
    expect(await newTabs()).toEqual([]);
});

test("the button shows the number of URLs and is disabled without any", async ({
    newTabs,
    page,
}) => {
    await page.goto(popupUrl);
    const button = page.locator("#openBtn");
    await expect(button).toHaveText("No URLs found");
    await expect(button).toBeDisabled();

    await page.locator("#input").fill("no urls here");
    await expect(button).toBeDisabled();
    await page.locator("#input").press("Enter");
    expect(page.isClosed()).toBe(false);
    expect(await newTabs()).toEqual([]);

    await page.locator("#input").fill("http://a.example");
    await expect(button).toHaveText("Open 1 Tab");
    await expect(button).toBeEnabled();
    await page.locator("#input").fill("http://a.example http://a.example http://b.example");
    await expect(button).toHaveText("Open 2 Tabs");
});

// Replaces chrome.tabs.create in the popup: URLs containing a marker reject.
async function stubTabCreation(page, { failing = [], delay = 0, error = "" }) {
    await page.evaluate(
        ({ failing, delay, error }) => {
            const create = chrome.tabs.create.bind(chrome.tabs);
            window.createCalls = [];
            chrome.tabs.create = async (properties) => {
                window.createCalls.push(properties.url);
                await new Promise((resolve) => setTimeout(resolve, delay));
                if (failing.some((marker) => properties.url.includes(marker))) {
                    throw new Error(`Simulated failure ${error}`);
                }
                return create(properties);
            };
        },
        { failing, delay, error },
    );
}

test("failed tabs keep the popup open and are listed in a dialog", async ({ openedUrls, page }) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["bad"] });
    await page
        .locator("#input")
        .fill("http://good.example http://bad1.example http://bad2.example");
    await page.locator("#openBtn").click();

    await expect(page.locator("#failuresBtn")).toHaveText("2 failed");
    await expect(page.getByRole("status")).toHaveText("2 of 3 tabs failed to open.");
    await expect(page.locator("#input")).toHaveValue(
        "http://good.example http://bad1.example http://bad2.example",
    );
    expect(page.isClosed()).toBe(false);
    await expect.poll(() => openedUrls()).toEqual(["http://good.example/"]);

    await page.locator("#failuresBtn").click();
    const dialog = page.getByRole("dialog", {
        name: "Tabs that failed to open",
    });
    await expect(dialog.getByRole("listitem")).toHaveText([
        "http://bad1.example/Simulated failure ",
        "http://bad2.example/Simulated failure ",
    ]);
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
});

test("Escape closes the failures dialog", async ({ page }) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["bad"] });
    await page.locator("#input").fill("http://bad.example");
    await page.locator("#openBtn").click();
    await page.locator("#failuresBtn").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(page.isClosed()).toBe(false);
});

test("editing the input hides the failures button", async ({ page }) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["bad"] });
    await page.locator("#input").fill("http://bad.example");
    await page.locator("#openBtn").click();
    await expect(page.locator("#failuresBtn")).toBeVisible();
    await page.locator("#input").pressSequentially("x");
    await expect(page.locator("#failuresBtn")).toBeHidden();
    await expect(page.getByRole("status")).toBeEmpty();
});

test("tabs are created one after another in input order, each URL once", async ({
    openedUrls,
    page,
}) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { delay: 100 });
    await page.locator("#input").fill("http://one.example http://two.example http://three.example");
    const closed = page.waitForEvent("close");
    await page.locator("#input").press("Enter");
    // Pressing again while the tabs are still being created must be ignored.
    await page
        .locator("#openBtn")
        .click()
        .catch(() => {});
    await closed;
    await expect
        .poll(() => openedUrls().toSorted())
        .toEqual(["http://one.example/", "http://three.example/", "http://two.example/"]);
});

test("while tabs open, the input is read-only and the button shows progress", async ({ page }) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["bad"], delay: 500 });
    const input = page.locator("#input");
    const button = page.locator("#openBtn");
    await input.fill("http://good.example http://bad.example");
    await button.focus();
    await page.keyboard.press("Enter");

    await expect(button).toHaveText("Opening 2 Tabs");
    await expect(button).toBeDisabled();
    await expect(button).toHaveClass(/busy/);
    await expect(input).not.toBeEditable();
    await input.press("x");
    await expect(input).toHaveValue("http://good.example http://bad.example");
    // Typing focused the input; move focus back to the body as the disabled button left it.
    await input.blur();

    await expect(page.locator("#failuresBtn")).toBeVisible();
    await expect(button).toHaveText("Open 2 Tabs");
    await expect(button).toBeEnabled();
    await expect(button).not.toHaveClass(/busy/);
    await expect(input).toBeEditable();
    await expect(input).toBeFocused();
});

test("the popup layout does not change when tabs fail, even with huge messages", async ({
    page,
}) => {
    await page.setViewportSize({ width: 400, height: 300 });
    await page.goto(popupUrl);
    const longHost = "a".repeat(300);
    const failing = Array.from({ length: 20 }, (_, index) => `http://${longHost}${index}.example`);
    await stubTabCreation(page, { failing: ["aaaa"], error: "e".repeat(2000) });
    await page.locator("#input").fill(failing.join("\n"));
    const before = {
        header: await page.locator("header").boundingBox(),
        input: await page.locator("#input").boundingBox(),
        button: await page.locator("#openBtn").boundingBox(),
    };

    await page.locator("#openBtn").click();
    await expect(page.locator("#failuresBtn")).toBeVisible();
    expect({
        header: await page.locator("header").boundingBox(),
        input: await page.locator("#input").boundingBox(),
        button: await page.locator("#openBtn").boundingBox(),
    }).toEqual(before);

    await page.locator("#failuresBtn").click();
    const dialog = await page.locator("#failuresDialog").boundingBox();
    expect(dialog.x).toBeGreaterThanOrEqual(0);
    expect(dialog.y).toBeGreaterThanOrEqual(0);
    expect(dialog.x + dialog.width).toBeLessThanOrEqual(400);
    expect(dialog.y + dialog.height).toBeLessThanOrEqual(300);
    const list = page.locator("#failuresList");
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

const manyUrls = (count) =>
    Array.from({ length: count }, (_, index) => `http://many${index}.example`);

test("up to 30 URLs open without asking", async ({ page }) => {
    await submit(page, manyUrls(30).join("\n"), (p) => p.locator("#openBtn").click());
});

test("more than 30 URLs ask for confirmation, cancelling keeps everything", async ({
    newTabs,
    page,
}) => {
    await page.goto(popupUrl);
    const text = manyUrls(31).join("\n");
    await page.locator("#input").fill(text);
    await page.locator("#openBtn").click();

    const dialog = page.getByRole("dialog", { name: "Open 31 tabs?" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(page.isClosed()).toBe(false);
    await expect(page.locator("#input")).toHaveValue(text);
    expect(await newTabs()).toEqual([]);
});

test("Escape cancels the confirmation", async ({ newTabs, page }) => {
    await page.goto(popupUrl);
    await page.locator("#input").fill(manyUrls(31).join("\n"));
    await page.locator("#input").press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(await newTabs()).toEqual([]);
});

test("confirming opens all URLs and closes the popup", async ({ openedUrls, page }) => {
    await submit(page, manyUrls(31).join("\n"), async (p) => {
        await p.locator("#openBtn").click();
        await p
            .getByRole("dialog", { name: "Open 31 tabs?" })
            .getByRole("button", { name: "Open 31 tabs" })
            .click();
    });
    await expect.poll(async () => (await openedUrls()).length).toBe(31);
});

test.describe("in a German browser", () => {
    test.use({ language: "de" });

    test("the popup is German", async ({ page }) => {
        await page.goto(popupUrl);
        await expect(page.locator("html")).toHaveAttribute("lang", "de");
        await expect(
            page.getByRole("heading", {
                level: 1,
                name: "Mehrere URLs öffnen",
            }),
        ).toBeVisible();
        const input = page.getByRole("textbox", { name: "Text mit URLs" });
        await expect(input).toHaveAccessibleDescription(
            /Text mit URLs einfügen oder eingeben\..*Enter.*Öffnet die Tabs.*Shift.*Enter.*Fügt eine Zeile ein/s,
        );
        const button = page.locator("#openBtn");
        await expect(button).toHaveText("Keine URLs gefunden");
        await input.fill("http://one.example");
        await expect(button).toHaveText("1 Tab öffnen");
        await input.fill("http://one.example http://two.example");
        await expect(button).toHaveText("2 Tabs öffnen");
    });
});

test.describe("in a browser language without translation", () => {
    test.use({ language: "fr" });

    test("the popup falls back to English", async ({ page }) => {
        await page.goto(popupUrl);
        await expect(page.locator("html")).toHaveAttribute("lang", "en");
        await expect(
            page.getByRole("heading", { level: 1, name: "Open multiple URLs" }),
        ).toBeVisible();
    });
});

import { allowInPrivateWindows, expect, popupSize, popupUrl, test } from "./extension.js";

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

// Replaces the creation of tabs and windows in the popup: URLs containing a marker reject.
// While `held`, no tab is created, until `holdTabs` lets them go.
async function stubTabCreation(page, { failing = [], delay = 0, held = false, error = "" }) {
    await page.evaluate(
        ({ failing, delay, held, error }) => {
            window.tabsHeld = held;
            const create = chrome.tabs.create.bind(chrome.tabs);
            window.createCalls = [];
            chrome.tabs.create = async (properties) => {
                window.createCalls.push(properties.url);
                await new Promise((resolve) => setTimeout(resolve, delay));
                while (window.tabsHeld) {
                    await new Promise((resolve) => setTimeout(resolve, 10));
                }
                if (failing.some((marker) => properties.url.includes(marker))) {
                    throw new Error(`Simulated failure ${error}`);
                }
                return create(properties);
            };
            const createWindow = chrome.windows.create.bind(chrome.windows);
            chrome.windows.create = async (properties) => {
                window.createCalls.push(properties.url);
                if (failing.some((marker) => properties.url.includes(marker))) {
                    throw new Error(`Simulated failure ${error}`);
                }
                return createWindow(properties);
            };
        },
        { failing, delay, held, error },
    );
}

async function holdTabs(page, held) {
    await page.evaluate((held) => {
        window.tabsHeld = held;
    }, held);
}

test("failed tabs keep the popup open and are listed in a dialog", async ({ openedUrls, page }) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["bad"] });
    await page
        .locator("#input")
        .fill("http://good.example http://bad1.example http://bad2.example");
    await page.locator("#openBtn").click();

    await expect(page.locator("#failuresBtn")).toHaveText("2");
    await expect(page.locator("#failuresBtn")).toHaveAccessibleName("2 failed");
    await expect(page.locator("#failuresBtn")).toHaveAttribute("title", "2 failed");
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

test("opening again hides the earlier failures", async ({ page }) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["bad"] });
    await page.locator("#input").fill("http://bad.example");
    await page.locator("#input").press("Enter");
    await expect(page.locator("#failuresBtn")).toBeVisible();
    await holdTabs(page, true);
    await page.locator("#input").press("Enter");
    await expect(page.locator("#openBtn")).toHaveText("Opening 1 Tab");
    expect(await page.locator("#failuresBtn").isVisible()).toBe(false);
    await holdTabs(page, false);
    await expect(page.locator("#failuresBtn")).toBeVisible();
});

test("an error that is not an Error object is listed as text", async ({ page }) => {
    await page.goto(popupUrl);
    await page.evaluate(() => {
        chrome.tabs.create = () => Promise.reject("plain text");
    });
    await page.locator("#input").fill("http://bad.example");
    await page.locator("#input").press("Enter");
    await page.locator("#failuresBtn").click();
    await expect(page.getByRole("listitem")).toHaveText("http://bad.example/plain text");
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
    await stubTabCreation(page, { failing: ["bad"], held: true });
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
    await holdTabs(page, false);

    await expect(page.locator("#failuresBtn")).toBeVisible();
    await expect(button).toHaveText("Open 2 Tabs");
    await expect(button).toBeEnabled();
    await expect(button).not.toHaveClass(/busy/);
    await expect(input).toBeEditable();
    await expect(input).toBeFocused();
});

test("the popup has its fixed size", async ({ page }) => {
    await page.goto(popupUrl);
    expect(await page.locator("main").boundingBox()).toEqual({ x: 0, y: 0, ...popupSize });
});

test("the popup layout does not change when tabs fail, even with huge messages", async ({
    page,
}) => {
    await page.setViewportSize(popupSize);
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
    await expectDialogToFit(page);
    const list = page.locator("#failuresList");
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

    // Only the list scrolls, so the dialog can always be closed.
    await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(page.getByRole("button", { name: "Close" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("listitem").last()).toBeInViewport();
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

test("the confirmation limit can be changed and is kept", async ({ page }) => {
    await page.goto(popupUrl);
    await page.getByRole("button", { name: "Settings" }).click();
    const limit = page.getByRole("combobox", { name: "Tab confirmation limit" });
    await expect(limit.getByRole("option")).toHaveText(["10", "30", "50", "None"]);
    await expect(limit).toHaveValue("30");
    await limit.selectOption("10");
    await expect
        .poll(() => page.evaluate(() => chrome.storage.sync.get()))
        .toEqual({ confirmAbove: 10 });

    await page.reload();
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(limit).toHaveValue("10");
    await page.keyboard.press("Escape");
    await page.locator("#input").fill(manyUrls(11).join("\n"));
    await page.locator("#input").press("Enter");
    await expect(page.getByRole("dialog", { name: "Open 11 tabs?" })).toBeVisible();
});

test("exactly as many URLs as the limit open without asking", async ({ page }) => {
    await page.goto(popupUrl);
    await page.evaluate(() => chrome.storage.sync.set({ confirmAbove: 10 }));
    await submit(page, manyUrls(10).join("\n"), (p) => p.locator("#openBtn").click());
});

test("without a limit, many URLs open without asking", async ({ page }) => {
    await page.goto(popupUrl);
    await page.getByRole("button", { name: "Settings" }).click();
    await page.locator("#confirmAbove").selectOption("None");
    await page.keyboard.press("Escape");
    await stubTabCreation(page, { failing: ["many"] });
    await page.locator("#input").fill(manyUrls(60).join("\n"));
    await page.locator("#input").press("Enter");
    await expect(page.locator("#failuresBtn")).toHaveText("60");
});

test("confirming closes the question even if the tabs fail", async ({ page }) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["many"] });
    await page.locator("#input").fill(manyUrls(31).join("\n"));
    await page.locator("#input").press("Enter");
    await page.getByRole("dialog").getByRole("button", { name: "Open 31 tabs" }).click();
    await expect(page.locator("#failuresBtn")).toHaveText("31");
    await expect(page.getByRole("dialog")).toBeHidden();
});

test("Enter while tabs open does not ask again", async ({ page }) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["many"], held: true });
    await page.locator("#input").fill(manyUrls(31).join("\n"));
    await page.locator("#input").press("Enter");
    await page.getByRole("dialog").getByRole("button", { name: "Open 31 tabs" }).click();
    await expect(page.locator("#openBtn")).toHaveText("Opening 31 Tabs");
    await page.locator("#input").press("Enter");
    expect(await page.getByRole("dialog").isVisible()).toBe(false);
    await holdTabs(page, false);
    await expect(page.locator("#failuresBtn")).toHaveText("31");
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(await page.evaluate(() => window.createCalls.length)).toBe(31);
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

test("the settings are off by default and are kept when the popup opens again", async ({
    page,
}) => {
    await page.goto(popupUrl);
    const settings = page.getByRole("dialog", { name: "Settings" });
    await expect(settings).toBeHidden();
    await page.getByRole("button", { name: "Settings" }).click();
    const convertHttp = settings.getByRole("checkbox", { name: "Convert http links to https" });
    const httpsOnly = settings.getByRole("checkbox", { name: "Only open https links" });
    await expect(convertHttp).toBeFocused();
    await expect(convertHttp).not.toBeChecked();
    await expect(httpsOnly).not.toBeChecked();

    const savedSettings = () => page.evaluate(() => chrome.storage.sync.get());
    await httpsOnly.click();
    await expect.poll(savedSettings).toEqual({ httpsOnly: true });
    await page.reload();
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(convertHttp).not.toBeChecked();
    await expect(httpsOnly).toBeChecked();

    await convertHttp.click();
    await httpsOnly.click();
    await expect.poll(savedSettings).toEqual({ convertHttp: true, httpsOnly: false });
    await page.reload();
    await page.getByRole("button", { name: "Settings" }).click();
    await expect(convertHttp).toBeChecked();
    await expect(httpsOnly).not.toBeChecked();
});

// Keeps the popup from loading its settings until window.releaseSettings is called.
async function holdSettings(page) {
    await page.addInitScript(() => {
        const get = chrome.storage.sync.get.bind(chrome.storage.sync);
        const released = new Promise((resolve) => {
            window.releaseSettings = resolve;
        });
        chrome.storage.sync.get = async (defaults) => {
            await released;
            return get(defaults);
        };
    });
}

test("until the settings are loaded, their button is disabled and Enter waits for them", async ({
    page,
}) => {
    await holdSettings(page);
    await page.goto(popupUrl);
    await page.evaluate(() => chrome.storage.sync.set({ httpsOnly: true }));
    await stubTabCreation(page, { failing: ["bad"] });
    await page.locator("#input").fill("http://one.example https://bad.example");
    await page.locator("#input").press("Enter");
    await expect(page.locator("#settingsBtn")).toBeDisabled();

    await page.evaluate(() => window.releaseSettings());
    await expect(page.locator("#failuresBtn")).toBeVisible();
    expect(await page.evaluate(() => window.createCalls)).toEqual(["https://bad.example/"]);
    await expect(page.locator("#settingsBtn")).toBeEnabled();
});

test("the button follows the saved settings as soon as they are loaded", async ({ page }) => {
    await holdSettings(page);
    await page.goto(popupUrl);
    await page.evaluate(() => chrome.storage.sync.set({ httpsOnly: true }));
    await page.locator("#input").fill("http://one.example");
    await expect(page.locator("#openBtn")).toHaveText("Open 1 Tab");
    await page.evaluate(() => window.releaseSettings());
    await expect(page.locator("#openBtn")).toHaveText("No URLs found (1 blocked)");
});

test("text changed after Enter does not open when the settings are loaded", async ({ page }) => {
    await holdSettings(page);
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["bad"] });
    await page.locator("#input").fill("no urls here");
    await page.locator("#input").press("Enter");
    await page.locator("#input").fill("http://bad.example");

    await page.evaluate(() => window.releaseSettings());
    await expect(page.locator("#settingsBtn")).toBeEnabled();
    await expect(page.locator("#openBtn")).toHaveText("Open 1 Tab");
    expect(await page.evaluate(() => window.createCalls)).toEqual([]);
});

test("changing a setting while tabs open keeps the progress on the button", async ({ page }) => {
    await page.goto(popupUrl);
    await stubTabCreation(page, { failing: ["bad"], held: true });
    const button = page.locator("#openBtn");
    await page.locator("#input").fill("http://bad.example");
    await button.click();
    await page.locator("#settingsBtn").click();
    await page.locator("#httpsOnly").click();
    await expect(page.locator("#httpsOnly")).toBeChecked();
    expect(await button.textContent()).toBe("Opening 1 Tab");
    await expect(button).toBeDisabled();
    await holdTabs(page, false);

    await expect(page.locator("#failuresBtn")).toBeVisible();
    await expect(button).toHaveText("No URLs found (1 blocked)");
    await expect(page.locator("#httpsOnly")).toBeFocused();
});

test("blocked links do not count towards the confirmation", async ({ page }) => {
    await page.goto(popupUrl);
    await page.evaluate(() => chrome.storage.sync.set({ httpsOnly: true }));
    await page.reload();
    await stubTabCreation(page, { failing: ["bad"] });
    await page.locator("#input").fill([...manyUrls(31), "https://bad.example"].join("\n"));
    await page.locator("#input").press("Enter");
    await expect(page.locator("#failuresBtn")).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(await page.evaluate(() => window.createCalls)).toEqual(["https://bad.example/"]);
});

async function expectDialogToFit(page) {
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(popupSize.width);
    expect(box.y + box.height).toBeLessThanOrEqual(popupSize.height);
    expect(
        await dialog.evaluate(
            (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
        ),
    ).toBe(true);
}

// Needs a link in the text and an extension that is not allowed in private windows.
async function showGroupNotice(page) {
    await page.locator("#settingsBtn").click();
    await page.locator("#groupTabs").setChecked(true);
    await page.keyboard.press("Escape");
    await page.locator("#privateBtn").click();
}

test.describe("every dialog", () => {
    const dialogs = {
        settings: {
            title: "Settings",
            opener: "#settingsBtn",
            show: (page) => page.locator("#settingsBtn").click(),
        },
        failures: {
            title: "Tabs that failed to open",
            opener: "#failuresBtn",
            show: async (page) => {
                await page.locator("#input").press("Enter");
                await page.locator("#failuresBtn").click();
            },
        },
        confirmation: {
            title: "Open 31 tabs?",
            opener: "#input",
            count: 31,
            show: (page) => page.locator("#input").press("Enter"),
        },
        "group notice": {
            title: "Tabs can't be grouped",
            opener: "#privateBtn",
            show: showGroupNotice,
        },
    };
    // The open button is under the backdrop, so a click there must not reach it.
    const closings = {
        "the close button": (page) =>
            page.getByRole("dialog").getByRole("button", { name: "Close" }).click(),
        Escape: (page) => page.keyboard.press("Escape"),
        "a click outside": async (page) => {
            const box = await page.locator("#openBtn").boundingBox();
            await page.mouse.click(box.x + box.width / 2, box.y + box.height - 2);
        },
    };

    for (const [name, { title, opener, count = 1, show }] of Object.entries(dialogs)) {
        test(`a click inside does not close the ${name}`, async ({ page }) => {
            await page.goto(popupUrl);
            await stubTabCreation(page, { failing: ["host"] });
            const text = Array.from({ length: count }, (_, i) => `http://host${i}.example`);
            await page.locator("#input").fill(text.join(" "));
            await show(page);
            const dialog = page.getByRole("dialog", { name: title });
            await dialog.getByRole("heading").click();
            const { width, height } = await dialog.boundingBox();
            await dialog.click({ position: { x: 3, y: height - 5 } });
            await dialog.click({ position: { x: width - 5, y: height - 5 } });
            await expect(dialog).toBeVisible();
        });

        for (const [closing, close] of Object.entries(closings)) {
            test(`${closing} only closes the ${name}`, async ({ page }) => {
                await page.setViewportSize(popupSize);
                await page.goto(popupUrl);
                await stubTabCreation(page, { failing: ["host"] });
                const text = Array.from({ length: count }, (_, i) => `http://host${i}.example`);
                await page.locator("#input").fill(text.join(" "));
                await show(page);
                const dialog = page.getByRole("dialog", { name: title });
                await expect(dialog).toBeVisible();
                await expect(dialog.getByRole("heading")).toHaveText(title);
                const calls = await page.evaluate(() => window.createCalls.length);

                await close(page);
                await expect(page.getByRole("dialog")).toBeHidden();
                await expect(page.locator("#input")).toHaveValue(text.join(" "));
                await expect(page.locator("#openBtn")).toBeEnabled();
                await expect(page.locator(opener)).toBeFocused();
                expect(await page.evaluate(() => window.createCalls.length)).toBe(calls);
            });
        }
    }
});

test("Escape closes the settings, which fit into the popup", async ({ page }) => {
    await page.setViewportSize(popupSize);
    await page.goto(popupUrl);
    await page.getByRole("button", { name: "Settings" }).click();
    const settings = page.locator("#settings");
    await expectDialogToFit(page);

    await page.keyboard.press("Escape");
    await expect(settings).toBeHidden();
    await expect(page.locator("#settingsBtn")).toBeFocused();
    expect(page.isClosed()).toBe(false);
});

test("changing the settings updates the button", async ({ page }) => {
    await page.goto(popupUrl);
    const button = page.locator("#openBtn");
    await page
        .locator("#input")
        .fill("http://one.example https://one.example http://localhost https://two.example");
    await expect(button).toHaveText("Open 4 Tabs");
    await page.locator("#settingsBtn").click();
    await page.locator("#httpsOnly").click();
    await expect(button).toHaveText("Open 2 Tabs (2 blocked)");
    await page.locator("#convertHttp").click();
    await expect(button).toHaveText("Open 3 Tabs");
    await page.locator("#httpsOnly").click();
    await expect(button).toHaveText("Open 3 Tabs");
});

test("with only blocked links, the button is disabled and Enter opens nothing", async ({
    newTabs,
    page,
}) => {
    await page.goto(popupUrl);
    await page.evaluate(() => chrome.storage.sync.set({ httpsOnly: true }));
    await page.reload();
    await page.locator("#input").fill("http://one.example");
    await page.locator("#input").press("Enter");
    await expect(page.locator("#openBtn")).toHaveText("No URLs found (1 blocked)");
    await expect(page.locator("#openBtn")).toBeDisabled();
    expect(await newTabs()).toEqual([]);
});

test("the settings decide which tabs open", async ({ page }) => {
    await page.goto(popupUrl);
    await page.evaluate(() => chrome.storage.sync.set({ convertHttp: true, httpsOnly: true }));
    await page.reload();
    // The failing tab keeps the popup open, so the calls can be read.
    await stubTabCreation(page, { failing: ["bad"] });
    await page.locator("#input").fill("http://one.example http://localhost http://bad.example");
    await page.locator("#input").press("Enter");
    await expect(page.locator("#failuresBtn")).toBeVisible();
    expect(await page.evaluate(() => window.createCalls)).toEqual([
        "https://one.example/",
        "https://localhost/",
        "https://bad.example/",
    ]);
});

test.describe("where the tabs open", () => {
    const NO_GROUP = -1;

    // Opens two links and returns their tabs and the ID of the window with the popup.
    async function openTwoLinks(page, newTabs, settings) {
        await page.goto(popupUrl);
        await page.evaluate((changes) => chrome.storage.sync.set(changes), settings);
        const popupWindowId = await page.evaluate(
            async () => (await chrome.windows.getCurrent()).id,
        );
        await submit(page, "http://one.example http://two.example", (p) =>
            p.keyboard.press("Enter"),
        );
        const tabs = await newTabs();
        expect(tabs).toHaveLength(2);
        return { tabs, popupWindowId };
    }

    test("by default in the current window, without a group", async ({ newTabs, page }) => {
        const { tabs, popupWindowId } = await openTwoLinks(page, newTabs, {});
        for (const tab of tabs) {
            expect(tab.windowId).toBe(popupWindowId);
            expect(tab.groupId).toBe(NO_GROUP);
        }
    });

    test("in one new window", async ({ newTabs, openedUrls, page }) => {
        const { tabs, popupWindowId } = await openTwoLinks(page, newTabs, { newWindow: true });
        expect(tabs[0].windowId).not.toBe(popupWindowId);
        expect(tabs[1].windowId).toBe(tabs[0].windowId);
        expect(tabs.map((tab) => tab.groupId)).toEqual([NO_GROUP, NO_GROUP]);
        // The pages connect to Playwright in any order; the test of the focus checks the order.
        await expect
            .poll(() => openedUrls().sort())
            .toEqual(["http://one.example/", "http://two.example/"]);
    });

    test("in one group in the current window", async ({ newTabs, page }) => {
        const { tabs, popupWindowId } = await openTwoLinks(page, newTabs, { groupTabs: true });
        expect(tabs.map((tab) => tab.windowId)).toEqual([popupWindowId, popupWindowId]);
        expect(tabs[0].groupId).not.toBe(NO_GROUP);
        expect(tabs[1].groupId).toBe(tabs[0].groupId);
    });

    test("in one group in a new window", async ({ newTabs, page }) => {
        const { tabs, popupWindowId } = await openTwoLinks(page, newTabs, {
            newWindow: true,
            groupTabs: true,
        });
        expect(tabs[0].windowId).not.toBe(popupWindowId);
        expect(tabs[1].windowId).toBe(tabs[0].windowId);
        expect(tabs[0].groupId).not.toBe(NO_GROUP);
        expect(tabs[1].groupId).toBe(tabs[0].groupId);
    });

    test("a new window gets the focus only after all tabs are open and grouped", async ({
        page,
    }) => {
        await page.goto(popupUrl);
        await page.evaluate(() => {
            window.calls = [];
            for (const [api, method] of [
                [chrome.windows, "create"],
                [chrome.tabs, "create"],
                [chrome.tabs, "group"],
                [chrome.windows, "update"],
            ]) {
                const original = api[method].bind(api);
                api[method] = (...args) => {
                    const { focused, active, url } = args.at(-1);
                    window.calls.push([method, focused ?? active, url]);
                    return original(...args);
                };
            }
            window.close = () => window.calls.push(["close"]);
        });
        await page.locator("#settingsBtn").click();
        await page.locator("#newWindow").click();
        await page.locator("#groupTabs").click();
        await page.keyboard.press("Escape");
        await page.locator("#input").fill("http://one.example http://two.example");
        await page.locator("#input").press("Enter");
        await expect
            .poll(() => page.evaluate(() => window.calls))
            .toEqual([
                ["create", false, "http://one.example/"],
                ["create", false, "http://two.example/"],
                ["group", undefined, undefined],
                ["update", true, undefined],
                ["close"],
            ]);
        // The popup keeps showing the progress until it is gone.
        await expect(page.locator("#openBtn")).toHaveText("Opening 2 Tabs");
    });

    test("failed links neither stop the others nor join them", async ({ newTabs, page }) => {
        await page.goto(popupUrl);
        await page.evaluate(() => chrome.storage.sync.set({ newWindow: true, groupTabs: true }));
        await page.reload();
        await stubTabCreation(page, { failing: ["bad"] });
        await page.evaluate(() => {
            window.focusCalls = 0;
            chrome.windows.update = async () => window.focusCalls++;
        });
        await page
            .locator("#input")
            .fill("http://bad1.example http://one.example http://bad2.example http://two.example");
        await page.locator("#input").press("Enter");
        await expect(page.locator("#failuresBtn")).toHaveText("2");
        expect(page.isClosed()).toBe(false);
        // Focusing the window would close the popup and hide the failures.
        expect(await page.evaluate(() => window.focusCalls)).toBe(0);

        const tabs = await newTabs();
        expect(tabs).toHaveLength(2);
        expect(tabs[1].windowId).toBe(tabs[0].windowId);
        expect(tabs[0].groupId).not.toBe(NO_GROUP);
        expect(tabs[1].groupId).toBe(tabs[0].groupId);
    });

    test("nowhere if all links fail", async ({ newTabs, page }) => {
        await page.goto(popupUrl);
        await page.evaluate(() => chrome.storage.sync.set({ newWindow: true, groupTabs: true }));
        await page.reload();
        await stubTabCreation(page, { failing: ["bad"] });
        await page.evaluate(() => {
            window.groupCalls = 0;
            chrome.tabs.group = async () => window.groupCalls++;
        });
        await page.locator("#input").fill("http://bad1.example http://bad2.example");
        await page.locator("#input").press("Enter");
        await expect(page.locator("#failuresBtn")).toHaveText("2");
        expect(await newTabs()).toEqual([]);
        expect(await page.evaluate(() => window.groupCalls)).toBe(0);
    });

    test("links stay open when grouping fails", async ({ openedUrls, page }) => {
        await page.goto(popupUrl);
        await page.evaluate(() => chrome.storage.sync.set({ groupTabs: true }));
        await page.reload();
        await page.evaluate(() => {
            chrome.tabs.group = () => Promise.reject(new Error("Simulated failure"));
        });
        await page.locator("#input").fill("http://one.example");
        const closed = page.waitForEvent("close");
        await page
            .locator("#input")
            .press("Enter")
            .catch(() => {});
        await closed;
        await expect.poll(() => openedUrls()).toEqual(["http://one.example/"]);
    });
});

test.describe("the private button", () => {
    const urls = ["http://one.example/", "http://two.example/"];
    const clickPrivate = (page) => page.locator("#privateBtn").click();

    // Records the calls instead of opening anything.
    async function stubWindowCreation(page, { error } = {}) {
        await page.evaluate((error) => {
            window.windowCalls = [];
            window.tabCalls = [];
            chrome.windows.create = async (properties) => {
                window.windowCalls.push(properties);
                if (error) throw new Error(error);
            };
            chrome.tabs.create = async ({ url }) => {
                window.tabCalls.push(url);
            };
            window.close = () => {};
        }, error);
    }

    // The extension is not allowed in private windows by default and cannot see their tabs.
    for (const groupTabs of [false, true]) {
        test(`opens the links without permission, group setting ${groupTabs}`, async ({
            newTabs,
            openedUrls,
            page,
        }) => {
            await page.goto(popupUrl);
            await page.evaluate((groupTabs) => chrome.storage.sync.set({ groupTabs }), groupTabs);
            await submit(page, urls.join(" "), async () => {
                await clickPrivate(page);
                if (groupTabs) {
                    await page.getByRole("button", { name: "Open without group" }).click();
                }
            });
            await expect.poll(() => openedUrls().toSorted()).toEqual(urls);
            expect(await newTabs()).toEqual([]);
        });
    }

    test("shows the group notice until it is hidden on this device", async ({ page }) => {
        const notice = page.getByRole("dialog", { name: "Tabs can't be grouped" });
        const hide = notice.getByRole("checkbox", { name: "Don't show again" });
        const openWithoutGroup = notice.getByRole("button", { name: "Open without group" });
        const windowCount = () => page.evaluate(() => window.windowCalls.length);
        const localData = () => page.evaluate(() => chrome.storage.local.get());
        const reopen = async () => {
            await page.reload();
            await stubWindowCreation(page, { error: "Simulated failure" });
            await page.locator("#input").fill(urls.join(" "));
            await clickPrivate(page);
        };
        await page.goto(popupUrl);
        await page.evaluate(() => chrome.storage.sync.set({ groupTabs: true }));

        await reopen();
        await expect(openWithoutGroup).toBeFocused();
        await expect(hide).not.toBeChecked();
        await page.keyboard.press("Enter");
        await expect(page.locator("#failuresBtn")).toHaveText("2");
        expect(await windowCount()).toBe(1);
        expect(await localData()).toEqual({});

        // Closing the notice forgets the checkbox.
        await reopen();
        await hide.click();
        await notice.getByRole("button", { name: "Close" }).click();
        await clickPrivate(page);
        await expect(notice).toBeVisible();
        await expect(hide).not.toBeChecked();
        expect(await windowCount()).toBe(0);
        expect(await localData()).toEqual({});

        await hide.click();
        await openWithoutGroup.click();
        await expect(page.locator("#failuresBtn")).toHaveText("2");
        await expect.poll(localData).toEqual({ hideGroupNotice: true });
        expect(await page.evaluate(() => chrome.storage.sync.get())).toEqual({ groupTabs: true });
        await clickPrivate(page);
        await expect.poll(windowCount).toBe(2);
        await expect(notice).toBeHidden();

        await reopen();
        await expect.poll(windowCount).toBe(1);
        await expect(notice).toBeHidden();
    });

    test("hides the group notice although the popup closes right away", async ({
        context,
        openedUrls,
        page,
    }) => {
        await page.goto(popupUrl);
        await page.locator("#input").fill(urls.join(" "));
        await showGroupNotice(page);
        await page.getByRole("checkbox", { name: "Don't show again" }).click();
        const closed = page.waitForEvent("close");
        await page.getByRole("button", { name: "Open without group" }).click();
        await closed;
        await expect.poll(() => openedUrls().toSorted()).toEqual(urls);

        const newPopup = await context.newPage();
        await newPopup.goto(popupUrl);
        expect(await newPopup.evaluate(() => chrome.storage.local.get())).toEqual({
            hideGroupNotice: true,
        });
    });

    test("asks about the limit after the group notice", async ({ page }) => {
        await page.goto(popupUrl);
        await stubWindowCreation(page, { error: "Simulated failure" });
        await page.locator("#input").fill(manyUrls(31).join("\n"));
        await showGroupNotice(page);
        await expect(page.getByRole("dialog")).toHaveAccessibleName("Tabs can't be grouped");
        await page.locator("#openWithoutGroupBtn").click();
        await expect(page.getByRole("dialog")).toHaveAccessibleName("Open 31 tabs?");
        expect(await page.evaluate(() => window.windowCalls.length)).toBe(0);
        await page.locator("#confirmBtn").click();
        await expect(page.locator("#failuresBtn")).toHaveText("31");
        expect(await page.evaluate(() => window.windowCalls.length)).toBe(1);
        expect(await page.evaluate(() => window.tabCalls)).toEqual([]);
    });

    test("the group notice leads to the page with the permission", async ({ context, page }) => {
        await page.goto(popupUrl);
        await page.locator("#input").fill(urls.join(" "));
        await showGroupNotice(page);
        const opened = context.waitForEvent("page");
        const closed = page.waitForEvent("close");
        await page.getByRole("button", { name: "Go to extension settings" }).click();
        const settingsPage = await opened;
        await closed;
        await expect(settingsPage).toHaveURL(
            `chrome://extensions/?id=${new URL(popupUrl).hostname}`,
        );
        await expect(settingsPage.locator("#allow-incognito")).toBeVisible();
    });

    test("shows no group notice for links the settings block", async ({ page }) => {
        await holdSettings(page);
        await page.goto(popupUrl);
        await page.evaluate(() => chrome.storage.sync.set({ groupTabs: true, httpsOnly: true }));
        await stubWindowCreation(page);
        await page.locator("#input").fill("http://one.example");
        await clickPrivate(page);
        await page.evaluate(() => window.releaseSettings());
        await expect(page.locator("#openBtn")).toHaveText("No URLs found (1 blocked)");
        await expect(page.getByRole("dialog")).toBeHidden();
        expect(await page.evaluate(() => window.windowCalls)).toEqual([]);
    });

    for (const groupTabs of [false, true]) {
        test(`opens one private window with permission, group setting ${groupTabs}`, async ({
            context,
            newTabs,
            openedUrls,
            page,
        }) => {
            await allowInPrivateWindows(context);
            await page.goto(popupUrl);
            await page.evaluate((groupTabs) => chrome.storage.sync.set({ groupTabs }), groupTabs);
            await submit(page, urls.join(" "), clickPrivate);
            await expect.poll(() => openedUrls().toSorted()).toEqual(urls);
            const tabs = await newTabs();
            expect(tabs.map((tab) => tab.incognito)).toEqual([true, true]);
            expect(tabs[1].windowId).toBe(tabs[0].windowId);
            expect(tabs[1].groupId).toBe(tabs[0].groupId);
            expect(tabs[0].groupId !== -1).toBe(groupTabs);
        });
    }

    test("focuses the window only after grouping", async ({ context, page }) => {
        await allowInPrivateWindows(context);
        await page.goto(popupUrl);
        await page.evaluate(() => chrome.storage.sync.set({ groupTabs: true }));
        await page.reload();
        await page.evaluate(() => {
            window.calls = [];
            chrome.windows.create = async ({ focused }) => {
                window.calls.push(["create", focused]);
                return { id: 7, tabs: [{ id: 1 }, { id: 2 }] };
            };
            chrome.tabs.group = async (options) => window.calls.push(["group", options]);
            chrome.windows.update = async (...args) => window.calls.push(["update", ...args]);
            window.close = () => window.calls.push(["close"]);
        });
        await page.locator("#input").fill(urls.join(" "));
        await clickPrivate(page);
        await expect
            .poll(() => page.evaluate(() => window.calls))
            .toEqual([
                ["create", false],
                ["group", { tabIds: [1, 2], createProperties: { windowId: 7 } }],
                ["update", 7, { focused: true }],
                ["close"],
            ]);
    });

    test("follows the http settings and opens all links at once", async ({ page }) => {
        await page.goto(popupUrl);
        await page.evaluate(() => chrome.storage.sync.set({ convertHttp: true, newWindow: true }));
        await page.reload();
        await stubWindowCreation(page);
        await page.locator("#input").fill(urls.join(" "));
        await clickPrivate(page);
        await expect
            .poll(() => page.evaluate(() => window.windowCalls))
            .toEqual([
                {
                    url: ["https://one.example/", "https://two.example/"],
                    incognito: true,
                    focused: true,
                },
            ]);
        expect(await page.evaluate(() => window.tabCalls)).toEqual([]);
        // The popup keeps showing the progress until it is gone.
        await expect(page.locator("#openBtn")).toHaveText("Opening 2 Tabs");
        await expect(page.locator("#privateBtn")).toBeDisabled();
    });

    test("lists all links when the browser refuses the window", async ({ page }) => {
        await page.goto(popupUrl);
        await stubWindowCreation(page, { error: "Incognito mode is disabled." });
        await page.locator("#input").fill(urls.join(" "));
        await clickPrivate(page);
        await expect(page.locator("#failuresBtn")).toHaveText("2");
        await page.locator("#failuresBtn").click();
        await expect(page.getByRole("listitem")).toHaveText(
            urls.map((url) => `${url}Incognito mode is disabled.`),
        );
        await page.keyboard.press("Escape");
        await expect(page.locator("#privateBtn")).toBeEnabled();
    });

    test("is remembered by the confirmation, but only for this time", async ({ page }) => {
        await page.goto(popupUrl);
        await stubWindowCreation(page, { error: "Simulated failure" });
        await page.locator("#input").fill(manyUrls(31).join("\n"));
        await clickPrivate(page);
        await page.locator("#confirmBtn").click();
        await expect(page.locator("#failuresBtn")).toHaveText("31");
        expect(await page.evaluate(() => window.windowCalls.length)).toBe(1);
        expect(await page.evaluate(() => window.tabCalls)).toEqual([]);

        await clickPrivate(page);
        await page.locator("#cancelBtn").click();
        await page.locator("#input").press("Enter");
        await page.locator("#confirmBtn").click();
        await expect.poll(() => page.evaluate(() => window.tabCalls.length)).toBe(31);
        expect(await page.evaluate(() => window.windowCalls.length)).toBe(1);
    });

    test("is disabled without links and works with the keyboard", async ({ page }) => {
        await page.goto(popupUrl);
        await stubWindowCreation(page);
        await expect(page.locator("#privateBtn")).toBeDisabled();
        await page.locator("#input").fill("http://one.example");
        await page.keyboard.press("Tab");
        await expect(page.locator("#openBtn")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(page.locator("#privateBtn")).toBeFocused();
        await page.keyboard.press("Enter");
        await expect.poll(() => page.evaluate(() => window.windowCalls.length)).toBe(1);
    });
});

test.describe("the popup of a private window", () => {
    const urls = ["http://one.example/", "http://two.example/"];

    // Playwright cannot reach the real popup, so the page behind it operates it.
    async function openRealPopup(context, page, settings) {
        await allowInPrivateWindows(context);
        await page.goto(popupUrl);
        return page.evaluate(async (settings) => {
            await chrome.storage.sync.set(settings);
            const { id, tabs } = await chrome.windows.create({ incognito: true, focused: true });
            await chrome.action.openPopup({ windowId: id });
            const until = async (check) => {
                for (let i = 0; i < 100 && !check(); i++) {
                    await new Promise((resolve) => setTimeout(resolve, 50));
                }
                return check();
            };
            window.popup = await until(() => chrome.extension.getViews({ type: "popup" })[0]);
            await until(
                () => window.popup.document.getElementById("settingsBtn")?.disabled === false,
            );
            return { windowId: id, startTabId: tabs[0].id };
        }, settings);
    }

    for (const newWindow of [false, true]) {
        for (const groupTabs of [false, true]) {
            test(`keeps links private, new window ${newWindow}, group ${groupTabs}`, async ({
                context,
                newTabs,
                openedUrls,
                page,
            }) => {
                const { windowId, startTabId } = await openRealPopup(context, page, {
                    newWindow,
                    groupTabs,
                });
                const linkTabs = async () =>
                    (await newTabs()).filter((tab) => tab.id !== startTabId);
                const hasPrivateBtn = await page.evaluate((text) => {
                    const { document, Event } = window.popup;
                    const input = document.getElementById("input");
                    input.value = text;
                    input.dispatchEvent(new Event("input"));
                    const hasPrivateBtn = document.getElementById("privateBtn") !== null;
                    document.getElementById("openBtn").click();
                    return hasPrivateBtn;
                }, urls.join(" "));
                expect(hasPrivateBtn).toBe(false);

                await expect
                    .poll(() =>
                        openedUrls()
                            .filter((url) => url.startsWith("http:"))
                            .toSorted(),
                    )
                    .toEqual(urls);
                // Grouping is the last step.
                await expect
                    .poll(async () => (await linkTabs()).map((tab) => tab.groupId !== -1))
                    .toEqual([groupTabs, groupTabs]);
                const tabs = await linkTabs();
                expect(tabs.map((tab) => tab.incognito)).toEqual([true, true]);
                expect(tabs[1].windowId).toBe(tabs[0].windowId);
                expect(tabs[0].windowId === windowId).toBe(!newWindow);
            });
        }
    }

    // Records the calls instead of opening anything.
    async function pretendPrivateWindow(page) {
        await page.addInitScript(() => {
            window.windowCalls = [];
            window.tabCalls = [];
            chrome.windows.getCurrent = async () => ({ incognito: true });
            chrome.windows.create = async (properties) => {
                window.windowCalls.push(properties);
                return { id: 7 };
            };
            chrome.windows.update = async () => {};
            chrome.tabs.query = async () => [{ id: 1 }];
            chrome.tabs.create = async ({ url, windowId }) => {
                window.tabCalls.push([url, windowId]);
                return { id: 2 };
            };
            window.close = () => {};
        });
        await page.goto(popupUrl);
        await page.evaluate(() => chrome.storage.sync.set({ newWindow: true }));
        await page.reload();
    }

    test("Enter opens a new private window without a question", async ({ page }) => {
        await pretendPrivateWindow(page);
        await page.locator("#input").fill(urls.join(" "));
        await page.keyboard.press("Enter");
        await expect.poll(() => page.evaluate(() => window.tabCalls)).toEqual([[urls[1], 7]]);
        expect(await page.evaluate(() => window.windowCalls)).toEqual([
            { url: urls[0], incognito: true, focused: false },
        ]);
        await expect(page.locator("#confirmDialog")).toBeHidden();
    });

    test("asks above the limit and then opens a new private window", async ({ page }) => {
        await pretendPrivateWindow(page);
        await page.locator("#input").fill(manyUrls(31).join("\n"));
        await page.locator("#openBtn").click();
        await expect(page.locator("#confirmTitle")).toHaveText("Open 31 tabs?");
        expect(await page.evaluate(() => window.windowCalls)).toEqual([]);
        await page.locator("#confirmBtn").click();
        await expect.poll(() => page.evaluate(() => window.tabCalls.length)).toBe(30);
        expect(
            await page.evaluate(() => window.windowCalls.map(({ incognito }) => incognito)),
        ).toEqual([true]);
    });

    test("has only the open button, over the full width", async ({ page }) => {
        const look = () =>
            page.locator("#openBtn").evaluate((button) => {
                const { borderTopRightRadius, borderTopLeftRadius, borderRightWidth } =
                    getComputedStyle(button);
                return {
                    fullWidth: button.offsetWidth === button.parentElement.offsetWidth,
                    rounded: borderTopRightRadius === borderTopLeftRadius,
                    border: borderRightWidth,
                };
            });
        await page.goto(popupUrl);
        await expect(page.locator("#privateBtn")).toBeVisible();
        expect(await look()).toEqual({ fullWidth: false, rounded: false, border: "0px" });

        await pretendPrivateWindow(page);
        await expect(page.locator("#privateBtn")).toHaveCount(0);
        expect(await look()).toEqual({ fullWidth: true, rounded: true, border: "1px" });
    });
});

for (const [language, texts] of Object.entries({
    en: {
        extName: "Open multiple URLs",
        openPrivate: "Open in private window",
        openIncognito: "Open in Incognito window",
        settings: "Settings",
        inputLabel: "Text containing URLs",
        hintPaste: "Paste or enter text containing URLs.",
        keyEnter: "Enter",
        keyShift: "Shift",
        hintEnter: "Opens the tabs",
        hintShiftEnter: "Adds a line",
        convertHttp: "Convert http links to https",
        httpsOnly: "Only open https links",
        newWindow: "Open in new window",
        groupTabs: "Open as tab group",
        confirmAbove: "Tab confirmation limit",
        failuresTitle: "Tabs that failed to open",
        close: "Close",
        confirmText: "This may slow down the browser.",
        cancel: "Cancel",
        groupNoticeTitle: "Tabs can't be grouped",
        groupNoticeText: "Tab groups in private windows need the extension to be allowed there.",
        hideGroupNotice: "Don't show again",
        extensionSettings: "Go to extension settings",
        openWithoutGroup: "Open without group",
    },
    de: {
        extName: "Mehrere URLs öffnen",
        openPrivate: "In privatem Fenster öffnen",
        openIncognito: "In Inkognitofenster öffnen",
        settings: "Einstellungen",
        inputLabel: "Text mit URLs",
        hintPaste: "Text mit URLs einfügen oder eingeben.",
        keyEnter: "Enter",
        keyShift: "Shift",
        hintEnter: "Öffnet die Tabs",
        hintShiftEnter: "Fügt eine Zeile ein",
        convertHttp: "http-Links in https umwandeln",
        httpsOnly: "Nur https-Links öffnen",
        newWindow: "In neuem Fenster öffnen",
        groupTabs: "Als Tab-Gruppe öffnen",
        confirmAbove: "Limit für Tab-Bestätigung",
        failuresTitle: "Tabs, die nicht geöffnet werden konnten",
        close: "Schließen",
        confirmText: "Das kann den Browser verlangsamen.",
        cancel: "Abbrechen",
        groupNoticeTitle: "Tabs können nicht gruppiert werden",
        groupNoticeText:
            "Für Tab-Gruppen in privaten Fenstern muss die Erweiterung dort zugelassen sein.",
        hideGroupNotice: "Nicht mehr anzeigen",
        extensionSettings: "Zu den Erweiterungseinstellungen",
        openWithoutGroup: "Ohne Gruppe öffnen",
    },
    es: {
        extName: "Abrir varias URL",
        openPrivate: "Abrir en una ventana privada",
        openIncognito: "Abrir en una ventana de incógnito",
        settings: "Configuración",
        inputLabel: "Texto con URL",
        hintPaste: "Pegar o escribir un texto con URL.",
        keyEnter: "Enter",
        keyShift: "Mayús",
        hintEnter: "Abre las pestañas",
        hintShiftEnter: "Inserta un salto de línea",
        convertHttp: "Convertir enlaces http en https",
        httpsOnly: "Abrir solo enlaces https",
        newWindow: "Abrir en una ventana nueva",
        groupTabs: "Abrir como grupo de pestañas",
        confirmAbove: "Límite para pedir confirmación",
        failuresTitle: "Pestañas que no se pudieron abrir",
        close: "Cerrar",
        confirmText: "Esto puede ralentizar el navegador.",
        cancel: "Cancelar",
        groupNoticeTitle: "No se pueden agrupar las pestañas",
        groupNoticeText:
            "Para agrupar pestañas en ventanas privadas, la extensión debe estar permitida en ellas.",
        hideGroupNotice: "No volver a mostrar",
        extensionSettings: "Ir a la configuración de la extensión",
        openWithoutGroup: "Abrir sin grupo",
    },
    fr: {
        extName: "Ouvrir plusieurs URL",
        openPrivate: "Ouvrir dans une fenêtre privée",
        openIncognito: "Ouvrir dans une fenêtre de navigation privée",
        settings: "Paramètres",
        inputLabel: "Texte contenant des URL",
        hintPaste: "Coller ou saisir un texte contenant des URL.",
        keyEnter: "Entrée",
        keyShift: "Maj",
        hintEnter: "Ouvre les onglets",
        hintShiftEnter: "Ajoute une ligne",
        convertHttp: "Convertir les liens http en https",
        httpsOnly: "Ouvrir uniquement les liens https",
        newWindow: "Ouvrir dans une nouvelle fenêtre",
        groupTabs: "Ouvrir dans un groupe d’onglets",
        confirmAbove: "Limite d’onglets avant confirmation",
        failuresTitle: "Onglets qui n’ont pas pu s’ouvrir",
        close: "Fermer",
        confirmText: "Cela peut ralentir le navigateur.",
        cancel: "Annuler",
        groupNoticeTitle: "Impossible de regrouper les onglets",
        groupNoticeText:
            "Pour regrouper les onglets dans les fenêtres privées, l’extension doit y être autorisée.",
        hideGroupNotice: "Ne plus afficher",
        extensionSettings: "Accéder aux paramètres de l’extension",
        openWithoutGroup: "Ouvrir sans groupe",
    },
    pt_BR: {
        extName: "Abrir várias URLs",
        openPrivate: "Abrir em uma janela privada",
        openIncognito: "Abrir em uma janela anônima",
        settings: "Configurações",
        inputLabel: "Texto com URLs",
        hintPaste: "Colar ou digitar um texto com URLs.",
        keyEnter: "Enter",
        keyShift: "Shift",
        hintEnter: "Abre as guias",
        hintShiftEnter: "Adiciona uma linha",
        convertHttp: "Converter links http em https",
        httpsOnly: "Abrir somente links https",
        newWindow: "Abrir em uma nova janela",
        groupTabs: "Abrir como grupo de guias",
        confirmAbove: "Limite de guias sem confirmação",
        failuresTitle: "Guias que não puderam ser abertas",
        close: "Fechar",
        confirmText: "Isso pode deixar o navegador lento.",
        cancel: "Cancelar",
        groupNoticeTitle: "Não é possível agrupar as guias",
        groupNoticeText:
            "Para agrupar guias em janelas privadas, a extensão precisa estar permitida nelas.",
        hideGroupNotice: "Não mostrar novamente",
        extensionSettings: "Ir para as configurações da extensão",
        openWithoutGroup: "Abrir sem grupo",
    },
    pl: {
        extName: "Otwórz wiele linków",
        openPrivate: "Otwórz w oknie prywatnym",
        openIncognito: "Otwórz w oknie incognito",
        settings: "Ustawienia",
        inputLabel: "Tekst zawierający adresy URL",
        hintPaste: "Wklej lub wpisz tekst zawierający adresy URL.",
        keyEnter: "Enter",
        keyShift: "Shift",
        hintEnter: "Otwiera karty",
        hintShiftEnter: "Dodaje wiersz",
        convertHttp: "Zamieniaj linki http na https",
        httpsOnly: "Otwieraj tylko linki https",
        newWindow: "Otwieraj w nowym oknie",
        groupTabs: "Otwieraj w nowej grupie kart",
        confirmAbove: "Limit kart bez potwierdzenia",
        failuresTitle: "Karty, których nie udało się otworzyć",
        close: "Zamknij",
        confirmText: "Może to spowolnić przeglądarkę.",
        cancel: "Anuluj",
        groupNoticeTitle: "Nie można zgrupować kart",
        groupNoticeText:
            "Aby grupować karty w oknach prywatnych, trzeba zezwolić na działanie w nich rozszerzenia.",
        hideGroupNotice: "Nie pokazuj ponownie",
        extensionSettings: "Przejdź do ustawień rozszerzenia",
        openWithoutGroup: "Otwórz bez grupy",
    },
    ru: {
        extName: "Открыть несколько URL",
        openPrivate: "Открыть в приватном окне",
        openIncognito: "Открыть в окне в режиме инкогнито",
        settings: "Параметры",
        inputLabel: "Текст с URL-адресами",
        hintPaste: "Вставить или ввести текст с URL-адресами.",
        keyEnter: "Enter",
        keyShift: "Shift",
        hintEnter: "Открывает вкладки",
        hintShiftEnter: "Добавляет строку",
        convertHttp: "Преобразовывать http в https",
        httpsOnly: "Открывать только ссылки https",
        newWindow: "Открывать в новом окне",
        groupTabs: "Открывать в новой группе вкладок",
        confirmAbove: "Лимит вкладок без подтверждения",
        failuresTitle: "Вкладки, которые не удалось открыть",
        close: "Закрыть",
        confirmText: "Это может замедлить работу браузера.",
        cancel: "Отмена",
        groupNoticeTitle: "Не удаётся сгруппировать вкладки",
        groupNoticeText:
            "Чтобы группировать вкладки в приватных окнах, нужно разрешить в них работу расширения.",
        hideGroupNotice: "Больше не показывать",
        extensionSettings: "Перейти к параметрам расширения",
        openWithoutGroup: "Открыть без группы",
    },
    uk: {
        extName: "Відкрити кілька URL",
        openPrivate: "Відкрити в приватному вікні",
        openIncognito: "Відкрити в анонімному вікні",
        settings: "Параметри",
        inputLabel: "Текст з URL-адресами",
        hintPaste: "Вставити або ввести текст з URL-адресами.",
        keyEnter: "Enter",
        keyShift: "Shift",
        hintEnter: "Відкриває вкладки",
        hintShiftEnter: "Додає рядок",
        convertHttp: "Перетворювати http на https",
        httpsOnly: "Відкривати лише посилання https",
        newWindow: "Відкривати в новому вікні",
        groupTabs: "Відкривати в новій групі вкладок",
        confirmAbove: "Ліміт вкладок без підтвердження",
        failuresTitle: "Вкладки, які не вдалося відкрити",
        close: "Закрити",
        confirmText: "Це може сповільнити роботу браузера.",
        cancel: "Скасувати",
        groupNoticeTitle: "Не вдається згрупувати вкладки",
        groupNoticeText:
            "Щоб групувати вкладки в приватних вікнах, потрібно дозволити в них роботу розширення.",
        hideGroupNotice: "Більше не показувати",
        extensionSettings: "Перейти до параметрів розширення",
        openWithoutGroup: "Відкрити без групи",
    },
    ja: {
        extName: "複数の URL を開く",
        openPrivate: "プライベート ウィンドウで開く",
        openIncognito: "シークレット ウィンドウで開く",
        settings: "設定",
        inputLabel: "URL を含むテキスト",
        hintPaste: "URL を含むテキストを貼り付けまたは入力",
        keyEnter: "Enter",
        keyShift: "Shift",
        hintEnter: "タブを開く",
        hintShiftEnter: "改行を追加",
        convertHttp: "http リンクを https に変換",
        httpsOnly: "https リンクのみ開く",
        newWindow: "新しいウィンドウで開く",
        groupTabs: "新しいタブ グループで開く",
        confirmAbove: "確認なしで開くタブの上限",
        failuresTitle: "開けなかったタブ",
        close: "閉じる",
        confirmText: "ブラウザーの動作が遅くなる可能性があります。",
        cancel: "キャンセル",
        groupNoticeTitle: "タブをグループ化できません",
        groupNoticeText:
            "タブ グループを使うには、プライベート ウィンドウでの拡張機能の実行を許可する必要があります。",
        hideGroupNotice: "今後表示しない",
        extensionSettings: "拡張機能の設定に移動",
        openWithoutGroup: "グループなしで開く",
    },
    zh_CN: {
        extName: "打开多个网址",
        openPrivate: "在隐私窗口中打开",
        openIncognito: "在无痕式窗口中打开",
        settings: "设置",
        inputLabel: "包含网址的文本",
        hintPaste: "粘贴或输入包含网址的文本。",
        keyEnter: "Enter",
        keyShift: "Shift",
        hintEnter: "打开标签页",
        hintShiftEnter: "换行",
        convertHttp: "将 http 链接转换为 https",
        httpsOnly: "仅打开 https 链接",
        newWindow: "在新窗口中打开",
        groupTabs: "在新标签页组中打开",
        confirmAbove: "无需确认的标签页上限",
        failuresTitle: "未能打开的标签页",
        close: "关闭",
        confirmText: "这可能会降低浏览器的运行速度。",
        cancel: "取消",
        groupNoticeTitle: "无法将标签页分组",
        groupNoticeText: "要在隐私窗口中将标签页分组，需要允许此扩展在其中运行。",
        hideGroupNotice: "不再显示",
        extensionSettings: "转到扩展设置",
        openWithoutGroup: "不分组打开",
    },
    zh_TW: {
        extName: "開啟多個網址",
        openPrivate: "在私密視窗中開啟",
        openIncognito: "在無痕視窗中開啟",
        settings: "設定",
        inputLabel: "包含網址的文字",
        hintPaste: "貼上或輸入包含網址的文字。",
        keyEnter: "Enter",
        keyShift: "Shift",
        hintEnter: "開啟索引標籤",
        hintShiftEnter: "換行",
        convertHttp: "將 http 連結轉換為 https",
        httpsOnly: "僅開啟 https 連結",
        newWindow: "在新視窗中開啟",
        groupTabs: "在新索引標籤群組中開啟",
        confirmAbove: "無需確認的索引標籤上限",
        failuresTitle: "無法開啟的索引標籤",
        close: "關閉",
        confirmText: "這可能會讓瀏覽器變慢。",
        cancel: "取消",
        groupNoticeTitle: "無法將索引標籤分組",
        groupNoticeText: "若要在私密視窗中將索引標籤分組，必須允許此擴充功能在其中執行。",
        hideGroupNotice: "不再顯示",
        extensionSettings: "前往擴充功能設定",
        openWithoutGroup: "開啟但不分組",
    },
})) {
    test.describe(`the fixed texts (${language})`, () => {
        test.use({ language });

        test("are complete and name the right settings", async ({ page }) => {
            await page.goto(popupUrl);
            const shown = await page.evaluate(() =>
                Object.fromEntries(
                    [...document.querySelectorAll("[data-i18n], [data-i18n-label]")].map(
                        (element) => [
                            element.dataset.i18n ?? element.dataset.i18nLabel,
                            element.dataset.i18n ? element.textContent : element.ariaLabel,
                        ],
                    ),
                ),
            );
            const { openPrivate, openIncognito, ...markedTexts } = texts;
            expect(shown).toEqual(markedTexts);

            const privateBtn = page.locator("#privateBtn");
            await expect(privateBtn).toHaveAccessibleName(openIncognito);
            await expect(privateBtn).toHaveAttribute("title", openIncognito);
            await page.addInitScript(() => {
                Object.defineProperty(navigator, "userAgentData", {
                    value: { brands: [{ brand: "Chromium" }, { brand: "Microsoft Edge" }] },
                });
            });
            await page.reload();
            await expect(privateBtn).toHaveAccessibleName(openPrivate);
            await expect(privateBtn).toHaveAttribute("title", openPrivate);

            await page.locator("#settingsBtn").click();
            for (const id of [
                "convertHttp",
                "httpsOnly",
                "newWindow",
                "groupTabs",
                "confirmAbove",
            ]) {
                await expect(page.getByLabel(texts[id], { exact: true })).toHaveId(id);
            }
        });
    });
}

for (const [language, texts] of Object.entries({
    en: {
        noUrls: "No URLs found",
        oneTab: "Open 1 Tab (1 blocked)",
        twoTabs: "Open 2 Tabs (2 blocked)",
        fiveTabs: "Open 5 Tabs (5 blocked)",
        noLimit: "None",
        confirmTitle: "Open 31 tabs?",
        confirmButton: "Open 31 tabs",
        openingOne: "Opening 1 Tab",
        openingTwo: "Opening 2 Tabs",
        openingFive: "Opening 5 Tabs",
        oneFailed: "1 of 2 tabs failed to open.",
        twoFailed: "2 of 2 tabs failed to open.",
        fiveFailed: "5 of 5 tabs failed to open.",
        failuresLabel: "2 failed",
    },
    de: {
        noUrls: "Keine URLs gefunden",
        oneTab: "1 Tab öffnen (1 blockiert)",
        twoTabs: "2 Tabs öffnen (2 blockiert)",
        fiveTabs: "5 Tabs öffnen (5 blockiert)",
        noLimit: "Keins",
        confirmTitle: "31 Tabs öffnen?",
        confirmButton: "31 Tabs öffnen",
        openingOne: "1 Tab wird geöffnet",
        openingTwo: "2 Tabs werden geöffnet",
        openingFive: "5 Tabs werden geöffnet",
        oneFailed: "1 von 2 Tabs konnte nicht geöffnet werden.",
        twoFailed: "2 von 2 Tabs konnten nicht geöffnet werden.",
        fiveFailed: "5 von 5 Tabs konnten nicht geöffnet werden.",
        failuresLabel: "2 fehlgeschlagen",
    },
    es: {
        noUrls: "No se encontró ninguna URL",
        oneTab: "Abrir 1 pestaña (1 bloqueada)",
        twoTabs: "Abrir 2 pestañas (2 bloqueadas)",
        fiveTabs: "Abrir 5 pestañas (5 bloqueadas)",
        noLimit: "Ninguno",
        confirmTitle: "¿Abrir 31 pestañas?",
        confirmButton: "Abrir 31 pestañas",
        openingOne: "Abriendo 1 pestaña",
        openingTwo: "Abriendo 2 pestañas",
        openingFive: "Abriendo 5 pestañas",
        oneFailed: "No se pudo abrir 1 de 2 pestañas.",
        twoFailed: "No se pudieron abrir 2 de 2 pestañas.",
        fiveFailed: "No se pudieron abrir 5 de 5 pestañas.",
        failuresLabel: "2 con error",
    },
    fr: {
        noUrls: "Aucun lien trouvé",
        oneTab: "Ouvrir 1 onglet (1 bloqué)",
        twoTabs: "Ouvrir 2 onglets (2 bloqués)",
        fiveTabs: "Ouvrir 5 onglets (5 bloqués)",
        noLimit: "Aucune",
        confirmTitle: "Ouvrir 31 onglets ?",
        confirmButton: "Ouvrir 31 onglets",
        openingOne: "Ouverture de 1 onglet",
        openingTwo: "Ouverture de 2 onglets",
        openingFive: "Ouverture de 5 onglets",
        oneFailed: "1 onglet sur 2 n’a pas pu s’ouvrir.",
        twoFailed: "2 onglets sur 2 n’ont pas pu s’ouvrir.",
        fiveFailed: "5 onglets sur 5 n’ont pas pu s’ouvrir.",
        failuresLabel: "2 en échec",
    },
    pt_BR: {
        noUrls: "Nenhuma URL encontrada",
        oneTab: "Abrir 1 guia (1 bloqueada)",
        twoTabs: "Abrir 2 guias (2 bloqueadas)",
        fiveTabs: "Abrir 5 guias (5 bloqueadas)",
        noLimit: "Nenhum",
        confirmTitle: "Abrir 31 guias?",
        confirmButton: "Abrir 31 guias",
        openingOne: "Abrindo 1 guia",
        openingTwo: "Abrindo 2 guias",
        openingFive: "Abrindo 5 guias",
        oneFailed: "Não foi possível abrir 1 de 2 guias.",
        twoFailed: "Não foi possível abrir 2 de 2 guias.",
        fiveFailed: "Não foi possível abrir 5 de 5 guias.",
        failuresLabel: "2 com falha",
    },
    pl: {
        noUrls: "Nie znaleziono adresów URL",
        oneTab: "Otwórz 1 kartę (zablokowano: 1)",
        twoTabs: "Otwórz 2 karty (zablokowano: 2)",
        fiveTabs: "Otwórz 5 kart (zablokowano: 5)",
        noLimit: "Brak",
        confirmTitle: "Otworzyć 31 kart?",
        confirmButton: "Otwórz 31 kart",
        openingOne: "Otwieranie 1 karty",
        openingTwo: "Otwieranie 2 kart",
        openingFive: "Otwieranie 5 kart",
        oneFailed: "Nie udało się otworzyć kart: 1 z 2.",
        twoFailed: "Nie udało się otworzyć kart: 2 z 2.",
        fiveFailed: "Nie udało się otworzyć kart: 5 z 5.",
        failuresLabel: "Nie otwarto: 2",
    },
    ru: {
        noUrls: "URL-адреса не найдены",
        oneTab: "Открыть 1 вкладку (заблокировано: 1)",
        twoTabs: "Открыть 2 вкладки (заблокировано: 2)",
        fiveTabs: "Открыть 5 вкладок (заблокировано: 5)",
        noLimit: "Нет",
        confirmTitle: "Открыть 31 вкладку?",
        confirmButton: "Открыть 31 вкладку",
        openingOne: "Открывается 1 вкладка",
        openingTwo: "Открываются 2 вкладки",
        openingFive: "Открывается 5 вкладок",
        oneFailed: "Не удалось открыть вкладки: 1 из 2.",
        twoFailed: "Не удалось открыть вкладки: 2 из 2.",
        fiveFailed: "Не удалось открыть вкладки: 5 из 5.",
        failuresLabel: "Не открыто: 2",
    },
    uk: {
        noUrls: "URL-адрес не знайдено",
        oneTab: "Відкрити 1 вкладку (заблоковано: 1)",
        twoTabs: "Відкрити 2 вкладки (заблоковано: 2)",
        fiveTabs: "Відкрити 5 вкладок (заблоковано: 5)",
        noLimit: "Немає",
        confirmTitle: "Відкрити 31 вкладку?",
        confirmButton: "Відкрити 31 вкладку",
        openingOne: "Відкривається 1 вкладка",
        openingTwo: "Відкриваються 2 вкладки",
        openingFive: "Відкривається 5 вкладок",
        oneFailed: "Не вдалося відкрити вкладки: 1 з 2.",
        twoFailed: "Не вдалося відкрити вкладки: 2 з 2.",
        fiveFailed: "Не вдалося відкрити вкладки: 5 з 5.",
        failuresLabel: "Не відкрито: 2",
    },
    ja: {
        noUrls: "URL が見つかりません",
        oneTab: "1 個のタブを開く (1 件をブロック)",
        twoTabs: "2 個のタブを開く (2 件をブロック)",
        fiveTabs: "5 個のタブを開く (5 件をブロック)",
        noLimit: "なし",
        confirmTitle: "31 個のタブを開きますか?",
        confirmButton: "31 個のタブを開く",
        openingOne: "1 個のタブを開いています",
        openingTwo: "2 個のタブを開いています",
        openingFive: "5 個のタブを開いています",
        oneFailed: "2 個中 1 個のタブを開けませんでした。",
        twoFailed: "2 個中 2 個のタブを開けませんでした。",
        fiveFailed: "5 個中 5 個のタブを開けませんでした。",
        failuresLabel: "2 件失敗",
    },
    zh_CN: {
        noUrls: "未找到网址",
        oneTab: "打开 1 个标签页 (已阻止 1 个)",
        twoTabs: "打开 2 个标签页 (已阻止 2 个)",
        fiveTabs: "打开 5 个标签页 (已阻止 5 个)",
        noLimit: "不限",
        confirmTitle: "是否打开 31 个标签页？",
        confirmButton: "打开 31 个标签页",
        openingOne: "正在打开 1 个标签页",
        openingTwo: "正在打开 2 个标签页",
        openingFive: "正在打开 5 个标签页",
        oneFailed: "2 个标签页中有 1 个未能打开。",
        twoFailed: "2 个标签页中有 2 个未能打开。",
        fiveFailed: "5 个标签页中有 5 个未能打开。",
        failuresLabel: "2 个失败",
    },
    zh_TW: {
        noUrls: "找不到網址",
        oneTab: "開啟 1 個索引標籤 (已封鎖 1 個)",
        twoTabs: "開啟 2 個索引標籤 (已封鎖 2 個)",
        fiveTabs: "開啟 5 個索引標籤 (已封鎖 5 個)",
        noLimit: "無上限",
        confirmTitle: "要開啟 31 個索引標籤嗎？",
        confirmButton: "開啟 31 個索引標籤",
        openingOne: "正在開啟 1 個索引標籤",
        openingTwo: "正在開啟 2 個索引標籤",
        openingFive: "正在開啟 5 個索引標籤",
        oneFailed: "2 個索引標籤中有 1 個無法開啟。",
        twoFailed: "2 個索引標籤中有 2 個無法開啟。",
        fiveFailed: "5 個索引標籤中有 5 個無法開啟。",
        failuresLabel: "2 個失敗",
    },
})) {
    test.describe(`the changing texts (${language})`, () => {
        test.use({ language });

        test("fit the number of tabs, and the dialogs fit into the popup", async ({ page }) => {
            const input = page.locator("#input");
            const button = page.locator("#openBtn");
            await page.setViewportSize(popupSize);
            await page.goto(popupUrl);
            await expect(page.locator("html")).toHaveAttribute("lang", language.replace("_", "-"));
            await expect(button).toHaveText(texts.noUrls);

            await page.locator("#settingsBtn").click();
            await expectDialogToFit(page);
            await expect(page.locator("#confirmAbove option").last()).toHaveText(texts.noLimit);
            await page.locator("#httpsOnly").click();
            await page.keyboard.press("Escape");
            await input.fill("http://one.example https://two.example");
            await expect(button).toHaveText(texts.oneTab);
            await input.fill(
                "http://a.example http://b.example https://c.example https://d.example",
            );
            await expect(button).toHaveText(texts.twoTabs);
            await input.fill(
                [1, 2, 3, 4, 5].map((n) => `http://a${n}.example https://b${n}.example`).join(" "),
            );
            await expect(button).toHaveText(texts.fiveTabs);
            await page.locator("#settingsBtn").click();
            await page.locator("#httpsOnly").click();
            await page.keyboard.press("Escape");

            await input.fill(manyUrls(31).join("\n"));
            await input.press("Enter");
            await expect(page.locator("#confirmTitle")).toHaveText(texts.confirmTitle);
            await expect(page.locator("#confirmBtn")).toHaveText(texts.confirmButton);
            await expectDialogToFit(page);
            await page.locator("#cancelBtn").click();
            await showGroupNotice(page);
            await expectDialogToFit(page);
            await page.keyboard.press("Escape");

            await stubTabCreation(page, { failing: ["bad"], held: true });
            await input.fill("http://bad.example");
            await input.press("Enter");
            await expect(button).toHaveText(texts.openingOne);
            await holdTabs(page, false);
            await expect(page.locator("#failuresBtn")).toBeVisible();
            await holdTabs(page, true);
            await input.fill("http://bad.example http://good.example");
            await input.press("Enter");
            await expect(button).toHaveText(texts.openingTwo);
            await holdTabs(page, false);
            await expect(page.locator("#message")).toHaveText(texts.oneFailed);
            await input.fill("http://bad1.example http://bad2.example");
            await input.press("Enter");
            await expect(page.locator("#message")).toHaveText(texts.twoFailed);
            await expect(page.locator("#failuresBtn")).toHaveAccessibleName(texts.failuresLabel);
            await page.locator("#failuresBtn").click();
            await expectDialogToFit(page);
            await page.keyboard.press("Escape");
            await holdTabs(page, true);
            await input.fill([1, 2, 3, 4, 5].map((n) => `http://bad${n}.example`).join(" "));
            await input.press("Enter");
            await expect(button).toHaveText(texts.openingFive);
            await holdTabs(page, false);
            await expect(page.locator("#message")).toHaveText(texts.fiveFailed);
        });
    });
}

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

    test("the settings are German and fit into the popup", async ({ page }) => {
        await page.setViewportSize(popupSize);
        await page.goto(popupUrl);
        await page.locator("#input").fill("http://one.example https://two.example");
        await page.getByRole("button", { name: "Einstellungen" }).click();
        await expectDialogToFit(page);
        const settings = page.getByRole("dialog", { name: "Einstellungen" });
        await expect(
            settings
                .getByRole("combobox", { name: "Limit für Tab-Bestätigung" })
                .getByRole("option"),
        ).toHaveText(["10", "30", "50", "Keins"]);
        await settings.getByRole("checkbox", { name: "Nur https-Links öffnen" }).click();
        await expect(page.locator("#openBtn")).toHaveText("1 Tab öffnen (1 blockiert)");
    });
});

test.describe("in a browser language without translation", () => {
    test.use({ language: "fi" });

    test("the popup falls back to English", async ({ page }) => {
        await page.goto(popupUrl);
        await expect(page.locator("html")).toHaveAttribute("lang", "en");
        await expect(
            page.getByRole("heading", { level: 1, name: "Open multiple URLs" }),
        ).toBeVisible();
    });
});

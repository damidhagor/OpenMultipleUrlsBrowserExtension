/**
 * Opens each URL in its own background tab, one after another.
 * With `newWindow`, the tabs open in a new window, which gets the focus if no tab failed.
 * It is private if the current window is, so links never leave private browsing.
 * @param {string[]} urls
 * @param {{newWindow: boolean, groupTabs: boolean}} settings
 * @returns {Promise<{url: string, error: string}[]>} the URLs that failed to open
 */
export async function openInTabs(urls, { newWindow, groupTabs }) {
    const failures = [];
    const tabIds = [];
    const { incognito } = await chrome.windows.getCurrent();
    let windowId;
    for (const url of urls) {
        try {
            if (newWindow && windowId === undefined) {
                // Focusing the window already would close the popup and stop this script.
                windowId = (await chrome.windows.create({ url, incognito, focused: false })).id;
                const [tab] = await chrome.tabs.query({ windowId });
                tabIds.push(tab.id);
            } else {
                const tab = await chrome.tabs.create({ url, windowId, active: false });
                tabIds.push(tab.id);
            }
        } catch (error) {
            failures.push({ url, error: errorText(error) });
        }
    }

    if (groupTabs && tabIds.length > 0) {
        await group(tabIds, windowId);
    }
    if (windowId !== undefined && failures.length === 0) {
        await chrome.windows.update(windowId, { focused: true });
    }
    return failures;
}

/**
 * Opens all URLs in one new private window, which gets the focus.
 * Without the user's permission for private windows the extension cannot see that window,
 * so its tabs stay ungrouped and the URLs only fail together.
 * @param {string[]} urls
 * @param {{groupTabs: boolean}} settings
 * @returns {Promise<{url: string, error: string}[]>} the URLs that failed to open
 */
export async function openInPrivateWindow(urls, { groupTabs }) {
    const grouping = groupTabs && (await chrome.extension.isAllowedIncognitoAccess());
    let created;
    try {
        // Focusing the window closes the popup and stops this script, so grouping comes first.
        created = await chrome.windows.create({ url: urls, incognito: true, focused: !grouping });
    } catch (error) {
        return urls.map((url) => ({ url, error: errorText(error) }));
    }

    if (grouping) {
        const tabIds = created.tabs.map((tab) => tab.id);
        await group(tabIds, created.id);
        await chrome.windows.update(created.id, { focused: true });
    }
    return [];
}

async function group(tabIds, windowId) {
    const createProperties = windowId === undefined ? undefined : { windowId };
    try {
        await chrome.tabs.group({ tabIds, createProperties });
    } catch {
        // For example, a tab was closed in the meantime. The links are open, so nothing is lost.
    }
}

function errorText(error) {
    return error instanceof Error ? error.message : String(error);
}

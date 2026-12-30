export const DEFAULT_SETTINGS = {
    convertHttp: false,
    httpsOnly: false,
    newWindow: false,
    groupTabs: false,
    // 0 never asks.
    confirmAbove: 30,
};

/**
 * Returns the saved settings, with defaults for those the user never changed.
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export function loadSettings() {
    return chrome.storage.sync.get(DEFAULT_SETTINGS);
}

/**
 * Saves the changed settings; settings missing from `changes` keep their saved value.
 * @param {Partial<typeof DEFAULT_SETTINGS>} changes
 * @returns {Promise<void>}
 */
export function saveSettings(changes) {
    return chrome.storage.sync.set(changes);
}

/**
 * Returns whether the user hid the notice about tab groups in private windows.
 * Unlike the settings this is not synced, because the permission it is about is not either.
 * @returns {Promise<boolean>}
 */
export async function loadHideGroupNotice() {
    return (await chrome.storage.local.get({ hideGroupNotice: false })).hideGroupNotice;
}

/**
 * Hides the notice about tab groups in private windows on this device from now on.
 * @returns {Promise<void>}
 */
export function saveHideGroupNotice() {
    return chrome.storage.local.set({ hideGroupNotice: true });
}

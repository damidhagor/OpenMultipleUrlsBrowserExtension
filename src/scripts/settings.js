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

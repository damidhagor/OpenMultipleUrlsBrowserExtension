// The browser picks the language from _locales; each messages.json names its own locale,
// which can differ from the browser's language when the extension falls back to English.
const locale = chrome.i18n.getMessage("locale");
const pluralRules = new Intl.PluralRules(locale);

/**
 * Returns the localized text for a key, with $1, $2, … replaced by the substitutions.
 * @param {string} key
 * @param {...(string|number)} substitutions
 * @returns {string}
 */
export function getLocalizedText(key, ...substitutions) {
    return chrome.i18n.getMessage(key, substitutions.map(String));
}

/**
 * Like `getLocalizedText`, for texts with a count as $1:
 * chrome.i18n has no plural forms, so each such text has one key per plural category.
 * @param {string} key
 * @param {number} count
 * @param {...(string|number)} substitutions
 * @returns {string}
 */
export function getLocalizedPluralText(key, count, ...substitutions) {
    return getLocalizedText(`${key}_${pluralRules.select(count)}`, count, ...substitutions);
}

/**
 * Fills the elements marked with `data-i18n` (text) and `data-i18n-label` (aria-label).
 */
export function localizePage() {
    document.documentElement.lang = locale;
    for (const element of document.querySelectorAll("[data-i18n]")) {
        element.textContent = getLocalizedText(element.dataset.i18n);
    }
    for (const element of document.querySelectorAll("[data-i18n-label]")) {
        element.setAttribute("aria-label", getLocalizedText(element.dataset.i18nLabel));
    }
}

/**
 * Extracts all URLs from a text and normalises them.
 * @param {string} text
 * @returns {string[]}
 */
export function getUrlsFromText(text) {
    const urlCleanRegExp = /[^A-Za-z0-9\-._~:\/?#,@!$&'()*+\s;=%]+/gm;
    const urlRegExp = /(https?|ftp):\/\/(-\.)?([^\s/?\.#-]+\.?)+(\/[^\s]*)?$/gm;

    const matched = text.replace(urlCleanRegExp, "\n").match(urlRegExp);

    const result = [];
    for (const match of matched ?? []) {
        try {
            result.push(new URL(match).href);
        } catch {
            // not a valid URL, skip it
        }
    }

    return result;
}

// The lookbehind rejects schemes inside longer words (`xhttps://`);
// a comma followed by a scheme separates two URLs.
const URL_PATTERN =
    /(?<![\p{L}\p{N}+.-])https?:\/\/(?:[\p{L}\p{M}\p{N}\-._~:/?#[\]@!$&'()*+;=%]|,(?!https?:\/\/))+/giu;

const TRAILING_PUNCTUATION = ".,:;!?'*";

// A closing bracket belongs to the URL only if the URL also contains the opening one.
const BRACKET_PAIRS = { ")": "(", "]": "[" };

/**
 * Extracts all http and https URLs from a text, normalised and without duplicates.
 * @param {string} text
 * @returns {string[]}
 */
export function getUrlsFromText(text) {
    const result = new Set();
    for (const [match] of text.matchAll(URL_PATTERN)) {
        try {
            result.add(new URL(trimTrailing(match)).href);
        } catch {
            // not a valid URL, skip it
        }
    }

    return [...result];
}

function trimTrailing(url) {
    const counts = { "(": 0, ")": 0, "[": 0, "]": 0 };
    for (const char of url) {
        if (char in counts) {
            counts[char]++;
        }
    }

    let end = url.length;
    while (end > 0) {
        const last = url[end - 1];
        const open = BRACKET_PAIRS[last];
        if (open !== undefined && counts[open] < counts[last]) {
            counts[last]--;
        } else if (!TRAILING_PUNCTUATION.includes(last)) {
            break;
        }
        end--;
    }

    return url.slice(0, end);
}

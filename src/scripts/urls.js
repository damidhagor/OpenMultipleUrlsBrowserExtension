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
    let end = url.length;
    while (end > 0) {
        const last = url[end - 1];
        const open = BRACKET_PAIRS[last];
        const trailing =
            TRAILING_PUNCTUATION.includes(last) ||
            (open !== undefined &&
                count(url, open, end) < count(url, last, end));
        if (!trailing) {
            break;
        }
        end--;
    }

    return url.slice(0, end);
}

function count(text, char, end) {
    let n = 0;
    for (let i = 0; i < end; i++) {
        if (text[i] === char) {
            n++;
        }
    }
    return n;
}

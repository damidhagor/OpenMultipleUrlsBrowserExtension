// The lookbehinds reject schemes inside longer words (`xhttps://`)
// and `www.` inside other addresses (`ftp://www.`, `me@www.`);
// a comma followed by the start of another URL separates two URLs.
const URL_PATTERN =
    /(?:(?<![\p{L}\p{N}+.-])https?:\/\/|(?<![\p{L}\p{N}+.\-_/\\@])www\.(?=[\p{L}\p{N}]))(?:[\p{L}\p{M}\p{N}\-._~:/?#[\]@!$&'()*+;=%]|,(?!https?:\/\/|www\.))+/giu;

const TRAILING_PUNCTUATION = ".,:;!?'*";

// A closing bracket belongs to the URL only if the URL also contains the opening one.
const BRACKET_PAIRS = { ")": "(", "]": "[" };

/**
 * Extracts all http and https URLs from a text, normalised and without duplicates.
 * Links that start with `www.` get https as their scheme.
 * @param {string} text
 * @returns {string[]}
 */
export function getUrlsFromText(text) {
    const result = new Set();
    for (const [match] of text.matchAll(URL_PATTERN)) {
        try {
            const url = trimTrailing(match);
            result.add(new URL(/^www\./i.test(url) ? `https://${url}` : url).href);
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

/**
 * Applies the settings for http links to URLs from `getUrlsFromText`.
 * Converting comes first, so converted URLs are not blocked.
 * @param {string[]} urls
 * @param {{convertHttp: boolean, httpsOnly: boolean}} settings
 * @returns {{urls: string[], blockedCount: number}}
 */
export function applyHttpSettings(urls, { convertHttp, httpsOnly }) {
    const converted = convertHttp ? [...new Set(urls.map(convertToHttps))] : urls;
    const allowed = httpsOnly ? converted.filter((url) => url.startsWith("https:")) : converted;
    return { urls: allowed, blockedCount: converted.length - allowed.length };
}

function convertToHttps(href) {
    const url = new URL(href);
    url.protocol = "https:";
    return url.href;
}

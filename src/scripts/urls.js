// Letters of scripts that are written without spaces between words, and of Korean,
// which attaches endings to words: a link can directly touch such text on both sides.
// Their punctuation (`。`) is excluded, except for the dot inside names (`・`).
const UNSPACED = String.raw`(?!(?!・)\p{P})[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]`;

// Rejects schemes inside longer words (`xhttps://`)
// and `www.` inside other addresses (`ftp://www.`, `me@www.`).
const START = String.raw`(?:(?<!(?!${UNSPACED})[\p{L}\p{N}+.\-])https?:\/\/(?=\S)|(?<!(?!${UNSPACED})[\p{L}\p{N}+.\-_\/\\@])www\.(?=[\p{L}\p{N}]))`;

// A comma followed by the start of another URL separates two URLs.
const HOST_CHAR = String.raw`(?!${UNSPACED})[\p{L}\p{M}\p{N}\-._~:[\]@!$&'()*+;=%]|,(?!https?:\/\/|www\.)`;

// Unspaced text after a link and unspaced text in a link look the same.
// It belongs to the link where a part of the URL starts with it (`https://日本語.jp`,
// `/wiki/日本語`, `?q=日本語`), and ends the link after other characters (`/a日本語`).
const HOST_TEXT = `(?<=[/.]|${UNSPACED})${UNSPACED}`;

// Japanese words such as "to" or "from" that continue the sentence after a link.
// Other words can start with the same letters (`となり`), but then more Hiragana follows.
const PARTICLE = String.raw`を|(?:から|まで|[にへとのはがもで])(?!\p{sc=Hiragana})`;

const PATH_TEXT = String.raw`(?<=[/=&#+:_@\-]|(?:_|${UNSPACED})\(|${UNSPACED}[a-z0-9]*)(?!(?<=\/)(?:${PARTICLE}))${UNSPACED}`;

const URL_PATTERN = new RegExp(
    `${START}(?:${HOST_CHAR}|${HOST_TEXT})*(?:[/?#](?:[/?#]|${HOST_CHAR}|${PATH_TEXT})*)?`,
    "giu",
);

const TRAILING_PUNCTUATION = ".,:;!?'*([";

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
        const isUnpairedBracket = counts[BRACKET_PAIRS[last]] < counts[last];
        if (!isUnpairedBracket && !TRAILING_PUNCTUATION.includes(last)) {
            break;
        }
        if (last in counts) {
            counts[last]--;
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

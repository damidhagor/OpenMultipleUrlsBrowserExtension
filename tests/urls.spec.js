import { readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { applyHttpSettings, getUrlsFromText } from "../src/scripts/urls.js";

test.describe("getUrlsFromText finds", () => {
    test("nothing in empty text", () => {
        expect(getUrlsFromText("")).toEqual([]);
    });

    test("nothing in text without URLs", () => {
        expect(getUrlsFromText("just some words\nand more\n   \t ")).toEqual([]);
    });

    test("one URL per line, in input order", () => {
        const text = "https://one.example\nhttp://two.example\nhttps://three.example";
        expect(getUrlsFromText(text)).toEqual([
            "https://one.example/",
            "http://two.example/",
            "https://three.example/",
        ]);
    });

    test("URLs separated by Windows or old Mac line endings", () => {
        expect(
            getUrlsFromText("https://one.example\r\nhttps://two.example\rhttps://three.example"),
        ).toEqual(["https://one.example/", "https://two.example/", "https://three.example/"]);
    });

    test("a URL after text on the same line", () => {
        expect(getUrlsFromText("see https://example.com\nurl:https://example.org")).toEqual([
            "https://example.com/",
            "https://example.org/",
        ]);
    });

    test("several URLs on one line", () => {
        expect(
            getUrlsFromText(
                "a https://one.example b https://two.example\thttps://three.example\u00a0https://four.example",
            ),
        ).toEqual([
            "https://one.example/",
            "https://two.example/",
            "https://three.example/",
            "https://four.example/",
        ]);
    });

    test("URLs separated by commas", () => {
        expect(getUrlsFromText("https://one.example,https://two.example/a,b")).toEqual([
            "https://one.example/",
            "https://two.example/a,b",
        ]);
    });

    test("links without a scheme that start with www", () => {
        const text = "See www.one.example, (WWW.Two.example/a?b=1#c) or www.three.example:8080.";
        expect(getUrlsFromText(text)).toEqual([
            "https://www.one.example/",
            "https://www.two.example/a?b=1#c",
            "https://www.three.example:8080/",
        ]);
    });

    test("a www link whose name starts with a digit", () => {
        expect(getUrlsFromText("www.1.example")).toEqual(["https://www.1.example/"]);
    });

    test("links that start with www next to other URLs", () => {
        expect(
            getUrlsFromText("https://one.example,www.two.example,www.three.example/a,b"),
        ).toEqual([
            "https://one.example/",
            "https://www.two.example/",
            "https://www.three.example/a,b",
        ]);
    });

    // A comma can also belong to a URL; lists without spaces are the more common case.
    test("a new URL after every comma that is followed by a scheme or www", () => {
        expect(
            getUrlsFromText(
                "https://a.example/?sites=www.b.example,www.c.example,http://d.example,HTTPS://e.example,WWW.f.example",
            ),
        ).toEqual([
            "https://a.example/?sites=www.b.example",
            "https://www.c.example/",
            "http://d.example/",
            "https://e.example/",
            "https://www.f.example/",
        ]);
    });

    test("commas that are not followed by another URL as part of it", () => {
        const url = "https://example.com/a,b?c=1,2,ftp://x,awww.example,www";
        expect(getUrlsFromText(url)).toEqual([url]);
    });

    test("www inside a URL as part of it", () => {
        const url = "https://web.example/save/www.example.com?next=www.other.example";
        expect(getUrlsFromText(url)).toEqual([url]);
    });

    test("a www link and the same https URL once, but the http URL separately", () => {
        expect(
            getUrlsFromText("www.example.com https://www.example.com http://www.example.com"),
        ).toEqual(["https://www.example.com/", "http://www.example.com/"]);
    });

    test("URLs with surrounding whitespace", () => {
        expect(getUrlsFromText("   https://example.com   ")).toEqual(["https://example.com/"]);
    });

    test("a query or fragment without a path", () => {
        expect(getUrlsFromText("https://example.com?x=1\nhttps://example.com#top")).toEqual([
            "https://example.com/?x=1",
            "https://example.com/#top",
        ]);
    });

    test("each URL only once, keeping the first occurrence", () => {
        const text = [
            "https://one.example",
            "https://two.example",
            "https://one.example/",
            "https://One.Example:443/",
            "HTTPS://ONE.EXAMPLE",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual(["https://one.example/", "https://two.example/"]);
    });

    test("URLs that differ after normalisation as different URLs", () => {
        const text = [
            "https://example.com/a",
            "https://example.com/a/",
            "https://example.com/A",
            "https://example.com/a#x",
            "https://example.com/a#y",
            "https://example.com/a?",
            "https://example.com/a?q=1",
            "https://example.com/a?Q=1",
            "http://example.com/a",
            "https://www.example.com/a",
            "https://example.com:8443/a",
            "https://user@example.com/a",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([
            "https://example.com/a",
            "https://example.com/a/",
            "https://example.com/A",
            "https://example.com/a#x",
            "https://example.com/a#y",
            "https://example.com/a?q=1",
            "https://example.com/a?Q=1",
            "http://example.com/a",
            "https://www.example.com/a",
            "https://example.com:8443/a",
            "https://user@example.com/a",
        ]);
    });

    test("many URLs quickly", () => {
        const urls = Array.from({ length: 1000 }, (_, i) => `https://e${i}.example/`);
        const start = Date.now();
        expect(getUrlsFromText(urls.join("\n"))).toEqual(urls);
        expect(Date.now() - start).toBeLessThan(1000);
    });

    test("nothing slowly in long input", () => {
        const start = Date.now();
        getUrlsFromText(
            `https://${"a".repeat(50_000)} x ${"https:// ".repeat(10_000)} ${"www. ".repeat(10_000)} https://x.example/${").".repeat(50_000)}`,
        );
        expect(Date.now() - start).toBeLessThan(1000);
    });
});

// Links as they are usually written in each language, touching the text where that is common.
const SENTENCES = {
    en: "The report is at https://example.com/a, the slides are on www.example.org (see also https://example.net/b).",
    de: "Der Bericht für März steht unter https://example.com/a, die Folien auf www.example.org (siehe auch https://example.net/b).",
    es: "¿El informe? Está en https://example.com/a, y la presentación en www.example.org (véase también https://example.net/b).",
    fr: "Le rapport : https://example.com/a, les diapositives sur «\u00a0www.example.org\u00a0» (voir aussi https://example.net/b).",
    pt_BR: "O relatório está em https://example.com/a, a apresentação em www.example.org (veja também https://example.net/b).",
    pl: "Raport znajduje się na https://example.com/a, a slajdy na „www.example.org” (zobacz też https://example.net/b).",
    ru: "Отчёт находится на https://example.com/a, а слайды — на «www.example.org» (см. также https://example.net/b).",
    uk: "Звіт розміщено на https://example.com/a, а слайди — на «www.example.org» (див. також https://example.net/b).",
    ja: "資料はhttps://example.com/aをご覧ください。スライドはwww.example.orgにあります（詳細はhttps://example.net/b）。",
    ko: "보고서는 https://example.com/a에서, 슬라이드는 www.example.org에서 볼 수 있습니다(참고:https://example.net/b).",
    zh_CN: "报告请看https://example.com/a，幻灯片在www.example.org上（另见https://example.net/b）。",
    zh_TW: "報告請見https://example.com/a，投影片在www.example.org上（另見https://example.net/b）。",
};

test.describe("getUrlsFromText finds the links in a sentence in", () => {
    for (const [language, sentence] of Object.entries(SENTENCES)) {
        test(language, () => {
            expect(getUrlsFromText(sentence)).toEqual([
                "https://example.com/a",
                "https://www.example.org/",
                "https://example.net/b",
            ]);
        });
    }

    test("every language of the extension", () => {
        const locales = readdirSync(new URL("../src/_locales", import.meta.url));
        expect(Object.keys(SENTENCES)).toEqual(expect.arrayContaining(locales));
    });
});

test.describe("getUrlsFromText separates links from text without spaces", () => {
    test("in every script that is written like this", () => {
        for (const letter of ["漢", "ひ", "カ", "ー", "한", "ไ", "ລ", "ខ", "မ"]) {
            const text = `${letter}https://example.com/a${letter}www.example.org${letter}`;
            expect(getUrlsFromText(text), letter).toEqual([
                "https://example.com/a",
                "https://www.example.org/",
            ]);
        }
    });

    test("after every part of a URL", () => {
        const urls = [
            "https://example.com",
            "https://example.com:8080",
            "https://example.com/a?b=1",
            "https://example.com?b=1",
            "https://example.com/a#c",
        ];
        for (const url of urls) {
            expect(getUrlsFromText(`看${url}看看`), url).toEqual([new URL(url).href]);
        }
    });

    test("with punctuation or brackets in between", () => {
        for (const text of [
            "https://example.com/a(官网)",
            "https://example.com/a[官网]",
            "(官网https://example.com/a)看",
            "https://example.com/a（官网）",
            "https://example.com/a。看",
            "https://example.com/a、看",
            "https://example.com/a,看",
            "「https://example.com/a」",
        ]) {
            expect(getUrlsFromText(text), text).toEqual(["https://example.com/a"]);
        }
        expect(getUrlsFromText("https://example.com(官网)")).toEqual(["https://example.com/"]);
    });

    test("but keeps it in host names", () => {
        expect(
            getUrlsFromText("见https://日本語.jp/a看 https://www.例え.テスト www.中国.example看"),
        ).toEqual([
            "https://xn--wgv71a119e.jp/a",
            "https://www.xn--r8jz45g.xn--zckzah/",
            "https://www.xn--fiqs8s.example/",
        ]);
    });

    test("but keeps it where a part of the URL starts with it", () => {
        for (const url of [
            "https://ja.example/wiki/日本語",
            "https://ja.example/wiki/第2次世界大戦",
            "https://ja.example/wiki/東京_(曖昧さ回避)",
            "https://ja.example/wiki/東京(駅)",
            "https://ja.example/wiki/Category:日本",
            "https://ja.example/wiki/日本#歴史",
            "https://ja.example/wiki/日本/地理/",
            "https://ja.example/a-日本_語",
            "https://ja.example/s?q=日本+東京&l=日本語",
            "https://ja.example/s?a=1&名=2",
            "https://ja.example/s?q=ひらがな",
            "https://ja.example/s?q=をに",
            "https://ja.example/日本語",
            "https://ja.example/コナミ-真・麻雀/dp/1",
            "https://ja.example/wiki/アルベルト・アインシュタイン",
            "https://ja.example/wiki/佐々木",
            "https://ja.example/wiki/スーパーマリオ",
            "https://ja.example/word/電気-102136",
            "https://ja.example/word/るくらんしぇ電池-1",
            "https://ja.example/wiki/特別:差分/70859249",
            "https://zh.example/w?title=悖论&oldid=1",
            "https://ko.example/@핑크퐁",
            "https://ja.example/wiki/日本語C言語2024年",
            "https://ja.example#歴史",
            "https://ko.example/wiki/한국어",
            "https://th.example/wiki/ไทย",
        ]) {
            expect(getUrlsFromText(`(${url}) x`), url).toEqual([new URL(url).href]);
        }
    });

    test("and ends such a URL at punctuation, spaces and quotes", () => {
        const url = "https://ja.example/wiki/日本語";
        for (const end of [
            "。",
            "、",
            "，",
            "！",
            "？",
            "：",
            "；",
            "」",
            "』",
            "）",
            "】",
            "》",
        ]) {
            expect(getUrlsFromText(`「${url}${end}次`), end).toEqual([new URL(url).href]);
        }
        for (const end of [
            ".",
            ",",
            "!",
            "?",
            ":",
            ";",
            ")",
            "]",
            ">",
            '"',
            " 次",
            "\u3000次",
            "\n次",
        ]) {
            expect(getUrlsFromText(`${url}${end}`), end).toEqual([new URL(url).href]);
        }
    });

    test("and ends a URL with a slash before a Japanese particle", () => {
        for (const url of ["https://example.com/", "https://example.com/a/"]) {
            for (const text of [
                "をご覧",
                "を見る",
                "に変更",
                "へ移動",
                "と比較",
                "の説明",
                "は便利",
                "が公開",
                "も参照",
                "で公開",
                "から変更",
                "まで連絡",
                "にアクセス",
                "に。",
            ]) {
                expect(getUrlsFromText(url + text), text).toEqual([url]);
            }
        }
        expect(getUrlsFromText("https://one.example/からhttps://two.example/に変更")).toEqual([
            "https://one.example/",
            "https://two.example/",
        ]);
    });

    test("but keeps words that start like a Japanese particle", () => {
        for (const word of [
            "となりのトトロ",
            "もののけ姫",
            "のだめカンタービレ",
            "はてな",
            "からあげ",
            "まどか",
        ]) {
            const url = `https://ja.example/wiki/${word}`;
            expect(getUrlsFromText(`${url} x`), word).toEqual([new URL(url).href]);
        }
    });

    // Links and sentences look the same here, so one of them is always wrong.
    test("but cuts these readable URLs too early", () => {
        for (const [url, found] of [
            ["https://ja.example/wiki/2024年", "https://ja.example/wiki/2024"],
            ["https://ja.example/wiki/C言語", "https://ja.example/wiki/C"],
            ["https://ja.example/s?q=2022年", "https://ja.example/s?q=2022"],
            ["https://ja.example/wiki/から揚げ", "https://ja.example/wiki/"],
        ]) {
            expect(getUrlsFromText(url), url).toEqual([found]);
        }
    });

    test("but takes this text as part of the URL", () => {
        for (const text of [
            "https://example.com/查看",
            "https://example.com/a/查看",
            "https://example.com/はこちら",
            "https://example.com/への移行",
            "https://ja.example/wiki/日本語を見て",
        ]) {
            expect(getUrlsFromText(text), text).toEqual([new URL(text).href]);
        }
    });

    test("quickly in long text", () => {
        const start = Date.now();
        getUrlsFromText(
            `${"看https://".repeat(10_000)} https://${"看".repeat(50_000)} https://x.example/a/${"看a".repeat(25_000)} https://x.example/${"(".repeat(50_000)} https://x.example/${"の".repeat(50_000)} https://x.example/看${"a".repeat(50_000)}`,
        );
        expect(Date.now() - start).toBeLessThan(1000);
    });
});

test.describe("getUrlsFromText keeps", () => {
    test("path, query and fragment", () => {
        const text = [
            "https://example.com/a/b?x=1&y=2#top",
            "https://example.com/a@b~c+d=e,f;g!h*i'j$k",
            "https://example.com/s?q=a+b&x=%2F&y=",
            "https://example.com/#/route?x=1",
            "https://example.com/a%20b",
            "https://example.com/r?to=https://other.example/x",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([
            "https://example.com/a/b?x=1&y=2#top",
            "https://example.com/a@b~c+d=e,f;g!h*i'j$k",
            "https://example.com/s?q=a+b&x=%2F&y=",
            "https://example.com/#/route?x=1",
            "https://example.com/a%20b",
            "https://example.com/r?to=https://other.example/x",
        ]);
    });

    test("a host after too many slashes", () => {
        expect(getUrlsFromText("https:///example.com/a")).toEqual(["https://example.com/a"]);
    });

    test("ports, IP addresses, credentials, subdomains and hosts without a TLD", () => {
        const text = [
            "http://localhost:3000/x",
            "http://192.168.0.1/",
            "https://user:pw@example.com/",
            "https://user@example.com/",
            "https://a.b.c.example.co.uk/",
            "http://intranet/",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([
            "http://localhost:3000/x",
            "http://192.168.0.1/",
            "https://user:pw@example.com/",
            "https://user@example.com/",
            "https://a.b.c.example.co.uk/",
            "http://intranet/",
        ]);
    });

    test("hosts with a hyphen, non-ASCII and IPv6 hosts", () => {
        const text = [
            "https://my-site.example",
            "https://xn--caf-dma.example/",
            "https://bücher.de/",
            "http://[::1]:8080/",
            "http://[2001:db8::1]/",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([
            "https://my-site.example/",
            "https://xn--caf-dma.example/",
            "https://xn--bcher-kva.de/",
            "http://[::1]:8080/",
            "http://[2001:db8::1]/",
        ]);
    });

    test("non-ASCII paths", () => {
        expect(
            getUrlsFromText("https://de.wikipedia.org/wiki/Straße https://ru.example/wiki/Мир"),
        ).toEqual([
            "https://de.wikipedia.org/wiki/Stra%C3%9Fe",
            "https://ru.example/wiki/%D0%9C%D0%B8%D1%80",
        ]);
    });

    test("paths with combining characters", () => {
        expect(getUrlsFromText("https://example.com/cafe\u0301/a")).toEqual([
            "https://example.com/cafe%CC%81/a",
        ]);
    });

    test("parentheses that belong to the URL", () => {
        expect(getUrlsFromText("https://en.wikipedia.org/wiki/Foo_(bar)")).toEqual([
            "https://en.wikipedia.org/wiki/Foo_(bar)",
        ]);
    });

    test("very long URLs", () => {
        const url = `https://example.com/${"a".repeat(2000)}`;
        expect(getUrlsFromText(url)).toEqual([url]);
    });
});

test.describe("getUrlsFromText normalises", () => {
    test("host case, default ports and missing paths", () => {
        const text = [
            "https://Example.COM/Path",
            "https://example.com:443/",
            "http://example.com:80/",
            "http://localhost",
            "http://localhost:3000",
            "HTTPS://EXAMPLE.ORG",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([
            "https://example.com/Path",
            "https://example.com/",
            "http://example.com/",
            "http://localhost/",
            "http://localhost:3000/",
            "https://example.org/",
        ]);
    });
});

test.describe("getUrlsFromText strips", () => {
    test("enclosing brackets, quotes and markup", () => {
        const text = [
            "<https://one.example>",
            "[https://two.example]",
            "{https://three.example}",
            '"https://four.example"',
            "\u201chttps://five.example\u201d",
            '<a href="https://six.example/x">link</a>',
            "\u{1F600}https://seven.example\u{1F600}",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([
            "https://one.example/",
            "https://two.example/",
            "https://three.example/",
            "https://four.example/",
            "https://five.example/",
            "https://six.example/x",
            "https://seven.example/",
        ]);
    });

    test("trailing punctuation and enclosing parentheses", () => {
        const text = [
            "see https://one.example.",
            "(https://two.example)",
            "https://three.example,",
            "https://four.example!",
            "https://five.example;",
            "'https://six.example'",
            "https://seven.example?",
            "[x](https://eight.example/a)",
            "(see https://en.wikipedia.org/wiki/Foo_(bar)).",
            "https://nine.example/?",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([
            "https://one.example/",
            "https://two.example/",
            "https://three.example/",
            "https://four.example/",
            "https://five.example/",
            "https://six.example/",
            "https://seven.example/",
            "https://eight.example/a",
            "https://en.wikipedia.org/wiki/Foo_(bar)",
            "https://nine.example/",
        ]);
    });

    test("a trailing colon or full-width period", () => {
        expect(getUrlsFromText("https://one.example:\nhttps://two.example\u3002")).toEqual([
            "https://one.example/",
            "https://two.example/",
        ]);
    });

    test("a colon and Markdown emphasis after a path", () => {
        expect(getUrlsFromText("https://one.example/a: **https://two.example/b**")).toEqual([
            "https://one.example/a",
            "https://two.example/b",
        ]);
    });
});

test.describe("getUrlsFromText ignores", () => {
    test("other schemes and URLs without a scheme", () => {
        const text = [
            "javascript:alert(1)",
            "file:///C:/x.txt",
            "chrome://settings",
            "about:blank",
            "data:text/plain,hi",
            "mailto:a@example.com",
            "ws://example.com/",
            "wss://example.com/",
            "ftps://example.com/",
            "example.com",
            "ftp://example.com/file",
            "ftp://www.example.com/file",
            "xhttps://www.example.com/",
            "//www.example.com/",
            "\\\\www.example.com\\share",
            "mail@www.example.com",
            "awww.example.com",
            "1www.example.com",
            "my-www.example.com",
            "my_www.example.com",
            "a+www.example.com",
            "sub.www.example.com",
            "www",
            "www.",
            "www...",
            "sftp://example.com/x",
            "xhttps://example.com/",
            "1https://example.com/",
            "git+https://example.com/",
            "view-https://example.com/",
            "a.https://example.com/",
            "яhttps://example.com/",
            "яwww.example.com",
            "ftp://看@www.example.com",
            "www./example",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([]);
    });

    test("invalid URLs", () => {
        expect(getUrlsFromText("https://\nhttps://example.com:99999/\nhttp://999.1.1.1/")).toEqual(
            [],
        );
    });
});

test.describe("applyHttpSettings", () => {
    const urls = ["http://one.example/a", "https://two.example/", "http://localhost/"];

    test("changes nothing when both settings are off", () => {
        expect(applyHttpSettings(urls, { convertHttp: false, httpsOnly: false })).toEqual({
            urls,
            blockedCount: 0,
        });
    });

    test("blocks http URLs", () => {
        expect(applyHttpSettings(urls, { convertHttp: false, httpsOnly: true })).toEqual({
            urls: ["https://two.example/"],
            blockedCount: 2,
        });
    });

    test("does not block converted http URLs", () => {
        expect(applyHttpSettings(urls, { convertHttp: true, httpsOnly: true })).toEqual({
            urls: ["https://one.example/a", "https://two.example/", "https://localhost/"],
            blockedCount: 0,
        });
    });

    test("converts http URLs and removes the duplicates this creates", () => {
        expect(
            applyHttpSettings(
                ["http://one.example/a?b=http://c#d", "https://one.example/a?b=http://c#d"],
                { convertHttp: true, httpsOnly: false },
            ),
        ).toEqual({ urls: ["https://one.example/a?b=http://c#d"], blockedCount: 0 });
    });

    test("converts local hosts and keeps explicit ports", () => {
        expect(
            applyHttpSettings(
                ["http://localhost:3000/", "http://127.0.0.1/", "http://one.example:8080/"],
                {
                    convertHttp: true,
                    httpsOnly: false,
                },
            ).urls,
        ).toEqual(["https://localhost:3000/", "https://127.0.0.1/", "https://one.example:8080/"]);
    });
});

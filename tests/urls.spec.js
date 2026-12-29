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
        expect(Date.now() - start).toBeLessThan(100);
    });

    test("nothing slowly in long input", () => {
        const start = Date.now();
        getUrlsFromText(
            `https://${"a".repeat(50_000)} x ${"https:// ".repeat(10_000)} ${"www. ".repeat(10_000)} https://x.example/${").".repeat(50_000)}`,
        );
        expect(Date.now() - start).toBeLessThan(100);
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
        expect(getUrlsFromText("https://de.wikipedia.org/wiki/Straße")).toEqual([
            "https://de.wikipedia.org/wiki/Stra%C3%9Fe",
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

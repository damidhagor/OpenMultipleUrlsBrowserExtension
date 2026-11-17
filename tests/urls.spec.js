import { expect, test } from "@playwright/test";
import { getUrlsFromText } from "../src/scripts/urls.js";

test.describe("getUrlsFromText finds", () => {
    test("nothing in empty text", () => {
        expect(getUrlsFromText("")).toEqual([]);
    });

    test("nothing in text without URLs", () => {
        expect(getUrlsFromText("just some words\nand more\n   \t ")).toEqual(
            [],
        );
    });

    test("one URL per line, in input order", () => {
        const text =
            "https://one.example\nhttp://two.example\nhttps://three.example";
        expect(getUrlsFromText(text)).toEqual([
            "https://one.example/",
            "http://two.example/",
            "https://three.example/",
        ]);
    });

    test("URLs separated by Windows or old Mac line endings", () => {
        expect(
            getUrlsFromText(
                "https://one.example\r\nhttps://two.example\rhttps://three.example",
            ),
        ).toEqual([
            "https://one.example/",
            "https://two.example/",
            "https://three.example/",
        ]);
    });

    test("a URL after text on the same line", () => {
        expect(
            getUrlsFromText("see https://example.com\nurl:https://example.org"),
        ).toEqual(["https://example.com/", "https://example.org/"]);
    });

    test("many URLs quickly", () => {
        const urls = Array.from(
            { length: 1000 },
            (_, i) => `https://e${i}.example/`,
        );
        const start = Date.now();
        expect(getUrlsFromText(urls.join("\n"))).toEqual(urls);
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
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([
            "https://example.com/a/b?x=1&y=2#top",
            "https://example.com/a@b~c+d=e,f;g!h*i'j$k",
            "https://example.com/s?q=a+b&x=%2F&y=",
            "https://example.com/#/route?x=1",
            "https://example.com/a%20b",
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

    test("parentheses that belong to the URL", () => {
        expect(
            getUrlsFromText("https://en.wikipedia.org/wiki/Foo_(bar)"),
        ).toEqual(["https://en.wikipedia.org/wiki/Foo_(bar)"]);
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
            "https://example.com/?",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([
            "https://example.com/Path",
            "https://example.com/",
            "http://example.com/",
            "http://localhost/",
            "http://localhost:3000/",
            "https://example.com/?",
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

    test("a trailing colon or full-width period", () => {
        expect(
            getUrlsFromText("https://one.example:\nhttps://two.example\u3002"),
        ).toEqual(["https://one.example/", "https://two.example/"]);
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
            "www.example.com",
        ].join("\n");
        expect(getUrlsFromText(text)).toEqual([]);
    });

    test("invalid URLs", () => {
        expect(
            getUrlsFromText(
                "https://\nhttps://example.com:99999/\nhttp://999.1.1.1/",
            ),
        ).toEqual([]);
    });
});

test.describe("getUrlsFromText known issues", () => {
    test("finds several URLs on one line", () => {
        // Known issue 1: the regex is anchored to the end of the line.
        test.fail();
        expect(
            getUrlsFromText("a https://one.example b https://two.example"),
        ).toEqual(["https://one.example/", "https://two.example/"]);
    });

    test("finds URLs with surrounding whitespace", () => {
        // Known issue 1.
        test.fail();
        expect(getUrlsFromText("   https://example.com   ")).toEqual([
            "https://example.com/",
        ]);
    });

    test("parses long input without URLs quickly", () => {
        // Known issue 2: the nested quantifier backtracks exponentially.
        test.fail();
        const start = Date.now();
        getUrlsFromText(`https://${"a".repeat(25)} x`);
        expect(Date.now() - start).toBeLessThan(100);
    });

    test("currently returns duplicates", () => {
        // Known issue 4, also after normalisation.
        const text =
            "https://example.com\nhttps://example.com\nhttps://example.com/\nhttps://Example.com";
        expect(getUrlsFromText(text)).toEqual([
            "https://example.com/",
            "https://example.com/",
            "https://example.com/",
            "https://example.com/",
        ]);
    });

    test("currently matches ftp URLs", () => {
        // Known issue 5.
        expect(getUrlsFromText("ftp://example.com/file")).toEqual([
            "ftp://example.com/file",
        ]);
    });

    test("finds hosts with a hyphen", () => {
        // Known issue 11.
        test.fail();
        expect(
            getUrlsFromText(
                "https://my-site.example\nhttps://xn--bcher-kva.de/",
            ),
        ).toEqual(["https://my-site.example/", "https://xn--bcher-kva.de/"]);
    });

    test("drops trailing punctuation and enclosing parentheses", () => {
        // Known issue 12.
        test.fail();
        const text = [
            "see https://one.example.",
            "(https://two.example)",
            "https://three.example,",
            "https://four.example!",
            "https://five.example;",
            "'https://six.example'",
            "https://seven.example?",
            "[x](https://eight.example/a)",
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
        ]);
    });

    test("keeps non-ASCII hosts and paths", () => {
        // Known issue 13.
        test.fail();
        expect(
            getUrlsFromText(
                "https://bücher.de/\nhttps://de.wikipedia.org/wiki/Straße",
            ),
        ).toEqual([
            "https://xn--bcher-kva.de/",
            "https://de.wikipedia.org/wiki/Stra%C3%9Fe",
        ]);
    });

    test("accepts an uppercase scheme", () => {
        // Known issue 14.
        test.fail();
        expect(getUrlsFromText("HTTPS://EXAMPLE.COM")).toEqual([
            "https://example.com/",
        ]);
    });

    test("finds a query or fragment without a path", () => {
        // Known issue 15.
        test.fail();
        expect(
            getUrlsFromText("https://example.com?x=1\nhttps://example.com#top"),
        ).toEqual(["https://example.com/?x=1", "https://example.com/#top"]);
    });

    test("finds IPv6 hosts", () => {
        // Known issue 16.
        test.fail();
        expect(
            getUrlsFromText("http://[::1]:8080/\nhttp://[2001:db8::1]/"),
        ).toEqual(["http://[::1]:8080/", "http://[2001:db8::1]/"]);
    });

    test("does not turn sftp URLs into ftp URLs", () => {
        // Known issue 17.
        test.fail();
        expect(getUrlsFromText("sftp://example.com/x")).toEqual([]);
    });
});

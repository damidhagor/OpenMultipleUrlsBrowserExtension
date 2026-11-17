# Current state

> **Temporary document** for the overhaul.
> It describes the repository as it was when work resumed on 2026-10-19
> (last commit before that: `9da81d7`, 2024-01-06, "Used correct dark theme")
> and tracks the state until the overhaul is finished.
>
> Keep it up to date while working:
> when a change fixes a known issue, remove that issue from the list;
> when it changes the technology, manifest or behaviour, update the matching section.
> Once the overhaul is done, move what is still relevant into `README.md` and `AGENTS.md`
> and delete this file together with `BACKLOG.md`.

## Purpose

A popup where the user enters text containing URLs.
On Enter (without Shift) or a click on **Open Tabs**,
every URL found is opened in its own background tab and the popup closes.

## History

| Date | Milestone |
| --- | --- |
| 2018-07 | Initial project |
| 2019-07 | Opening tabs closes the popup |
| 2021-04 | Design finished, Enter hotkey, README |
| 2021-09 | Ported to TypeScript |
| 2024-01 | Migrated to Manifest V3, single icon for light/dark, Bootstrap 5.3.2 + dark theme |
| 2026-10 | Overhaul: plain HTML/CSS/JS with ES modules, no npm/TypeScript/Bootstrap, files moved to `src/` |

## Technology

| Item | Value |
| --- | --- |
| Manifest | V3, version `1.2`, name "Open multiple URLs" |
| Language | JavaScript (ES modules), loaded directly by the browser; no type checking |
| UI | Own CSS in `src/popup.css`, always dark (`color-scheme: dark`) |
| Build | none; `src/` is the extension root |
| Dependencies | none |
| Lint / format | Biome (npm, run in Docker), see `AGENTS.md` |
| Tests | Playwright (npm, run in Docker): unit tests for `getUrlsFromText`, no end-to-end tests yet |
| CI | none |
| Store listing | none (never published through this repo) |

## Manifest

- `action.default_popup` = `popup.html`; icons 16/32/48/128.
- `incognito: "split"`: separate extension instance in incognito
  (only active if the user enables the extension for incognito).
- No `permissions`, no `host_permissions`, no background service worker, no content scripts.
- Missing optional fields: `homepage_url`, `minimum_chrome_version`, `default_title`,
  i18n (`default_locale`/`_locales`).

## Behaviour (`src/scripts/popup.js`, `src/scripts/urls.js`)

1. On load (module scripts are deferred): grab `#input` and `#openBtn`, attach click handler,
   focus the textarea.
2. Global `keydown`: Enter without Shift triggers `openTabs()`.
3. `getUrlsFromText(text)` (`urls.js`, pure function):
   - replaces every character outside an allowed URL character set with `\n`;
   - extracts matches of `/(https?|ftp):\/\/(-\.)?([^\s/?\.#-]+\.?)+(\/[^\s]*)?$/gm`;
   - normalises each match via `new URL(...).href`, dropping invalid ones.
4. `openTabs()`: for each URL calls `chrome.tabs.create({ url, active: false })`, then `close()`.

## Known issues and observations

Issues 1, 2, 4, 5 and 11–17 are covered by unit tests in `tests/urls.spec.js`
(bugs as expected failures); the others are observed by code reading and unverified.

1. **Regex anchored with `$` (multiline)**:
   a URL only matches if it extends to the end of a line,
   so several URLs on one line separated by spaces yield only the last one
   and a URL followed by trailing spaces is not found at all
   (verified: `a https://one.com b https://two.com` gives only `https://two.com/`).
2. **Regex backtracking risk**: the nested quantifier `([^\s/?\.#-]+\.?)+`
   can backtrack catastrophically on long non-matching input; the popup could hang.
3. **No feedback**: with no URLs found the popup closes silently.
4. **Duplicates**: the same URL listed twice opens two tabs.
5. **`ftp://`** is matched, but Chrome cannot open FTP; such tabs may fail.
6. **Error handling**: `alert(e)` in a popup around a call
   that does not throw synchronously for bad URLs; failures are not surfaced.
7. **Enter key handler** is on `document` and does not `preventDefault`;
   it also fires when the button has focus (harmless today because the popup closes).
8. **No tab-count safety**: pasting hundreds of URLs opens them all at once.
9. README has no screenshots or store-listing text.
10. Accessibility/UX: no label on the textarea, no placeholder or hint,
    no keyboard hint for Shift+Enter.
11. **Hyphen in the host name**: `https://my-site.example` is not found at all.
12. **Trailing punctuation** is kept: `https://example.com.` keeps the period,
    `(https://example.com)` gives `https://example.com)/`,
    likewise for `,`, `!`, `;`, `'` and Markdown links; a trailing `?` drops the URL.
13. **Non-ASCII characters** are cut off: `https://bücher.de/` gives `https://b/`
    and `…/wiki/Straße` gives `…/wiki/Stra`.
14. **Uppercase scheme**: `HTTPS://EXAMPLE.COM` is not found.
15. **Query or fragment without a path**: `https://example.com?x=1` and `https://example.com#top`
    are not found.
16. **IPv6 hosts**: `http://[::1]:8080/` is not found.
17. **Scheme inside a longer scheme**: `sftp://example.com/x` opens `ftp://example.com/x`.

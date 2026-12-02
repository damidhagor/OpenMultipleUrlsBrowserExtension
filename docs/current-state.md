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
If no URL is found, the popup stays open and shows a message.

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
| Tests | Playwright (npm, run in Docker): unit tests for `getUrlsFromText`, end-to-end tests for the popup |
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
2. `keydown` on the textarea: plain Enter (no Shift, Ctrl, Alt or Meta, not while an input method
   is composing) triggers `openTabs()` instead of inserting a line; Shift+Enter inserts a line.
3. `getUrlsFromText(text)` (`urls.js`, pure function):
   - finds every `http` or `https` URL in the text, in any letter case,
     also several per line and with non-ASCII or IPv6 hosts;
   - removes trailing punctuation and unbalanced closing parentheses or brackets,
     and splits URLs separated only by a comma;
   - normalises each URL via `new URL(...).href`, dropping invalid ones;
   - removes URLs that are equal after normalisation, keeping the first.
4. `openTabs()`: if no URL is found, shows "No URLs found." in the message line and returns;
   otherwise for each URL calls `chrome.tabs.create({ url, active: false })`, then `close()`.
5. Message line (`#message`, `role="status"` so screen readers announce it):
   `showMessage(text, kind)` with kind `info` or `error` (error in red; the wording must say so too),
   cleared by `clearMessage()` whenever the input is edited.

## Known issues and observations

Observed by code reading.

1. **Error handling**: `alert(e)` in a popup around a call
   that does not throw synchronously for bad URLs; failures are not surfaced.
2. **No tab-count safety**: pasting hundreds of URLs opens them all at once.
3. **Tab order**: `chrome.tabs.create` is not awaited, so the input order of the tabs
   is likely but not guaranteed; the tests cannot check it without the `tabs` permission.
   Tabs open at the end of the window.
4. README has no screenshots or store-listing text.
5. Accessibility/UX: no label on the textarea, no placeholder or hint,
   no keyboard hint for Shift+Enter.

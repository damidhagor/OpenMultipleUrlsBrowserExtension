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
On Enter (without Shift) or a click on **Open N Tabs** (disabled while no URL is found),
every URL found is opened in its own background tab and the popup closes.
If no URL is found, the button is disabled and Enter does nothing; if some tabs fail to open, the popup stays open and lists them.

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
| Manifest | V3, version `1.0.0`, name "Open multiple URLs" (German: "Mehrere URLs öffnen") |
| Language | JavaScript (ES modules), loaded directly by the browser; no type checking |
| UI | Own CSS in `src/popup.css`, always dark (`color-scheme: dark`) |
| Build | none; `src/` is the extension root |
| Dependencies | none |
| Lint / format | Biome (npm, run in Docker), see `AGENTS.md` |
| Tests | Playwright (npm, run in Docker): unit tests for `getUrlsFromText`, end-to-end tests for the popup |
| CI | GitHub Actions (`.github/workflows/ci.yml`): lint and tests on pull requests and pushes to `master` |
| Dependency updates | Dependabot (`.github/dependabot.yml`): one monthly PR for npm, the `Dockerfile` image and GitHub Actions; active once on `master` |
| Store listing | none (never published through this repo) |

## Manifest

- `action.default_popup` = `popup.html`; icons 16/32/48/128, rendered from `assets/icon.svg`.
- No `incognito` key (default `spanning`): the extension only opens tabs, so it needs no separate incognito instance.
- No `permissions`, no `host_permissions`, no background service worker, no content scripts;
  `tests/manifest.spec.js` guards this.
- Localized in English (default) and German: `default_locale` is `en`,
  name and description come from `_locales/<lang>/messages.json`.
- Deliberately omitted: `minimum_chrome_version`.

## Behaviour (`src/scripts/popup.js`, `src/scripts/urls.js`)

1. On load (module scripts are deferred): grab `#input` and `#openBtn`, attach click handler,
   focus the textarea.
   The textarea has an `aria-label` and a hint explaining Enter and Shift+Enter with keycap-styled `<kbd>` keys.
   The hint is an element referenced by `aria-describedby`, shown only while the textarea is empty (`:placeholder-shown`).
2. `keydown` on the textarea: plain Enter (no Shift, Ctrl, Alt or Meta, not while an input method
   is composing) triggers `openTabs()` instead of inserting a line; Shift+Enter inserts a line.
3. `getUrlsFromText(text)` (`urls.js`, pure function):
   - finds every `http` or `https` URL in the text, in any letter case,
     also several per line and with non-ASCII or IPv6 hosts;
   - removes trailing punctuation and unbalanced closing parentheses or brackets,
     and splits URLs separated only by a comma;
   - normalises each URL via `new URL(...).href`, dropping invalid ones;
   - removes URLs that are equal after normalisation, keeping the first.
4. `updateOpenButton()` (on load and on every input) counts the URLs found:
   the button reads "Open N Tabs" ("Open 1 Tab" for one)
   and, without URLs, reads "No URLs found" and is disabled (grayed out, unclickable).
5. Enter and the button call `requestOpen()`: above `CONFIRM_ABOVE` (30) URLs it shows a modal
   confirmation `<dialog>` ("Open N tabs?", Cancel focused, Escape cancels);
   the limit is soft, confirming opens all.
   Tabs open in the current window at the end of the tab strip (by design).
   `openTabs()` is async and ignores calls while a previous one runs (`opening`).
   If no URL is found it does nothing.
   While it runs (`setBusy()`), the textarea is read-only and grayed,
   and the button is disabled and reads "Opening N Tabs" with a CSS spinner
   (slower with `prefers-reduced-motion`).
   Otherwise it awaits `chrome.tabs.create({ url, active: false })` for each URL in turn,
   so the tab order is guaranteed, and collects failures instead of stopping at the first.
   Without failures it calls `close()` and keeps the busy state until the popup closes;
   otherwise the popup stays open with the input kept,
   leaves the busy state and focuses the textarea if focus was lost.
   A `finally` also leaves the busy state if something unexpected throws.
6. Failure feedback: the header has a fixed-height status slot,
   so showing it never moves the layout.
   On failures a red "N failed" button appears (`#failuresBtn`)
   and a visually hidden `role="status"` text (`#message`) says "N of M tabs failed to open."
   The button opens a modal `<dialog>` with a scrollable list of URL and error text
   (built with `textContent`, wrapped, so any length fits), closed by × or Escape.
   Editing the input or starting another run clears the status (`clearStatus()`).

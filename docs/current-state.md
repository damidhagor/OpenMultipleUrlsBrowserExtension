# Current state

> **Temporary document.** It describes the repository as it was when work resumed on 2026-10-19 (last commit before that: `9da81d7`, 2024-01-06, "Used correct dark theme") and tracks the state until the overhaul is finished.
>
> Keep it up to date while working: when a change fixes a known issue, remove that issue from the list; when it changes the technology, manifest or behaviour, update the matching section; when a decision is made, remove it from the open decisions. Once the overhaul is done, move what is still relevant into `README.md` and `AGENTS.md` and delete this file.

## Purpose

A popup where the user enters text containing URLs. On Enter (without Shift) or a click on **Open Tabs**, every URL found is opened in its own background tab and the popup closes.

## History

| Date | Milestone |
| --- | --- |
| 2018-07 | Initial project |
| 2019-07 | Opening tabs closes the popup |
| 2021-04 | Design finished, Enter hotkey, README |
| 2021-09 | Ported to TypeScript |
| 2024-01 | Migrated to Manifest V3, single icon for light/dark, Bootstrap 5.3.2 + dark theme |

## Technology

| Item | Value |
| --- | --- |
| Manifest | V3, version `1.2`, name "Open multiple URLs" |
| Language | TypeScript 5.3.3 (locked), compiled with `tsc` only |
| Types | `@types/chrome` 0.0.254 |
| UI | Bootstrap 5.3.2 (vendored CSS and bundle JS), `data-bs-theme="dark"` |
| Build | `tsc` -> `extension/scripts/popup.js` (committed to git) |
| Tests / lint / CI | none |
| Store listing | none (never published through this repo) |
| Package scripts | none (`package.json` has only dependencies, no `scripts`, no version) |

## Manifest

- `action.default_popup` = `popup.html`; icons 16/32/48/128.
- `incognito: "split"`: separate extension instance in incognito (only active if the user enables the extension for incognito).
- No `permissions`, no `host_permissions`, no background service worker, no content scripts.
- Missing optional fields: `homepage_url`, `minimum_chrome_version`, `default_title`, i18n (`default_locale`/`_locales`).

## Behaviour (`src/popup.ts`)

1. `DOMContentLoaded`: grab `#input` and `#openBtn`, attach click handler, focus the textarea.
2. Global `keydown`: Enter without Shift triggers `openTabs()`.
3. `getUrlsFromText(text)`:
   - replaces every character outside an allowed URL character set with `\n`;
   - extracts matches of `/(https?|ftp):\/\/(-\.)?([^\s/?\.#-]+\.?)+(\/[^\s]*)?$/gm`;
   - normalises each match via `new URL(...).href`, dropping invalid ones.
4. `openTabs()`: for each URL calls `chrome.tabs.create({ url, active: false })`, then `close()`.

## Known issues and observations

Observed by code reading; not yet verified at runtime (Node was not installed when this was written).

1. **Regex anchored with `$` (multiline)**: a URL only matches if it extends to the end of a line, so several URLs on one line separated by spaces probably yield only the last one.
2. **Regex backtracking risk**: the nested quantifier `([^\s/?\.#-]+\.?)+` can backtrack catastrophically on long non-matching input; the popup could hang.
3. **Dead check**: `if (urls === null)` can never be true; with no URLs found the popup closes silently with no feedback.
4. **Duplicates**: the same URL listed twice opens two tabs.
5. **`ftp://`** is matched, but Chrome cannot open FTP; such tabs may fail.
6. **Error handling**: `alert(e)` in a popup around a call that does not throw synchronously for bad URLs; failures are not surfaced.
7. **Enter key handler** is on `document` and does not `preventDefault`; it also fires when the button has focus (harmless today because the popup closes).
8. **Globals**: module-scope `var` variables, script not an ES module (no `import`/`export`).
9. **Bootstrap JS bundle** is loaded but unused (only CSS is needed); both files are vendored and committed.
10. **No tab-count safety**: pasting hundreds of URLs opens them all at once.
11. **Build output is committed**; easy to forget to rebuild.
12. **`.vscode` is gitignored**, so the build task is not shared.
13. README has no screenshots or store-listing text.
14. Repository name typo ("Mutliple"): a genuine typo that needs fixing (GitHub repo, local folder, references).
15. Accessibility/UX: no label on the textarea, no placeholder or hint, no keyboard hint for Shift+Enter.

## Open decisions (to be discussed step by step)

- Build tooling: stay on plain `tsc`, plain Vite, or an extension framework (e.g. WXT).
- Testing strategy (unit tests for URL parsing, optional end-to-end with a real browser).
- Linting/formatting.
- Supported browsers: Chrome, Edge, and possibly Firefox.
- Private distribution via Chrome Web Store and Edge Add-ons (visibility options, listing assets, privacy disclosures).
- GitHub Actions for CI and release/publish.

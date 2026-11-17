# Backlog

> **Temporary document** for the overhaul, deleted together with `docs/current-state.md`
> when the overhaul is finished (see `AGENTS.md`).

Open decisions and remaining work of the overhaul.
Add items when such work comes up, remove them when done or dropped
(the git history keeps the record).
An entry is not a request: do not start on it unless asked.

## Open decisions (to be discussed step by step)

- Packaging: zip `src/` for the stores (e.g. `Compress-Archive`).
- Store publishing: private distribution via the Chrome Web Store and/or Edge Add-ons
  (which stores, visibility options, listing assets, privacy disclosures).
- CI: GitHub Actions for test and lint (use `biome ci` for the lint step),
  following the CI security rules in `AGENTS.md`.
- Release and publish workflow.
  Open: whether the Chrome Web Store and Edge Add-ons APIs can be used
  without stored long-lived secrets.
  Reference: the workflows in `F:\DiscogsApiClient\.github\workflows`
  (OIDC instead of stored keys, manual publish dispatch).
- Development flow: branching, releases, versioning.

## Work

- Fix and cover the known issues in [docs/current-state.md](docs/current-state.md)
  (URL parsing first).
- End-to-end tests in the Playwright project:
  load `src/` as an unpacked extension in bundled Chromium (persistent context),
  open `popup.html`, enter URLs, and check the opened tabs.
  Branded Chrome 137+ ignores `--load-extension`, so this cannot cover Edge or branded Chrome
  (reported by Playwright docs and web sources, not tried).
- Modernise the extension to current Chrome/Edge extension best practices
  (manifest fields, i18n, accessibility, permissions review).
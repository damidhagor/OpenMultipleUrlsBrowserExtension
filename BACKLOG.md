# Backlog

Broad project ideas, small and urgent items, and long-running todos to revisit once in a while. Add items when such work comes up, remove them when done or dropped (the git history keeps the record). An entry is not a request: do not start on it unless asked.

## Roadmap (to be discussed step by step, no decisions made yet)

- Packaging: zip `src/` for the stores (e.g. `Compress-Archive`).
- Tests without Node locally: a browser test page in `tests/` that imports modules from `src/`. ES modules do not load from `file://` by default, so it needs a local static server (a throwaway Docker container, since Python is not installed on the dev machine) or the browser flag `--allow-file-access-from-files` (worked with Edge headless). CI runners already have Node and Chrome.
- Fix and cover the known issues in [docs/current-state.md](docs/current-state.md) (URL parsing first).
- Implement the unit tests (decided: browser test page, see `AGENTS.md`); first step is splitting the URL parsing into its own module. Later and optional: Playwright end-to-end tests in Docker under `tests/e2e/`. Note that branded Chrome 137+ ignores `--load-extension`, so e2e needs bundled Chromium or Chrome for Testing and cannot cover Edge (reported by Playwright docs and web sources, not tried).
- Modernise the extension to current Chrome/Edge extension best practices (manifest fields, i18n, accessibility, permissions review).
- Decide on supported browsers: Chrome, Edge, possibly Firefox.
- Private publishing to the Chrome Web Store and Edge Add-ons (visibility options, listing assets, privacy disclosures).
- GitHub Actions for CI (test, lint; use `biome ci` for the lint step) and for release/publish, following the CI security rules in `AGENTS.md`. Open: whether the Chrome Web Store and Edge Add-ons APIs can be used without stored long-lived secrets. Reference: the workflows in `F:\DiscogsApiClient\.github\workflows` (OIDC instead of stored keys, manual publish dispatch).

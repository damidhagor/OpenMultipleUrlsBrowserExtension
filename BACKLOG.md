# Backlog

Broad project ideas, small and urgent items, and long-running todos to revisit once in a while. Add items when such work comes up, remove them when done or dropped (the git history keeps the record). An entry is not a request: do not start on it unless asked.

## Roadmap (to be discussed step by step, no decisions made yet)

- Migrate to a plain HTML/CSS/JS extension with no npm, Node, bundler or TypeScript on the dev machine (decided 2026-10-19): ES modules loaded directly by the popup, no build step, the `extension/` folder is what gets loaded and zipped (e.g. `Compress-Archive`). Includes dropping `package.json`, `package-lock.json`, `tsconfig.json`, `node_modules` and the committed build output, and replacing the vendored Bootstrap with own CSS. Still open: type checking (e.g. `// @ts-check` + JSDoc in VS Code, which needs no install; `@types/chrome` is an npm package) and how to run tests without Node locally (e.g. a browser test page loaded from the unpacked extension or a throwaway `python -m http.server`; CI runners already have Node and Chrome).
- Fix and cover the known issues in [docs/current-state.md](docs/current-state.md) (URL parsing first).
- Implement the unit tests (decided: browser test page, see `AGENTS.md`); first step is splitting the URL parsing into its own module. Later and optional: Playwright end-to-end tests in Docker under `tests/e2e/`. Note that branded Chrome 137+ ignores `--load-extension`, so e2e needs bundled Chromium or Chrome for Testing and cannot cover Edge (reported by Playwright docs and web sources, not tried).
- Linting and formatting.
- Modernise the extension to current Chrome/Edge extension best practices (manifest fields, i18n, accessibility, permissions review).
- Decide on supported browsers: Chrome, Edge, possibly Firefox.
- Private publishing to the Chrome Web Store and Edge Add-ons (visibility options, listing assets, privacy disclosures).
- GitHub Actions for CI (test, lint) and for release/publish, following the CI security rules in `AGENTS.md`. Open: whether the Chrome Web Store and Edge Add-ons APIs can be used without stored long-lived secrets. Reference: the workflows in `F:\DiscogsApiClient\.github\workflows` (OIDC instead of stored keys, manual publish dispatch).

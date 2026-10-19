# Backlog

Broad project ideas, small and urgent items, and long-running todos to revisit once in a while. Add items when such work comes up, remove them when done or dropped (the git history keeps the record). An entry is not a request: do not start on it unless asked.

## Roadmap (to be discussed step by step, no decisions made yet)

- Build tooling: stay on plain `tsc`, plain Vite, or an extension framework such as WXT.
- Fix and cover the known issues in [docs/current-state.md](docs/current-state.md) (URL parsing first).
- Automated tests (unit tests for URL parsing, optionally end-to-end in a real browser).
- Linting and formatting.
- Modernise the extension to current Chrome/Edge extension best practices (manifest fields, i18n, accessibility, permissions review).
- Decide on supported browsers: Chrome, Edge, possibly Firefox.
- Private publishing to the Chrome Web Store and Edge Add-ons (visibility options, listing assets, privacy disclosures).
- GitHub Actions for CI (build, test, lint) and for release/publish. Reference: the workflows in `F:\DiscogsApiClient\.github\workflows` (OIDC instead of stored keys, manual publish dispatch).
- Decide whether to keep committing build output (`extension/scripts/popup.js`).
- Install Node.js LTS on the dev machine (`winget install OpenJS.NodeJS.LTS`).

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
  Open: how test results are reported (Playwright reporter, artifacts on failure).
- Release and publish workflow.
  Open: whether the Chrome Web Store and Edge Add-ons APIs can be used
  without stored long-lived secrets.
  Reference: the workflows in `F:\DiscogsApiClient\.github\workflows`
  (OIDC instead of stored keys, manual publish dispatch).
- Development flow: branching, releases, versioning.

### Popup behaviour (after the feedback mechanism exists)

Each point builds on the in-popup feedback; proposals from the first discussion in brackets.

- When the popup closes
  (proposal: close as now when all tabs opened; stay open with the text kept
  when something failed; "no URL found" already stays open).
- Await each `chrome.tabs.create` in turn, so errors can be caught and the order is guaranteed
  (the popup script stops when the popup closes, so close only at the end).
- Many URLs: confirmation, hard limit or nothing
  (proposal: confirm in the popup above a threshold, e.g. 20).
- Tab placement: end of the window or after the current tab
  (proposal: after the current tab, in input order;
  verify that the current tab's index needs no `tabs` permission).
- Optional: live count of found URLs while typing and a matching button label;
  the user would then disable the button while no URL is found.

## Work

- Fix and cover the known issues in [docs/current-state.md](docs/current-state.md).
- Modernise the extension to current Chrome/Edge extension best practices
  (manifest fields, i18n, accessibility, permissions review).

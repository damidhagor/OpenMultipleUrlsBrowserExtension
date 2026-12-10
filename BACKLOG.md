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
  (which stores, visibility options, privacy disclosures,
  listing text and screenshots, which also go into the README).
- Release and publish workflow.
  Open: whether the Chrome Web Store and Edge Add-ons APIs can be used
  without stored long-lived secrets.
  Reference: the workflows in `F:\DiscogsApiClient\.github\workflows`
  (OIDC instead of stored keys, manual publish dispatch).
- Development flow: branching, releases, versioning.
- Automatic dependency updates, e.g. Dependabot or Renovate, for the action SHAs,
  the npm dev dependencies and the Playwright image (tag and digest).
  Open: `@playwright/test`, the CI image and the Docker command in `AGENTS.md`
  must move together (a mismatch fails the tests), so updates need grouping or a custom rule;
  whether the chosen tool updates `container:` images in workflows;
  how often and how updates are reviewed;
  whether workflow dependency lockfiles replace the SHA pins.

## Remaining work

- CI rollout: run the workflow in a draft pull request from `modernization` to `master`;
  on a throwaway branch, check that lint and test failures appear as annotations
  on the right lines and that the `playwright-report` artifact is uploaded.
- GitHub settings once CI is green:
  read-only default workflow permissions, require SHA-pinned actions,
  allow only GitHub-authored actions, and a `master` ruleset requiring the "Lint and test" check.

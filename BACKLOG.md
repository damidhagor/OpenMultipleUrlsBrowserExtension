# Backlog

> **Temporary document** for the overhaul, deleted together with `docs/current-state.md`
> when the overhaul is finished (see `AGENTS.md`).

Open decisions and remaining work of the overhaul.
Add items when such work comes up, remove them when done or dropped
(the git history keeps the record).
An entry is not a request: do not start on it unless asked.

## Open decisions (to be discussed step by step)

- Development flow: branching beyond pull requests into `master`.
- Chrome Web Store: set aside for now; publish there later or not at all.

## Remaining work

- Release workflow, started manually on `master`:
  zip the contents of `src/` from a fresh checkout
  and create a draft GitHub release with the zip and generated notes;
  an agent rewrites the notes, the maintainer publishes, which creates the tag `v<version>`.
  Document it and the versioning rules in `AGENTS.md`
  (`manifest.json` is the only source of the version, semantic versioning from `1.0.0`).
- README with the store listing text, kept in sync with the Edge listing,
  and the GitHub repository's description and topics.
- First Edge release: the Partner Center draft is filled in (Hidden, all markets)
  but holds a temporary package;
  replace it with the zip of the first release, add the logo and submit.
  Make the listing Public once the release is verified.
- Icon before the final release: keep the Bootstrap Icons `box-arrow-up-right` SVG
  (color `#339AF0`) in the repo as the source,
  render the 16/32/48/128 icons and a 300×300 store logo from it,
  and add the Bootstrap Icons MIT license notice.
- Localization for English and German: `default_locale` and `_locales/<lang>/messages.json`
  with `__MSG_…__` placeholders for the manifest name and description and all UI strings,
  so Partner Center detects both languages and each gets its own store listing.

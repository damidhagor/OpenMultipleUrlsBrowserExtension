---
name: release
description: >-
  Prepare and publish a new release of the extension:
  a release pull request with the new version, README updates and release notes,
  then the draft GitHub release from master and the upload to Microsoft Edge Add-ons.
  Use when the user asks to release, publish or ship a new version.
---

# Release

The rules are in `AGENTS.md` ("Releases and publishing", "Git and safety");
this skill is the procedure.
Every step that changes something outside the working tree
(push, pull request, workflow run, release edit) needs the user's approval first.

## 1. Check what goes into the release

- `master` contains every change for the release, and CI passed on its latest commit.
- List the pull requests merged since the last release:
  `gh release list --limit 1` gives the last release,
  `gh pr list --state merged --base master --search "merged:>DATE"` the pull requests after it.
  Without a previous release, everything on `master` goes into the release.
- If nothing user-facing changed, say so and ask whether a release is wanted at all.

## 2. Propose the version and the notes

- Propose the next version from the pull request titles (semantic versioning):
  a breaking change raises MAJOR, a `feat` MINOR, otherwise PATCH.
- Draft the release notes for users: what changed for them, not how.
  Leave out changes that do not reach users (CI, tests, dependencies, docs).
- Ask the user to confirm the version and the notes.

## 3. Release pull request

- Create the branch `release/v<version>` from the latest `master`.
- Set `version` in `src/manifest.json`.
- Update the README where the release changes user-facing behaviour,
  and propose matching changes to the store listing in `assets/<lang>/` (see `AGENTS.md`).
- Run lint and tests with the Docker command from `AGENTS.md`.
- Present the changes and the commit message for review, as for any change.
- After approval: commit, push and open the pull request `chore: release v<version>`;
  its description lists the changes made (version, README), the release notes go only
  into the GitHub release.
  The user merges it.

## 4. Manual smoke test

Ask the user to load the merged `src/` unpacked in branded Edge
and check the popup and opening tabs, as automation cannot cover branded browsers.

## 5. Draft release

- After approval, start the workflow on `master` and follow it:
  `gh workflow run release.yml --ref master`, then `gh run watch`.
- Check the draft `v<version>`: it targets the merge commit of the release pull request
  and holds `open-multiple-urls-<version>.zip`.
- Replace the generated notes with the approved ones:
  `gh release edit v<version> --notes-file <file>`.
- Ask the user to review and publish the draft on GitHub; publishing creates the tag.

## 6. Edge Add-ons

- Download the zip: `gh release download v<version> --pattern "*.zip"`,
  into a temporary folder outside the repository.
- Give the user the zip's path and open Partner Center (link in `AGENTS.md`) in the browser.
  The user signs in and replaces the package.
- After the package upload, compare each language's listing in Partner Center
  with `assets/<lang>/description.txt` and `search-terms.txt`,
  and fill in what differs or is missing.
- If the logo or the screenshots in `assets/` changed since the last release,
  or Partner Center lost them, upload them for each language, one file at a time:
  an upload started while another is running is lost.
  Delete the replaced screenshots after the user's approval.
- Reload each saved listing and check it against the files:
  the description by checksum (retyping loses characters such as non-breaking spaces),
  the search terms and the number of screenshots.
- Check that Availability, Properties and Privacy still fit the release.
  Privacy needs a justification for every permission in `src/manifest.json`;
  a missing one shows as an error only on that page.
  Propose changes to these pages to the user before saving them.
- Propose notes for certification if the reviewers need context
  (for example why a permission is new, or how to test a feature).
- The user submits the extension for review; check that its status is "In review".

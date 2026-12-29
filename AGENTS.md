# AGENTS.md

Guidance for AI coding agents (and humans) working in this repository.
It is not user-facing documentation; it exists so agents work consistently.

**Keep this file up to date.**
Evaluate every mistake, trap, wrong assumption, correction or style choice from the user
for inclusion here.
Present proposed additions to the user; do not commit changes to this file without approval.

## Project

"Open multiple URLs" is a small browser extension:
a popup where the user enters text containing URLs, each of which is opened in its own tab.

## Supported browsers

**Microsoft Edge (primary, the maintainer's browser) and Google Chrome**, from one codebase.
Firefox, Safari and other browsers are out of scope
(no Firefox-specific manifest keys, no compatibility work);
other Chromium browsers may work but are not tested or supported.

## Repository layout

- `src/` is the extension root with everything that ships (manifest, HTML, CSS, JS, icons).
  It is exactly what gets loaded unpacked and zipped for the stores.
  It must contain no third-party code that is not reviewed in the repo.
- `assets/` holds the icon source `icon.svg`, the scripts `render-icons.js`
  and `render-screenshots.js`, the store logo `store-logo.png`,
  Microsoft's unchanged Edge Add-ons badge `edge-add-ons-badge.png` for the README
  (the English PNG from the badge zip linked in
  [Use the Microsoft Edge Add-ons badge](https://learn.microsoft.com/microsoft-edge/extensions/publish/add-ons-badge))
  and one folder per locale with that language's store listing
  (`<lang>/description.txt`, `<lang>/search-terms.txt` with one term per line,
  `<lang>/screenshots/`); it is not shipped.
- `tests/` holds the Playwright specs and `playwright.config.js`.
  Tests live outside `src/`, so they never enter the zip.
- `package.json` and `package-lock.json` at the root are dev tooling only and never shipped.
- `biome.json`, `.editorconfig` and `.gitattributes` configure formatting, linting and line endings.
- `Dockerfile` only names the Playwright image (tag and digest) for lint and tests,
  locally and in CI.
- `.github/workflows/` holds the GitHub Actions workflows;
  `.github/dependabot.yml` configures Dependabot.
- `.claude/skills/` holds agent skills (procedures loaded on demand), such as `release`.

## Extension code

- **Plain HTML/CSS/JS with ES modules, loaded directly by the browser.**
  No build step, bundler, framework or TypeScript, and no runtime dependencies.
- No type checking (no `@ts-check`, no type declaration packages);
  JSDoc comments are fine as documentation.
- Comment only what is not obvious from the code.
  Exported functions always have JSDoc, so editors show it (IntelliSense); private helpers have none.
- Pure logic (URL parsing) lives in its own module without browser API access,
  so it can be unit tested.
- The popup follows the browser's light or dark theme:
  every color that differs between them is a variable in `:root` of `src/popup.css`,
  defined with `light-dark()`; rules use only these variables.
- **User-visible texts live only in `src/_locales/<lang>/messages.json`**,
  never in HTML or JS.
  HTML marks elements with `data-i18n` (text) or `data-i18n-label` (`aria-label`);
  JS uses `getLocalizedText` and `getLocalizedPluralText` from `src/scripts/i18n.js`.
  Texts with a count have one key per plural category that whole numbers use in the language
  (English `_one` and `_other`, Russian `_one`, `_few` and `_many`, Japanese only `_other`).
  Apart from that, every locale has the same keys (`tests/manifest.spec.js`);
  translate new and changed texts into every language in the same change.
  A separate agent reviews each translation before it is committed,
  checking it against dictionaries and the help pages of Edge and Chrome.
- User-facing texts (popup, store listing, `README.md`) are worded impersonally,
  without addressing the user ("can be changed", not "you can change"; in German no "Sie").
- **The icons are rendered from `assets/icon.svg`** by `npm run icons`
  (`src/images/icon*.png` and `assets/store-logo.png`); never edit the PNGs by hand,
  and commit them together with the SVG change.
  The SVG is drawn on a 16-unit grid as filled rectangles on whole coordinates, not strokes
  (Chromium anti-aliases the corners of 1-pixel strokes),
  so every size that is a multiple of 16 renders without anti-aliasing.
- **The store screenshots are rendered from the real popup** by `npm run screenshots`
  (`assets/<lang>/screenshots/`, 1280 × 800);
  render them again and commit them in the same change when the popup's look changes.

## Development environment

- **Node, npm and all dev tools run only in Docker**, in the official Playwright image
  named in `Dockerfile`, of the same version as `@playwright/test`.
  Never install them on the dev machine; no editor/IDE integration.
- The root `package.json` (private) has exactly two dev dependencies pinned to exact versions,
  `@playwright/test` and `@biomejs/biome`, plus `package-lock.json`.
  Adding any other package needs discussion first.
- `node_modules` lives in an anonymous container volume and never reaches the host
  (Docker leaves an empty, gitignored `node_modules` mount folder).
- If Docker is needed and Docker Desktop is not running, the agent may start it itself
  with `docker desktop start` and wait for the engine without asking.
  Run that command detached (in the background):
  started from a normal agent shell command, Docker Desktop stops again when the command ends.

Run lint and tests from the repo root (PowerShell):

```powershell
docker run --rm -v "${PWD}:/work" -v /work/node_modules -w /work `
  -e NPM_CONFIG_UPDATE_NOTIFIER=false (Get-Content Dockerfile | docker build -q -) `
  sh -c "npm ci --ignore-scripts --no-audit --no-fund --loglevel=error && npm run lint && npm test"
```

To apply lint and format fixes, replace `npm run lint && npm test` with `npm run lint -- --write`.
To render the icons, replace it with `npm run icons`.
The store screenshots use the same fonts as Edge on Windows:
Segoe UI, and Yu Gothic UI, Microsoft YaHei UI and Microsoft JhengHei UI
for Japanese, Simplified and Traditional Chinese.
The font files from Windows are mounted read-only and must never be copied into the repo
(the popup uses only the regular weight; mount further weights if that changes):

```powershell
docker run --rm -v "${PWD}:/work" -v /work/node_modules `
  -v "C:\Windows\Fonts\segoeui.ttf:/usr/share/fonts/windows/segoeui.ttf:ro" `
  -v "C:\Windows\Fonts\YuGothM.ttc:/usr/share/fonts/windows/YuGothM.ttc:ro" `
  -v "C:\Windows\Fonts\msyh.ttc:/usr/share/fonts/windows/msyh.ttc:ro" `
  -v "C:\Windows\Fonts\msjh.ttc:/usr/share/fonts/windows/msjh.ttc:ro" `
  -w /work `
  -e NPM_CONFIG_UPDATE_NOTIFIER=false (Get-Content Dockerfile | docker build -q -) `
  sh -c "npm ci --ignore-scripts --no-audit --no-fund --loglevel=error && npm run screenshots"
```

When bumping Playwright by hand, change `@playwright/test` and the image in `Dockerfile`
(tag and digest) to the same version.

## Testing

- **Playwright** runs all tests in one test run:
  unit tests for pure logic and a few end-to-end tests
  that load `src/` as an unpacked extension in Playwright's bundled Chromium.
- Tests pin down the extension's current state, including what the rules in this file require.
  Any change of that state makes them fail, so it is noticed and made deliberately.
  Not everything a test checks is a rule.
- End-to-end tests use `http://` URLs on `.example` hosts;
  every host resolves to a local test server, so opened tabs never reach the internet.
- Known bugs are covered by tests marked `test.fail()` that state the intended behaviour;
  remove the marker when fixing the bug.
- Branded Edge and Chrome cannot load extensions under automation,
  so they need a manual smoke test before releases.

## Linting and formatting

**Biome**, configured in `biome.json` with the recommended rules only.
Formatting follows `.editorconfig` and ignored files follow `.gitignore`.
Biome does not read `max_line_length`, so the line width of 100 is also set in `biome.json`;
change both together.
HTML formatting is enabled in `biome.json`, as Biome's HTML formatter is experimental
and off by default; a Biome update can therefore change how HTML is formatted.

Errors fail lint and CI; warnings do not, but they are never accepted silently.
Raise every warning from any tool (lint, tests, npm, CI) with the user, new or pre-existing,
and fix it by default.

## CI

**GitHub Actions**, `.github/workflows/ci.yml`,
runs on every pull request and on every push to `master`.
Its "Lint and test" check is required to merge into `master`.

- The "Read image" job reads the image from `Dockerfile`;
  the "Lint and test" job runs lint and tests in it.
  "Lint and test" also runs, and fails, when "Read image" fails,
  because a skipped required check counts as passed.
  The test step also runs when lint fails.
- Lint uses `biome ci`, which reports problems as annotations on the pull request.
- With `CI` set, Playwright adds the `github` reporter (annotations) and an HTML report
  and keeps traces of failed tests;
  on failure, the report and traces are uploaded as the `playwright-report` artifact.
- A new workflow or a change to one is tested in its pull request:
  `pull_request` runs the workflow file of the pull request's merge commit.
  Triggers such as `workflow_dispatch` and `schedule` only work once the workflow is on `master`.

## Dependency updates

**Dependabot** opens one pull request per month with all updates
(npm dev dependencies, the image in `Dockerfile` and the GitHub Actions),
taking only releases at least 7 days old.

- It reads `.github/dependabot.yml` from `master` only.
- `Dockerfile` is a workaround: Dependabot cannot update a workflow's `container:` image
  (its `github-actions` ecosystem reads only `uses:`,
  its `docker` ecosystem only Dockerfiles and Kubernetes YAML).
  When working on dependencies or CI, check whether Dependabot supports `container:` images
  by now (its changelog, and dependabot-core issue #17153 for the related `services:`);
  once it does, move the image back into `ci.yml`
  and remove `Dockerfile`, the "Read image" job and the build in the local command.

## Releases and publishing

The extension is published on **Microsoft Edge Add-ons**.
The procedure is the `release` skill (`.claude/skills/release/SKILL.md`).

- `src/manifest.json` is the only place the version lives, as `MAJOR.MINOR.PATCH`
  (semantic versioning).
  Every release raises it in a release pull request from the branch `release/v<version>`,
  together with the README updates and the release notes.
- Releases come from `master` only.
  The "Release" workflow (`.github/workflows/release.yml`, started manually)
  zips the contents of `src/` and creates a draft GitHub release `v<version>`
  with the zip and generated notes.
- An agent rewrites the generated notes for users (what changed, not how),
  presents them for approval and updates the draft with `gh release edit`;
  the maintainer publishes the release, which creates the tag.
- The maintainer uploads the release's zip in Partner Center and submits it for review;
  there is no store API access.
  Partner Center: <https://partner.microsoft.com>.
- The store listing (description, search terms, screenshots) lives in `assets/<lang>/`
  and is written for store users.
  Partner Center is filled from it and never edited directly;
  a listing change goes through a pull request like any other change.
  `README.md` documents the repository; its description of the extension builds on the listing
  but may include more.
  When user-facing behaviour changes, check both.

## CI security rules

These apply to every CI workflow.

- The test and lint jobs have no secrets, `permissions: contents: read`
  and `persist-credentials: false`.
- The release job runs no npm, builds the zip from a fresh checkout of the exact commit
  (never from artifacts of other jobs)
  and is the only job with write access (`contents: write`, to create the release).
  No workflow holds store credentials.
- Pin versions and GitHub Actions by commit SHA, install npm dependencies with `--ignore-scripts`,
  release only on a manual trigger.

## Conventions

- **Line endings are LF** (`.editorconfig` and `.gitattributes`), UTF-8 without BOM, final newline.
  The `create` and `edit` tools can write CRLF: check new and changed files for `\r`
  and convert them to LF before reporting them done.
  Never mix line endings within a file.
- **Markdown: one sentence per line**; break longer sentences at clause boundaries
  so lines stay under about 100 characters (tables, links and code excepted).
- Readmes and docs describe the current state only; history and rationale belong in git history.
- Each fact has one home: rules in this file, the description of the repository in `README.md`,
  nothing repeated in code comments or other files.

## Rules for agents

### Git and safety

- **Never commit or push without explicit consent from the user.**
  All changes must be reviewed first.
- Never run `git add`/`git stage` or unstage on your own initiative:
  the user stages files to review them, and touching the index disturbs that.
  Once the user approves specific files for a commit, staging and committing them is fine.
  Before committing, check `git status` for files marked `AM` (changed after staging)
  and tell the user.
- Present changes for review and propose a commit message in conventional-commit format;
  the user approves changes and message.
  Pushing is a separate approval.
- `master` changes only through pull requests, which are squash-merged;
  the pull request's title and description become the commit message.
  The description documents the changes made, not features for users,
  and has no "Generated with" line.
- Each change gets its own short-lived branch and pull request,
  named `<type>/<topic>` after its conventional-commit type (e.g. `fix/trailing-bracket`);
  releases use `release/v<version>`.
- While the user reviews, answer questions without asking to commit;
  propose the commit only once the user says the review is done.
- Change GitHub settings (repository, Actions, rulesets) or other external settings
  only after the user has reviewed and approved each change;
  propose each one with its effect first.
- Never change or delete anything outside this repository without explicit approval
  (other repos in `F:\` are read-only references).
- Never commit secrets (store API keys, OAuth tokens, signing keys).

### Working style

- Anything not documented in this file is undecided:
  discuss options with the user before introducing new tools, dependencies or processes,
  and do not document them here until they are decided.
- Prefer the maintainable, extensible solution over the smallest diff,
  but stay within what was asked and take one step at a time.
  Make small, focused changes;
  do not refactor or upgrade tooling as a side effect of an unrelated task.
- Be explicit about what is verified versus inferred.
  Research before reporting; do not play back guesses.
- For design topics, give a discussion with arguments and trade-offs
  rather than a stream of questions.
  For simple choices ask one question at a time.
  When the user asks a question, answer it first before changing anything.
- Do not ask permission for read-only checks.
- Challenge a proposal, including your own, against the existing patterns of the repo
  before building it.
- The user is new to browser extension development:
  explain unfamiliar concepts and options briefly, and back recommendations with current sources.
- After an `edit` that touches a line boundary, check the diff for accidentally deleted text.
# AGENTS.md

Guidance for AI coding agents (and humans) working in this repository.
It is not user-facing documentation; it exists so agents work consistently.

**Keep this file up to date.** Evaluate every mistake, trap, wrong assumption, correction or style choice from the user for inclusion here. Each fact has one home: general rules here, the pre-overhaul state and known issues in `docs/current-state.md`, ideas and todos in `BACKLOG.md`. Whenever a change affects something listed in `docs/current-state.md` (fixes an issue, changes tooling or behaviour, settles an open decision), update that file in the same change. Present proposed additions to the user; do not commit changes to this file without approval.

## Project

"Open multiple URLs" is a small browser extension. Its current state, known issues and open decisions are in [docs/current-state.md](docs/current-state.md), a **temporary** document (see its header) that is deleted when the overhaul is finished.

## Tooling and development flow

### Decided

- **Layout:** `src/` is the extension root with everything that ships (manifest, HTML, CSS, JS, icons) and is exactly what gets loaded unpacked and zipped for the stores. All tests live in `tests/`, outside `src/`, so they never enter the zip. `src/` must contain no third-party code that is not reviewed in the repo.
- **The extension is plain HTML/CSS/JS with ES modules and no build step.** No npm packages, bundler, framework or TypeScript, and no Node/npm on the dev machine. No type checking either (no `@ts-check`, no type declaration packages); JSDoc comments are fine as documentation.
- **Tests, unit level:** pure logic (URL parsing) lives in its own ES module without browser API access, and the `chrome` API is passed in as a dependency so it can be stubbed. Tests are plain ES modules run on a browser test page with a hand-rolled assert helper (in CI the same page runs in the runner's headless Chrome).
- **Tests, end-to-end:** optional, later. Playwright runs only inside a Docker container (never installed on the dev machine), lives outside `src/` in `tests/e2e/` with its own `package.json` and lockfile, and its dependencies never enter the zip.
- **Linting and formatting: Biome**, configured in `biome.json` (formatting follows `.editorconfig`; HTML is not checked, as Biome's HTML support is experimental). It runs only in Docker (image pinned by version, `ghcr.io/biomejs/biome:2.5.15`) and in CI, never as a local install and without editor/IDE integration. Run from the repo root (PowerShell): `docker run --rm -v "${PWD}:/code" ghcr.io/biomejs/biome:2.5.15 check`; add `--write` to apply fixes. The CI lint job follows the CI security rules below.
- **Docker:** if Docker is needed and Docker Desktop is not running, the agent may start it itself (`%LOCALAPPDATA%\Programs\DockerDesktop\Docker Desktop.exe`) and wait for the engine without asking.
- **Supported browsers: Microsoft Edge (primary, the maintainer's browser) and Google Chrome.** One codebase for both. Firefox, Safari and other browsers are out of scope (no Firefox-specific manifest keys, no compatibility work); other Chromium browsers may work but are not tested or supported.
- **CI security rules:** the test job has no secrets, `permissions: contents: read` and `persist-credentials: false`. The release job runs no npm, builds the zip from a fresh checkout of the exact commit (never from artifacts of other jobs) and is the only job with store credentials. Pin versions and GitHub Actions by commit SHA, install npm dependencies with `--ignore-scripts`, release only on a manual trigger.

### Not defined yet

CI workflows, release and store publishing, and the development flow (branching, releases, versioning) are still to be decided; see `BACKLOG.md`. What the repo currently contains is described in `docs/current-state.md`. Do not treat the current setup as a convention and do not document commands or processes here until they have been decided. When a decision is made, record it in this file.

## Conventions

- **Line endings are LF** (`.editorconfig` and `.gitattributes`), UTF-8 without BOM, final newline. The `create` and `edit` tools can write CRLF: check new and changed files for `\r` and convert them to LF before reporting them done. Never mix line endings within a file.
- Readmes and docs describe the current state only; history and rationale belong in git history or `BACKLOG.md`.

## Rules for agents

### Git and safety

- **Never commit or push without explicit consent from the user.** All changes must be reviewed first.
- Never run `git add`/`git stage` or unstage on your own initiative: the user stages files to review them, and touching the index disturbs that. Once the user approves specific files for a commit, staging and committing them is fine. Before committing, check `git status` for files marked `AM` (changed after staging) and tell the user.
- Present changes for review and propose a commit message in conventional-commit format; the user approves changes and message. Pushing is a separate approval.
- Commits made by an agent include the trailer `Co-authored-by: Copilot App <223556219+Copilot@users.noreply.github.com>` unless the user says otherwise.
- Never change or delete anything outside this repository without explicit approval (other repos in `F:\` are read-only references).

### Working style

- Prefer the maintainable, extensible solution over the smallest diff, but stay within what was asked and take one step at a time. Make small, focused changes; do not refactor or upgrade tooling as a side effect of an unrelated task.
- Be explicit about what is verified versus inferred. Research before reporting; do not play back guesses.
- For design topics, give a discussion with arguments and trade-offs rather than a stream of questions. For simple choices ask one question at a time. When the user asks a question, answer it first before changing anything.
- Do not ask permission for read-only checks.
- Challenge a proposal, including your own, against the existing patterns of the repo before building it.
- The user is new to browser extension development: explain unfamiliar concepts and options briefly, and back recommendations with current sources.
- After an `edit` that touches a line boundary, check the diff for accidentally deleted text.
- Broad ideas and long-running todos go into `BACKLOG.md`; read it when the user asks what to do next.

### Scope and secrets

- Tooling that is not listed under "Decided" above (CI workflows, store publishing) is intentionally **undecided**. Discuss options with the user before introducing any of it, and never add runtime or build dependencies to the extension.
- Never commit secrets (store API keys, OAuth tokens, signing keys).

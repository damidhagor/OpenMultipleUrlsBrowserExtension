# AGENTS.md

Guidance for AI coding agents (and humans) working in this repository.
It is not user-facing documentation; it exists so agents work consistently.

**Keep this file up to date.** Evaluate every mistake, trap, wrong assumption, correction or style choice from the user for inclusion here. Each fact has one home: general rules here, the pre-overhaul state and known issues in `docs/current-state.md`, ideas and todos in `BACKLOG.md`. Whenever a change affects something listed in `docs/current-state.md` (fixes an issue, changes tooling or behaviour, settles an open decision), update that file in the same change. Present proposed additions to the user; do not commit changes to this file without approval.

## Project

"Open multiple URLs" is a small browser extension. Its current state, known issues and open decisions are in [docs/current-state.md](docs/current-state.md), a **temporary** document (see its header) that is deleted when the overhaul is finished.

## Tooling and development flow

**Not defined yet.** The tooling (build, bundler/framework, tests, linting, CI, release and store publishing) and the development flow (branching, releases, versioning) are still to be decided; see `BACKLOG.md`. What the repo currently contains is described in `docs/current-state.md`. Do not treat the current setup as a convention and do not document commands or processes here until they have been decided. When a decision is made, record it in this file.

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

- Tooling decisions (bundler/framework, test runner, linter, CI, store publishing) are intentionally **undecided**. Discuss options with the user before introducing any of them.
- Never commit secrets (store API keys, OAuth tokens, signing keys).

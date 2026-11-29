---
trigger: always_on
description: Validation policy and Git safety rules for Engineering Atlas.
---

# Validation & Git — Safety Rules

## Validation policy

Do **not** run the entire test suite for ordinary feature tasks.

- **Application / content / build config changes:**
  - `npm test -- <path>` for the files directly affected and any related
    simulation / content module tests.
  - `npm run lint`.
  - `npm run typecheck`.
  - `npm run build` — a successful production build is **mandatory** before
    committing feature work (it runs `tsc -b` then `vite build`, so it also
    catches type regressions in the whole project).
  - `git diff --check`.
- **Documentation / governance-only changes:**
  - Verify Markdown cross-references and configuration consistency.
  - `git diff --check`.
  - Skip irrelevant application tests and report the skip reason explicitly.

On Windows PowerShell, if execution policy blocks `npm.ps1` / `npx.ps1`,
run commands via `cmd /c npm ...` (for example `cmd /c npm run lint`,
`cmd /c npm test -- <path>`). Do not modify the user's PowerShell
execution policy.

Pre-existing baseline failures:

- Confirm they are pre-existing with evidence.
- Do not modify unrelated tests to hide them.
- Report them honestly in the final summary.

Never claim a test, lint, typecheck, or build passed unless it actually ran
in this session.

## Git safety

- Never commit directly to `main` unless the user explicitly asks.
- Never force-push, never rewrite history, never amend published commits,
  never skip hooks (`--no-verify`), never bypass signing or branch protection.
  If a hook fails, fix the root cause.
- **Never merge branches or Pull Requests into `main`** unless explicitly
  approved by the user.
- **Release authorization boundary:**
  - In **interactive mode**, do not commit, push, or open a PR unless the user
    explicitly requests it.
  - When the user invokes the **autonomous multi-agent workflow**
    (`.agents/workflows/autonomous-engineering.md` / `/autonomous-engineering` /
    `/teamwork`), that invocation authorizes creating a feature branch,
    creating Conventional Commits with required `Agent:` and `Model:` trailers,
    pushing the feature branch, and opening/updating a PR against `main` via
    `release-manager` — still strictly forbidding merging into `main` or any
    destructive Git command.
- Run `git status` before any command that could discard uncommitted work
  (`git checkout`, `git restore`, `git reset`, `git clean`, `rm -rf` in the
  repo). Never run `git reset --hard` or `git clean`.
- **Explicit staging only:** Never use `git add .` or `git add -A`. Stage only
  explicitly reviewed paths (`git add <path>...`), inspect `git diff --cached`
  before committing, and verify no secrets or `.context/runs/*` files are staged.
- Branch names: `feat/<scope>`, `fix/<scope>`, `refactor/<scope>`,
  `docs/<scope>`, `test/<scope>`, `chore/<scope>`.
- Conventional commit messages with `Agent:` and `Model:` trailers per
  `docs/engineering/AGENT_GIT_WORKFLOW.md` and `.gitmessage`. One logical
  change per commit.

## Approval required before

- Deleting or renaming important files (`CLAUDE.md`, `AGENTS.md`,
  `package.json`, lockfile, tsconfig*, vite.config, eslint.config, ADRs,
  docs, every `meta.ts` and `index.ts` under `src/content/`, `types.ts`).
- Any destructive git operation (`git reset --hard`, `git clean`, force-push,
  history rewrite, deleting remote branches, merging into `main`).
- Removing or downgrading a dependency.
- Changing product behaviour not explicitly requested.
- Introducing a backend, build-time content API, or new dependency.

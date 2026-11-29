# Phase 8 — Final Verification, Commit, Push, Pull Request & Final Report

**Owners:** `orchestrator` (final validation execution & final user report), `qa-verification` (raw-output audit), `release-manager` (Git & PR).
**Input:** Verified working tree with zero unresolved `Blocker`/`Critical` findings and complete `.context/runs/<task-id>.md`.
**Output:** Conventional Commit on feature branch, pushed branch, opened/updated PR against `main`, and final report to user.

## Step 1 — Final Verification Check

Confirm `orchestrator` ran all mandatory validation commands **after the very last edit** (zero edits occurred after the final green run) and `qa-verification` independently audited the raw outputs and returned `PASS` (or `PASS WITH NON-BLOCKING NOTES`):
- Application/content/config changes (Profile A): focused Vitest tests, `npm run lint`, `npm run typecheck`, `npm run build`, `git diff --check`.
- Documentation/governance-only changes (Profile B): Markdown/link/frontmatter/reference integrity checks, `git diff --check`.
- Update verified tasks to `VERIFIED` in `.context/runs/<task-id>.md`.

## Step 2 — Delegate Release (`release-manager`)

`orchestrator` delegates to `release-manager` with:
- Exact list of in-scope files to stage.
- Accepted requirements & `AC-*` summary.
- Main changes & technical/ADR decisions.
- Exact validation commands executed (with results) and skipped checks (with reasons).
- Known risks/limitations.
- Exact attribution metadata (`Primary Agent`, `Model` or `Unknown`, `Supporting Agents`).

`release-manager` executes strictly per `docs/engineering/AGENT_GIT_WORKFLOW.md`:
1. Confirm branch is not `main` and working tree contains no secrets, build artifacts, or `.context/runs/*` files in the staged set.
2. Stage **only** explicit reviewed paths (`git add <path1> <path2> ...`) — **never** `git add .` or `git add -A`.
3. Inspect `git status`, `git diff --cached --stat`, `git diff --cached --check`, and `git diff --cached`.
4. Commit using Conventional Commits (`.gitmessage`) with required `Agent:` and `Model:` trailers (plus `Supporting-Agents:` when applicable).
5. Push the feature branch (`git push -u origin <branch>`). Never force-push, never push to `main`.
6. Create or update the PR against `main` via `gh pr create` / `gh pr edit` using `.github/PULL_REQUEST_TEMPLATE.md`.
7. **Never merge the PR into `main`.**

## Step 3 — Final Report (`orchestrator` → User)

Deliver a concise final report containing:
- Branch name & base branch
- Commit SHA & subject
- PR URL (or local branch + fallback instructions if remote push/PR was unavailable)
- Summary of changes & requirements satisfied
- Validation performed (executed commands + skipped checks with reasons)
- Agent & model attribution (`Primary Agent`, `Model`, `Supporting Agents`)
- Known risks, limitations, or follow-up work

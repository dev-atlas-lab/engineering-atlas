# Autonomous Workflow — Troubleshooting Guide

Practical fixes for the most common environment, orchestration, validation, and
Git issues encountered when running Engineering Atlas's autonomous multi-agent
workflow.

---

## 1. Custom Agents Do Not Appear or Fail with `no tool converter registered for read_file`

**Symptoms:**
- `orchestrator` cannot find `product-analyst`, `implementer`, `qa-verification`,
  `release-manager`, etc., OR
- Direct `invoke_subagent` on a workspace agent in `.agents/agents/*.md` fails
  with `failed to construct executor: no tool converter registered for read_file`
  (observed live in remote cloud devbox Antigravity runtimes).

**Causes & Fixes:**
1. Confirm you opened the repository root (`package.json`, `AGENTS.md`,
   `.agents/`) and checked out the branch containing `.agents/agents/*.md`.
2. Verify each agent file has valid YAML frontmatter with `name:`, non-empty
   `description:`, and `subagent: true`.
3. Restart or reload the Antigravity session after pulling new `.agents/agents/`
   files.
4. **Verified runtime fix (`define_subagent`):** When static `.agents/agents/*.md`
   invocation fails with `no tool converter registered for <tool>`, read the
   agent prompt from `.agents/agents/<name>.md` and register it for the session
   via `define_subagent`:
   - `enable_write_tools: false` *(technically read-only)* for all non-editing
     roles **including `qa-verification`**, `product-analyst`,
     `architecture-tech-lead`, `planner`, `security-performance`,
     `independent-reviewer`, `educational-content-reviewer`, and
     `simulation-engineer`.
   - `enable_write_tools: true` **only** for `implementer` and `release-manager`
     (note: `release-manager`'s no-source-edit rule is prompt-enforced in this
     mode and verified via `git diff --cached --stat`).
   `orchestrator` executes validation commands verbatim and forwards raw outputs
   to read-only `qa-verification` (see
   [execution-protocol.md](execution-protocol.md) §Fallback Level 2).

---

## 2. `/autonomous-engineering` Skill Does Not Appear

**Symptoms:** Typing `/autonomous-engineering` is not recognized.

**Fixes:**
1. Verify `.agents/skills/autonomous-engineering/SKILL.md` exists (uppercase
   `SKILL.md`) with `name: autonomous-engineering` and `description:` in YAML
   frontmatter.
2. Run `/skills reload` in Antigravity CLI/app.
3. Alternatively, paste **Option A** (`/teamwork`) or **Option C** (plain
   language) from `.context/TASK_PROMPT_TEMPLATE.md`.

---

## 3. Subagent Worktree Mode (`branch` / `share`) Rejected

**Symptoms:** Invoking a subagent with `Workspace: "branch"` or `"share"` fails
or the runtime warns that branched/shared workspaces are unsupported.

**Fix:** This is expected in remote/cloud Antigravity devbox runtimes. Always
invoke subagents with `Workspace: "inherit"` and enforce strict disjoint
`Files Owned` per wave (see [parallel-execution.md](parallel-execution.md)).
Serialize any tasks that touch overlapping or shared files.

---

## 4. `/swarm` or `/run-workflow` Command Not Found

**Cause:** Neither `/swarm` nor `/run-workflow` is a verified native command in
the installed Antigravity environment.

**Fix:** Use `/teamwork` or `/autonomous-engineering` instead (see
[README.md](README.md)).

---

## 5. Workflow Interrupted Mid-Run (Timeout, Session Reset, or After Escalation)

**Fix:**
1. Inspect `.context/runs/<task-id>.md` to see the last completed phase, active
   branch, task table, and finding register.
2. Run `git status` and `git diff --stat` to verify what is actually on disk.
3. Prompt the Orchestrator:
   `"Resume the autonomous workflow from .context/runs/<task-id>.md per docs/agent-workflow/execution-protocol.md §3."`
4. Always have `orchestrator` re-run validation commands on the live working
   tree and forward fresh raw outputs to `qa-verification`; do not reuse stale
   test logs.

---

## 6. Remediation Loop Hits the 3-Cycle Limit

**Symptoms:** A `Blocker` or `Critical` finding remains `OPEN` after 3 fix
cycles (or an integration conflict persists after 2 retries).

**Expected behavior:** `orchestrator` stops retrying automatically, leaves
status `BLOCKED`, does **not** release or falsely mark `VERIFIED`, and escalates
using the 4-part format in [escalation-policy.md](escalation-policy.md). Inspect
the Finding Register in `.context/runs/<task-id>.md`, give a directional answer,
and resume.

---

## 7. `gh pr create` or `git push` Fails

**Symptoms:** Authentication error, expired GitHub token, offline sandbox, or
read-only GitHub MCP confusion.

**Fixes:**
1. Remember `.agents/mcp_config.json` configures GitHub MCP with `--read-only`
   intentionally; `release-manager` uses `git push` and `gh pr create` (not
   GitHub MCP) for mutations.
2. Check `gh auth status`. In Antigravity cloud environments with a connected
   GitHub plugin, reconnect GitHub if the token expired; never run interactive
   `gh auth login` inside a remote sandbox.
3. **Fallback:** `release-manager` leaves the verified local Conventional Commit
   intact on the feature branch and returns the exact `git push` and `gh pr
   create` commands plus the complete PR body so the user can push manually.

---

## 8. Windows PowerShell Blocks `npm` / `npx` (`PSSecurityException`)

**Fix:** Prefix commands with `cmd /c` (for example `cmd /c npm run lint`,
`cmd /c npm run typecheck`, `cmd /c npm run build`,
`cmd /c npm test -- <path>`). Do **not** alter the user's PowerShell execution
policy.

---

## 9. Pre-Existing Baseline Test Failure Blocks QA

**Fix:** `orchestrator` collects baseline evidence (confirming whether the
failure reproduces outside the task's diff without discarding uncommitted work)
and forwards raw outputs to `qa-verification` for independent audit. Do **not**
modify unrelated tests to hide it. Report the pre-existing failure honestly with
evidence in `.context/runs/<task-id>.md` and the PR description; triage
separately with the user if it blocks CI.

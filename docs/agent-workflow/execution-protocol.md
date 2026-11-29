# Autonomous Execution Protocol & Fallback Guide

This document specifies the end-to-end execution contract for the Engineering
Atlas autonomous workflow, how interrupted runs resume cleanly, and how to run
the same disciplined workflow in Antigravity environments that lack native
`/teamwork` or parallel subagent tooling.

---

## 1. End-to-End Execution Pipeline (Phases 0–8)

```text
USER TASK
    |
    v
[Phase 0] ORCHESTRATOR PREFLIGHT
    |  git status / fetch / verify origin/main / branch / init .context/runs/<task-id>.md
    v
[Phase 1] PRODUCT ANALYSIS                (product-analyst -> FR, NFR, AC-*, scope)
    |
    v
[Phase 2] ARCHITECTURE & DECISIONS        (architecture-tech-lead -> boundaries, ADRs, compat)
    |
    v
[Phase 3] TASK PLANNING                   (planner -> waves, DAG, exclusive Files Owned)
    |
    v
[Phase 4] PARALLEL IMPLEMENTATION         (implementer[1..N] -> code, unit tests, docs)
    |
    v
[Phase 5] INTEGRATION                     (orchestrator / single owner -> shared files, <=2 retries)
    |
    v
[Phase 6] QA + SECURITY/PERF + REVIEW     (orchestrator runs validation commands verbatim;
    |                                      read-only qa-verification + security-performance +
    |                                      independent-reviewer + domain specialists audit)
    v
[Phase 7] REMEDIATION LOOP                (orchestrator -> implementer -> re-verify, <=3/finding)
    |
    v
[Phase 8] RELEASE & DELIVERY
    |  8a. Final Verification             (orchestrator re-runs final checks; qa-verification audits raw logs)
    |  8b. Commit + Push + Pull Request   (release-manager -> explicit add, commit, push, PR)
    |  8c. Final Report                   (orchestrator -> concise honest summary to user)
    v
DONE (PR OPEN — NEVER AUTO-MERGED TO MAIN)
```

---

## 2. Phase Transition Rules

1. **No unnecessary pauses.** Once the user submits a clear task using the
   autonomous workflow, `orchestrator` advances automatically across every phase
   whose exit gate is met. Never stop after Phase 1, 2, or 3 merely to ask
   "Should I proceed?"
2. **Gate integrity.** No phase may skip its required gate:
   - Phase 4 cannot start until `Files Owned` is disjoint in every parallel wave.
   - Phase 6 cannot start until all Phase 4 tasks are `IMPLEMENTED` and Phase 5
     integration succeeded.
   - Phase 8 (Release) cannot start while any `Blocker` or `Critical` finding
     is open, or while edits occurred after the last green validation run
     audited by `qa-verification`.
3. **Single source of truth.** After each phase completes, `orchestrator` updates
   `.context/runs/<task-id>.md` before launching the next phase.

---

## 3. Workflow Persistence and Resumability

Because Antigravity does not ship a cross-session repository task database,
Engineering Atlas persists run state in `.context/runs/<task-id>.md`
(instantiated from `.context/TASK_STATE_TEMPLATE.md` and gitignored by
`.gitignore`).

### How Orchestrator Resumes an Interrupted Run

If a session times out, restarts, or resumes after a user escalation answer:

1. Read `.context/runs/<task-id>.md` (check `Current Phase`, `Feature Branch`,
   `Task Table`, `Finding Register`, and `Validation Ledger`).
2. Run `git status`, `git branch`, and `git diff --stat` to reconcile the actual
   working tree against the recorded state.
3. Verify which tasks are truly `IMPLEMENTED` on disk (do not blindly trust a
   stale `IMPLEMENTING` status if a subagent died mid-edit; inspect the diff for
   that task's `Files Owned` and re-dispatch `implementer` if incomplete).
4. Resume from the earliest incomplete phase:
   - Interrupted in Phase 4 → re-run incomplete tasks in the active wave.
   - Interrupted in Phase 6/7 → `orchestrator` re-runs validation commands on
     the current working tree and sends fresh raw logs to `qa-verification` and
     re-invokes `independent-reviewer` rather than reusing stale outputs.
   - Interrupted in Phase 8 → check `git log -1` and `gh pr list --head <branch>`
     to avoid duplicate commits or duplicate PRs.

---

## 4. Fallback Execution Guide (Environments Without Native `/teamwork` or Subagents)

Antigravity capabilities vary across client builds (desktop app, CLI, cloud
devbox, or third-party agent runtimes). Never pretend a feature exists if the
current runtime does not expose it.

### Fallback Level 1 — No `/teamwork` Slash Command, Subagents Available

If `/teamwork` is unavailable in the UI, start the session with
`/autonomous-engineering` (native skill) or paste **Option C** from
`.context/TASK_PROMPT_TEMPLATE.md`. The main agent assumes the `orchestrator`
role directly and invokes all 9 custom agents via `invoke_subagent`.

### Fallback Level 2 — Static `.agents/agents/*.md` Tool-Converter Failure or Unindexed Agents (`define_subagent` Available)

If direct `invoke_subagent` on a workspace agent fails with
`no tool converter registered for <tool>` (observed in remote devbox runtimes on
`.agents/agents/*.md` files) or an agent file has not been indexed yet:
1. Read the agent definition file `.agents/agents/<name>.md`.
2. Call `define_subagent` with its prompt and Antigravity's native tool-group
   flags:
   - `enable_write_tools: false` *(technically enforced read-only)* for **all**
     non-editing roles: `product-analyst`, `architecture-tech-lead`, `planner`,
     **`qa-verification`**, `security-performance`, `independent-reviewer`,
     `educational-content-reviewer`, and `simulation-engineer`.
   - `enable_write_tools: true` *(runtime bundles write + shell)* **only** for
     `implementer` (bounded to `Files Owned`) and `release-manager` (requires
     shell for `git`/`gh` CLI; no-source-edit constraint is **prompt-enforced**
     and verified by `orchestrator` against `git diff --cached --stat`).
3. Because `qa-verification` is technically read-only, `orchestrator` executes
   the exact non-destructive validation commands for the active profile and
   forwards raw stdout/stderr, exit codes, and `git status` to `qa-verification`
   for independent audit.
4. Invoke via `invoke_subagent` as usual.

### Fallback Level 3 — Single-Agent Runtime (No Subagent Tooling At All)

If the environment exposes neither `/teamwork` nor `invoke_subagent`:
1. The single agent executes Phases 0 through 8 **sequentially**, explicitly
   adopting each role's checklist from `.agents/agents/*.md` one phase at a time
   and recording each phase's handoff block in `.context/runs/<task-id>.md`.
2. Parallel implementation waves collapse to sequential execution in wave order.
3. For Phase 6 (`independent-reviewer`), perform a dedicated, adversarial
   self-audit pass reading the full `git diff` against every `AC-*` and ADR.
4. **Honesty requirement:** In the PR description (`Agent Attribution` and
   `Risks and Follow-up Work`) and final report, explicitly disclose that
   execution ran in **single-agent fallback mode** without independent subagent
   isolation, so a human reviewer knows an independent reviewer subagent did not
   run.

### Fallback Level 4 — No `gh` CLI or Remote Push Access

If `git push` or `gh pr create` fails due to offline/restricted credentials:
- `release-manager` keeps the verified local Conventional Commit on the feature
  branch, writes the prepared PR body into the final report, and outputs the
  exact `git push -u origin <branch>` and `gh pr create ...` commands for the
  user.

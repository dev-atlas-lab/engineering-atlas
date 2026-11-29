# Phase 4 — Parallel & Sequential Implementation

**Owners:** One or more `implementer` instances coordinated by `orchestrator`.
**Input:** Accepted wave plan, architecture guidance, and exclusive `Files Owned` assignments from `.context/runs/<task-id>.md`.
**Output:** Completed edits, focused unit tests, doc updates, and `IMPLEMENTED` handoff reports for every task.

## Execution Rules

1. **Execute wave by wave.** Do not start Wave `N+1` until all prerequisite tasks in Wave `N` have completed and integrated cleanly.
2. **Parallel launch within a wave:**
   - When a wave contains 2+ genuinely independent tasks with strictly disjoint `Files Owned`, `orchestrator` invokes multiple `implementer` instances concurrently in a single `invoke_subagent` call (`TypeName: "implementer"`, `Model: "inherit"`, `Workspace: "inherit"` in environments without worktree isolation).
   - Give each instance a distinct `Role` (e.g. `"Implementer T2 - Practice Validators"`, `"Implementer T3 - Lab UI"`) and record its `conversationID` in `.context/runs/<task-id>.md`.
   - Never parallelize tasks just to increase agent count. Small or tightly coupled changes run as a single sequential `implementer`.
3. **Isolated worktrees vs. `inherit` workspace mode:**
   - See `docs/agent-workflow/parallel-execution.md`. In Antigravity environments where `Workspace: "branch"` / `"share"` is unsupported (such as remote devbox runtimes), all subagents share the workspace via `Workspace: "inherit"`. Disjoint `Files Owned` is therefore a **hard safety invariant** enforced before launch.
   - If an environment supports native worktree isolation and it is used, `orchestrator` still enforces disjoint ownership for clean merging during Phase 5.
4. **Strict boundary handling during implementation:**
   - Each `implementer` transitions its task to `IMPLEMENTING` and modifies **only** its owned files.
   - If an `implementer` discovers a needed change outside its owned files, it reports `BLOCKED` (or lists the needed change under `Dependencies`) rather than editing unowned files. `orchestrator` schedules the edit cleanly in the integration wave or reassigns ownership.
5. **Focused checks per task:**
   - Each `implementer` writes focused unit tests for its new behavior and runs targeted Vitest checks (`npm test -- <path>`) where applicable. Never run the full test suite by default.
   - Each `implementer` returns a 12-field handoff report with status `IMPLEMENTED`. No `implementer` commits, pushes, or marks its own work `VERIFIED`.

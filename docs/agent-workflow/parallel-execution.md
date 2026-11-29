# Parallel Execution & File Ownership Policy

Parallel implementation accelerates independent slices of work, **only** when
file ownership is airtight and conflicts are prevented by construction. Never
parallelize tasks merely to increase agent count.

---

## 1. When to Parallelize vs. Run Sequentially

### Run in parallel (`invoke_subagent` with multiple entries in one turn)
- **Independent review panels (Phase 6):** `qa-verification`,
  `independent-reviewer`, `security-performance`, and domain specialists
  (`educational-content-reviewer`, `simulation-engineer`) are read-only on
  source files and always safe to run concurrently.
- **Independent implementation slices (Phase 4):** Two or more `implementer`
  tasks in the same wave when **all** of these hold:
  1. Zero shared files in `Files Owned` (strictly disjoint path sets).
  2. Zero dependency on unmerged interface changes from a sibling task in the
     same wave.
  3. Each slice is substantial enough that parallel work saves real wall-clock
     time rather than adding coordination overhead.

### Run sequentially (single wave or ordered waves)
- Small or cohesive changes touching only 1–3 tightly coupled files.
- Contract-first foundational edits (`src/content/types.ts`,
  `src/engines/*/types.ts`) that downstream tasks import — put these in Wave 1
  before parallel Wave 2 consumers.
- Shared registries, barrels, routes, and top-level governance files — assign
  one single owner in a dedicated Wave 1 or Phase 5 Integration step.

---

## 2. Exclusive File Ownership Rules

1. **Disjoint `Files Owned` invariant:** Within any wave `W`, for every pair of
   concurrent tasks `Ti` and `Tj`:
   `FilesOwned(Ti) ∩ FilesOwned(Tj) = ∅`.
2. **Single designated owner for shared files:** Every high-contention file in
   Engineering Atlas must have **at most one owner per wave** and is never
   co-edited concurrently:
   - `src/content/types.ts`
   - `src/content/registry.ts`, `src/content/loaders.ts`, `src/content/paths.ts`,
     `src/content/practice-loaders.ts`
   - `src/content/<domain>/domain-loaders.ts` (and compatibility shim
     `src/content/cloud-fundamentals/concept-loaders.ts` if touched)
   - `src/content/<domain>/index.ts` and `src/content/<domain>/<category>/meta.ts`
   - `src/content/<domain>/index.test.ts`
   - `src/app/routes.tsx`
   - `src/stores/progress-store.ts`
   - `package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`
   - `AGENTS.md`, `docs/PRODUCT_ROADMAP.md`
3. **No silent boundary crossing:** If an `implementer` realizes an unowned file
   needs an edit, it must **stop and report** the needed change under
   `Dependencies` instead of touching the file. `orchestrator` applies or
   assigns that edit sequentially during Phase 5 Integration.

---

## 3. Antigravity Workspace Modes: `inherit` vs. Isolated Worktrees

Antigravity's `invoke_subagent` tool schema defines `Workspace` modes
(`inherit`, `branch`, `share`), and `git worktree` exists in Git CLI. However,
**isolated subagent worktree modes (`branch` / `share`) are environment-dependent
and are NOT supported in all Antigravity runtimes** (specifically, remote cloud
devbox runtimes require `Workspace: "inherit"`).

### Default Policy (Works Everywhere — Remote Devbox & Local)
- Launch subagents with `Workspace: "inherit"` (default).
- Because all concurrent `implementer` instances write to the same working
  directory, **disjoint `Files Owned` is mandatory**.
- Any two tasks that must edit the same file **must** run in sequential waves
  (or defer shared-file wiring to Phase 5 Integration).
- Do **not** manually spin up ad-hoc `git worktree` directories inside `inherit`
  subagents unless explicitly orchestrated and cleaned up by `orchestrator`
  without risking lost edits.

### Optional Worktree Enhancement (Local Antigravity Builds Supporting `branch` / `share`)
- Where the installed Antigravity runtime genuinely supports isolated subagent
  worktrees, `orchestrator` may isolate parallel `implementer` tasks in separate
  worktrees, still keeping `Files Owned` disjoint to avoid semantic merge
  conflicts.
- During Phase 5 Integration, `orchestrator` merges worktree outputs in the
  planner's declared `Integration Order` and verifies the combined diff before
  Phase 6 Verification.
- If a runtime rejects `Workspace: "branch"` or `"share"`, immediately fall back
  to `Workspace: "inherit"` with strict disjoint ownership — never fail the run
  over missing worktree support.

---

## 4. Integration Ordering Pattern

For typical Engineering Atlas feature slices, `planner` orders waves as:

1. **Wave 1 (Contracts & Core Pure Logic — sequential):** Shared types
   (`types.ts`), pure validators or simulation reducers, and shared helpers.
2. **Wave 2 (Independent Consumers — parallel if disjoint):** Separate concept
   content modules, separate scene files, separate UI views, and their paired
   unit tests.
3. **Wave 3 / Phase 5 Integration (Shared Wiring — single owner):** Registering
   entries in `domain-loaders.ts` / `loaders.ts`, `meta.ts`, `index.ts`,
   `routes.tsx`, `ACTIVE_CONCEPTS`, and cross-cutting docs
   (`PRODUCT_ROADMAP.md`, ADRs).

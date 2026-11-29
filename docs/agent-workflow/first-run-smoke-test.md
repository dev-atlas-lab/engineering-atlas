# First-Run End-to-End Smoke Test Guide

> **Status: Not yet executed end-to-end.**
> This guide defines the verification procedure to run on the **first real task
> after PR #26 is merged into `main`**. Do not mark these checkpoints as passed
> until you observe them directly in a live run.

---

## 1. Purpose

PR #26 verified governance consistency, frontmatter/link integrity, and isolated
`define_subagent` + `invoke_subagent` read-only review execution, **not** a
complete end-to-end product task from intake through PR creation. This smoke
test validates that the full Phases 0–8 autonomous pipeline operates reliably on
a real, low-risk Engineering Atlas task with **one user prompt** and **zero
manual phase coordination**.

---

## 2. Preconditions (Before Starting the Smoke Test)

1. PR #26 is merged into `origin/main` and your workspace is updated on a clean
   checkout (`git status` clean, `git fetch origin`).
2. Start a fresh Antigravity session from the repository root (`package.json`,
   `AGENTS.md`, `.agents/`).
3. Run `/skills reload` if the session was open before pulling `main`, and
   confirm `gh auth status` reports an authenticated GitHub account.
4. Pick a **small, real, low-risk Engineering Atlas task** (not an entire
   milestone), such as:
   - Adding a focused unit test + small pure-TS helper edge-case fix in
     `src/lib/` or `src/engines/practice/`, **or**
   - A small, self-contained documentation/accessibility/component polish task
     with clear acceptance criteria and 2–4 affected files.

---

## 3. Exact One-Prompt Submission

Submit **one** prompt using `/teamwork` (or `/autonomous-engineering`) adapted
from [.context/TASK_PROMPT_TEMPLATE.md](../../.context/TASK_PROMPT_TEMPLATE.md):

```text
/teamwork

Run the Engineering Atlas autonomous multi-agent workflow defined in
`.agents/workflows/autonomous-engineering.md` (and `.agents/skills/autonomous-engineering/SKILL.md`).

Task:
<Insert one concrete, low-risk Engineering Atlas task with clear goal>

Context / References:
- <Link relevant spec, ADR, or target file>

Execution expectations:
- Proceed autonomously through Phases 0–8 (intake, requirements, architecture,
  planning, implementation, integration, independent QA/review, bounded
  remediation, final verification, conventional commit, push, and Pull Request
  creation) without pausing for routine phase approvals.
- Escalate only for genuine blockers per `docs/agent-workflow/escalation-policy.md`.
- Do NOT merge the Pull Request into `main`.
```

**Observation rule:** After submitting this prompt, do **not** manually prompt
between phases unless `orchestrator` issues a valid 4-part escalation per
[escalation-policy.md](escalation-policy.md).

---

## 4. Phase-by-Phase Observable Evidence Checklist

Record actual observations for every stage during the first live run:

| Stage | What Must Happen | Concrete Observable Evidence | Result (`Pending` until run) |
|---|---|---|---|
| **1. One Prompt & Preflight (Phase 0)** | User submits a single prompt; `orchestrator` runs preflight without overwriting local work. | - Only 1 user task prompt was sent.<br>- `git fetch origin` ran and a new feature branch (`feat/...`, `fix/...`, etc.) was created off `origin/main`.<br>- `.context/runs/<task-id>.md` exists locally on disk and does **not** appear in `git status` (ignored by `.gitignore`). | `Pending` |
| **2. Orchestration & Agent Registration** | `orchestrator` drives transitions automatically and registers/invokes subagents with enforced permission boundaries. | - Zero "Should I proceed to planning/implementation/review?" pauses.<br>- Subagents launched via `invoke_subagent` (or registered first via `define_subagent` if static `.agents/agents/*.md` hits `no tool converter registered for read_file`).<br>- All non-editing roles **including `qa-verification`** registered with `enable_write_tools: false`; only `implementer` and `release-manager` received `enable_write_tools: true`.<br>- Active `conversationID`s recorded in `.context/runs/<task-id>.md`. | `Pending` |
| **3. Requirements, Architecture & Task Decomposition (Phases 1–3)** | `product-analyst`, `architecture-tech-lead`, and `planner` produce structured handoffs before any code is edited. | - `.context/runs/<task-id>.md` contains `FR-*`, `NFR-*`, `AC-*`, scope/out-of-scope, ADR check, wave DAG, and a `Task Table` where `Files Owned` sets are strictly disjoint in any parallel wave.<br>- All three handoffs include the 12 canonical fields and were promoted from `PROPOSED` to `ACCEPTED` by `orchestrator` (never self-accepted).<br>- Zero source files were modified before Phase 3 completed. | `Pending` |
| **4. Implementation & Integration (Phases 4–5)** | `implementer` executes within `Files Owned`, writes focused tests, and hands off `IMPLEMENTED`; `orchestrator` integrates cleanly. | - Every edited file is listed under its task's `Files Owned` (checked via `git diff --stat`).<br>- `implementer` reported `Current Status: IMPLEMENTED` (never `VERIFIED`) and ran zero `git commit` / `git push` / `gh pr` commands.<br>- Shared wiring files (if any) were edited sequentially by a single owner in Phase 5. | `Pending` |
| **5. Independent QA & Validation Execution (Phase 6)** | `orchestrator` runs only the required validation profile verbatim; strictly read-only `qa-verification` independently audits files, `AC-*`, and raw logs. | - `qa-verification` made **zero** file edits (technically blocked by `enable_write_tools: false` / `commandExecutionPolicy: off`).<br>- Validation matched the Engineering Atlas policy: focused Vitest command (`npm test -- <path>`, **not** the full test suite), `npm run lint`, `npm run typecheck`, `npm run build`, `git diff --check` (or Profile B for docs-only).<br>- `qa-verification` returned an `AC-*` traceability matrix, audited raw exit codes/outputs, listed skipped checks with reasons, and reported `Current Status: VERIFYING` with explicit verdict (`PASS` / `PASS WITH NON-BLOCKING NOTES` / `FAIL`). | `Pending` |
| **6. Independent Code Review (+ Specialists when relevant) (Phase 6)** | `independent-reviewer` (and `security-performance` / `educational-content-reviewer` / `simulation-engineer` when triggered) reviews the diff independently from `implementer`. | - Review subagent has a different `conversationID` and read-only permission (`enable_write_tools: false`) separate from `implementer`.<br>- Report includes canonical severities (`Blocker`, `Critical`, `Major`, `Minor`, `Informational`), exact `file:line` references, and `Current Status: VERIFYING` (or `BLOCKED`). | `Pending` |
| **7. Bounded Remediation Loop (Phase 7)** | Any actionable finding is logged, assigned to `implementer`, fixed, re-tested, and independently confirmed `RESOLVED`. | - **If natural findings occurred:** Finding Register in `.context/runs/<task-id>.md` shows finding IDs, retry counts (`<=3`), `send_message` to `implementer`, fresh raw validation outputs audited by `qa-verification` after the fix, and `independent-reviewer` explicitly marking each finding ID `RESOLVED`.<br>- **If zero natural findings occurred:** Record *"Remediation loop not triggered naturally (0 actionable findings)"* honestly — do **not** claim remediation was verified until exercised (optionally verify once on a throwaway non-PR branch with a deliberately incomplete unit test or doc link). | `Pending` |
| **8. Final Verification & PR Creation (Phase 8)** | Final validation runs after the last edit; `orchestrator` promotes status to `VERIFIED`; `release-manager` commits, pushes, and opens PR without merging. | - `git log -1` shows Conventional Commit format with `Agent:`, `Model:` (or `Unknown`), and `Supporting-Agents:` trailers — no agent/model text in the subject line.<br>- Only explicitly reviewed paths were staged (no `git add .` / `git add -A`, no `.context/runs/*`, no secrets, no `dist/`), and the committed file list (`git show --stat HEAD`) matches the Phase 6/7 verified diff with zero unplanned edits by `release-manager`.<br>- `gh pr view <num>` confirms PR targets `main`, state is **`OPEN`** (never merged), and body includes Summary, Requirements/ACs, Changes, Validation (executed + skipped with reasons), Risks, and Agent Attribution.<br>- `git status` is clean after push. | `Pending` |

---

## 5. Pass Criteria & Triage

The first-run smoke test is considered **PASSED** only when:
1. Stages 1–6 and 8 all show verified observable evidence on a real task with
   zero manual phase coordination and zero Git safety violations.
2. Stage 7 (Remediation Loop) is either verified on a real finding or explicitly
   recorded as *not yet exercised* until tested.
3. No check was claimed green without raw execution evidence after the final
   edit, and the PR remains **open** awaiting human review.

If any stage fails, inspect `.context/runs/<task-id>.md`, consult
[troubleshooting.md](troubleshooting.md), capture the exact failure mode, and
file a focused follow-up fix before running larger roadmap slices.

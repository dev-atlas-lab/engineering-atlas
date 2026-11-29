# Quality Gates, Validation Policy & Bounded Remediation

Quality gates ensure no unverified or architecturally unsound change reaches a
Pull Request, while bounded retry rules prevent infinite self-correction loops.

---

## 1. Mandatory Independent Review Gate

No task may transition to `VERIFIED` or enter Phase 8 Release based solely on
the implementer's own checks. Every integrated change passes through independent
agents:

| Gate | Agent | Mandatory? | Scope |
|---|---|---|---|
| **Independent QA** | `qa-verification` | **Always** | `AC-*` traceability, edge cases, docs accuracy, validation commands |
| **Independent Code Review** | `independent-reviewer` | **Always** | Architecture challenge, correctness, maintainability, regressions, `AC-*` fidelity |
| **Security & Performance** | `security-performance` | When task-relevant | Secrets, input/YAML/DOM safety, ADR-005 deps, ADR-007/008/010 lazy-loading & bundle checks, Git/MCP safety |
| **Educational Content** | `educational-content-reviewer` | When `src/content/**` changes | Technical accuracy, depth, provider honesty, scenes, knowledge checks |
| **Simulation / Lab Engineering** | `simulation-engineer` | When simulation/lab files change | Determinism, step-back immutability, failure scenarios, bindings |

---

## 2. Engineering Atlas Validation Policy

### Profile A — Application Code, Content, or Build Configuration Changes
Run **all** of the following after the final edit:
1. **Focused Vitest tests** (`npm test -- <path-pattern>` for affected files and
   related engine/content tests; include `npm test -- src/content` once per run
   when content changes to enforce global ID uniqueness and ADR-007 invariants).
   - **Do NOT run the full Vitest test suite by default.** This is an explicit
     Engineering Atlas policy.
2. **`npm run lint`**
3. **`npm run typecheck`**
4. **`npm run build`** (`tsc -b && vite build` — mandatory before release)
5. **`git diff --check`** (whitespace, conflict markers, trailing issues)

*(Windows PowerShell: if execution policy blocks `npm.ps1` / `npx.ps1`, run via
`cmd /c npm ...` without modifying PowerShell execution policy.)*

### Profile B — Documentation / Governance-Only Changes
When a change touches **only** markdown docs, `.agents/**`, `.context/**`,
`.github/**`, or `.gitignore` (no `src/`, `package.json`, `tsconfig*`,
`vite.config.ts`, or `eslint.config.js` edits):
1. Verify all Markdown cross-references and file paths resolve to existing files.
2. Verify YAML frontmatter syntax and governance consistency (no contradictory
   rules or imagined capabilities).
3. Run **`git diff --check`**.
4. **Intentionally skip** irrelevant application tests (`vitest`, `eslint src`,
   `tsc`, `vite build`) and report the exact skip reason in the Validation
   Ledger and PR description.

### Honesty & Pre-Existing Failure Rules
- **Never** claim a command passed unless it actually ran on the final tree.
- Always report both **Checks Executed** (command + exit code + result) and
  **Checks Intentionally Skipped** (check + reason).
- If a test failure is pre-existing (reproducible outside the task's diff),
  report it with evidence — never silently hide it or modify unrelated tests.

---

## 3. Finding Severity Classification

`orchestrator` classifies every finding from QA, Security/Performance,
Independent Review, and Domain Specialists into five levels:

| Severity | Definition | Release Gate Effect |
|---|---|---|
| `Blocker` | Breaks acceptance criteria, security/Git safety, frontend-only/local-lab honesty, ADR invariants, build, or introduces test regressions | **Blocks release.** Must be resolved and re-verified, or escalated after 3 failed cycles. |
| `Critical` | High-risk correctness bug, data/progress corruption risk, nondeterminism, or broken documentation/workflow contract | **Blocks release.** Must be resolved and re-verified, or escalated after 3 failed cycles. |
| `Major` | Maintainability flaw, missing edge case, avoidable coupling, or non-fatal doc/test gap | **Fix before release.** May only be deferred if genuinely non-blocking and transparently disclosed in the PR. |
| `Minor` | Naming, polish, small clarity improvement | Fix if quick and low-risk; otherwise defer and note optionally. |
| `Informational` | Trade-off note, observation, or follow-up suggestion | Never blocks release. |

**Domain specialist severity normalization:** Preserved specialist reviewers
(`educational-content-reviewer`, `simulation-engineer`) report `blocking` /
`should-fix` / `nit`. `orchestrator` normalizes them into the Finding Register
as: `blocking` → `Blocker` (or `Critical`), `should-fix` → `Major`, `nit` →
`Minor`.

---

## 4. Bounded Remediation Loop

To guarantee convergence without infinite loops:

```text
Findings Logged -> Orchestrator Classifies -> Assign to Implementer
  -> Implementer Fixes & Runs Focused Tests -> QA Re-Runs Mandatory Checks
  -> Reviewer Confirms Finding IDs RESOLVED
```

### Hard Retry Limits
- **Remediation cycles:** Maximum **3 cycles** per individual finding ID.
- **Integration retries:** Maximum **2 retries** for a persistent merge or
  interface conflict during Phase 5.
- **Implementation runtime retries:** Maximum **2 retries** for a failed or
  incomplete `implementer` task execution (runtime error / interrupted edit)
  before escalating.

### Outcome When Retry Limit Is Reached
1. **Never** mark an unresolved task `VERIFIED`.
2. **If any unresolved `Blocker` or `Critical` finding remains** (or any safety,
   secret, ADR, or Git rule would be violated):
   - Set status to `BLOCKED`, **do not** open a PR, and escalate to the user
     using the 4-part format in [escalation-policy.md](escalation-policy.md).
3. **If only non-blocking `Major` (justified) / `Minor` / `Informational` items
   remain** and all mandatory safety, Git, and build checks pass:
   - Document remaining risks transparently in `.context/runs/<task-id>.md`,
     the PR's `Risks and Follow-up Work` section, and the Final Report before
     opening the PR.

---

## 5. Engineering Atlas-Specific Quality Checks

Every applicable run also enforces:
- **Frontend-only integrity:** No backend server, no cloud credential calls, no
  arbitrary local shell execution.
- **Local Lab honesty:** Labs preserve `self-completed` vs. `verified` — never
  claim the browser verified local `kubectl`/`docker`/CLI execution.
- **Lazy loading:** Eager metadata (`meta.ts`, `index.ts`) stays decoupled from
  concept bodies (ADR-007), React Flow stays lazy (`interaction: 'graph'`,
  ADR-008), and Practice parsers (`yaml`) stay lazy (ADR-010).
- **Determinism:** Simulation reducers and Practice validators remain pure,
  deterministic TypeScript with zero `Math.random()` / `Date.now()`.

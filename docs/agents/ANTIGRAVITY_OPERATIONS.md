# Antigravity Operations

Practical, step-by-step guide to running Engineering Atlas work inside
Google Antigravity. Pair this with
[docs/agent-workflow/README.md](../agent-workflow/README.md) for the autonomous
multi-agent workflow, [AGENT_ORCHESTRATION.md](AGENT_ORCHESTRATION.md) for
interactive learning-slice delegation, and
[MCP_INTEGRATION.md](MCP_INTEGRATION.md) for external tool wiring.

## Workflow Modes: Autonomous vs. Interactive

Engineering Atlas supports **two distinct operating modes** inside Antigravity.
Choose the mode that matches how much hands-on control you want:

| Aspect | Autonomous Multi-Agent Mode (Recommended) | Interactive / Manual Mode |
|---|---|---|
| **Entrypoint** | `/teamwork` or `/autonomous-engineering` (see [.context/TASK_PROMPT_TEMPLATE.md](../../.context/TASK_PROMPT_TEMPLATE.md)) | Individual skills (`/implement-learning-domain`, `/implement-interactive-lab`, `/review-educational-content`, `/validate-and-prepare-commit`, `/write-architecture-decision`) or plain prompts |
| **Phase Progression** | **Automatic across Phases 0–8.** No manual approval is required between routine phases (requirements → architecture → planning → implementation → integration → independent QA/review → bounded remediation → final verification → commit, push, PR). Escalates only on [escalation-policy.md](../agent-workflow/escalation-policy.md) triggers. | **Step-by-step human-guided.** The main agent pauses to confirm outlines, review findings, and next steps with you. |
| **Verification & QA** | `orchestrator` executes validation commands verbatim and strictly read-only `qa-verification` + `independent-reviewer` (+ specialists) audit independently. | Main agent delegates to specialist reviewers and `qa-reviewer` via `/validate-and-prepare-commit`. |
| **Git & Pull Requests** | Authorized to create feature branch, Conventional Commit with `Agent:`/`Model:` trailers, push, and open/update PR against `main` via `release-manager`. **Never merges into `main`.** | Proposes commit message and waits for explicit user approval before committing, pushing, or opening a PR. **Never merges into `main`.** |

---

## 1. Opening the repository

1. Clone the repo and open its root folder in Antigravity. The root is the
   folder containing `package.json`, `AGENTS.md`, `CLAUDE.md`, and
   `.agents/`.
2. Antigravity scans one level deep inside `.agents/rules/`,
   `.agents/skills/`, and `.agents/agents/`. The workspace / each parent
   directory up to the repo root is checked, so running Antigravity from
   a subfolder still picks everything up.
3. On the first session, Antigravity caches skill descriptions and MCP
   tool schemas under `~/.gemini/antigravity/`. Subsequent sessions start
   faster.

Rules load automatically:

- `project-core.md` and `testing-and-git.md` are `always_on` — in context
  every turn.
- `content-authoring.md`, `visualization.md`, and
  `simulation-engineering.md` are `glob`-triggered — they activate when
  matching files are touched.

No action needed.

---

## 2. Invoking skills

Six project skills are available:

| Skill | When to use |
|---|---|
| `autonomous-engineering` | Running the full autonomous multi-agent workflow from task intake through commit, push, and PR creation (see [docs/agent-workflow/README.md](../agent-workflow/README.md)). |
| `implement-learning-domain` | Adding or extending a concept, category, or domain. |
| `implement-interactive-lab` | Adding a simulation, hands-on, or challenge lab to a concept. |
| `review-educational-content` | Reviewing lessons, provider details, scenes, or knowledge checks. |
| `validate-and-prepare-commit` | Running targeted lint/typecheck/tests/build before a manual commit proposal. |
| `write-architecture-decision` | Drafting an ADR for a material architectural change. |

How to invoke:

- **Autonomous multi-agent mode (recommended):** Use `/teamwork` or
  `/autonomous-engineering` with the one-prompt template in
  [.context/TASK_PROMPT_TEMPLATE.md](../../.context/TASK_PROMPT_TEMPLATE.md).
- **App:** ask in plain language — the main agent picks the matching
  skill. You can also open the skill picker and run it explicitly.
- **CLI:** each skill is exposed as a slash command:
  `/autonomous-engineering`, `/implement-learning-domain`,
  `/implement-interactive-lab`, `/review-educational-content`,
  `/validate-and-prepare-commit`, `/write-architecture-decision`.
- After editing a skill file, run `/skills reload` so the new metadata
  and body are picked up.

---

## 3. Delegating to custom agents

Custom agents live under `.agents/agents/`. The `orchestrator` (or main agent)
delegates to them via `invoke_subagent`; you can also pick one explicitly
through `/agents`.

- **Core autonomous team (9 agents):** `orchestrator`, `product-analyst`,
  `architecture-tech-lead`, `planner`, `implementer`, `qa-verification`,
  `security-performance`, `independent-reviewer`, `release-manager`.
- **Engineering Atlas domain specialists & preserved helpers (4 agents):**
  `educational-content-reviewer` (read-only), `simulation-engineer` (read-only),
  `architecture-reviewer` (legacy read-only), `qa-reviewer` (legacy validation
  helper for `/validate-and-prepare-commit`).

See [docs/agent-workflow/agent-architecture.md](../agent-workflow/agent-architecture.md)
for the complete role, permission, and tool matrix, and
[AGENT_ORCHESTRATION.md](AGENT_ORCHESTRATION.md) for the interactive
learning-slice delegation flow.

---

## 4. Using GitHub MCP

Set up once per machine — see [MCP_INTEGRATION.md](MCP_INTEGRATION.md)
for scopes, Docker install, and the PAT placement. Then, inside
Antigravity:

- Ask the agent to inspect the repository, a PR, an issue, or a workflow
  run. Example prompts:
  - "Get the details of PR #12 and the review comments."
  - "Show the last three workflow runs and whether they passed."
  - "Fetch the file `docs/decisions/ADR-008-svg-first-visualization.md`
    from `main`."
  - "List open issues mentioning 'storage'."
- The first time a tool runs, Antigravity prompts for approval. Approve
  per-call or grant a policy if the tool is one you'll use repeatedly.

**Hard limits enforced here:**

- The server is launched with `--read-only` and an `enabledTools`
  allow-list in `.agents/mcp_config.json`. Mutation tools are not
  exposed.
- Do not grant write scopes to the GitHub MCP PAT — the MCP server stays
  strictly read-only for inspection. Git pushes and PR creation in autonomous
  mode are performed exclusively by `release-manager` through `git` and `gh`
  CLI per §8 (and never merge into `main`).

---

## 5. Using Playwright MCP

Set up once per machine — see [MCP_INTEGRATION.md](MCP_INTEGRATION.md).
Then, inside Antigravity:

1. Start the dev server in a separate terminal:
   ```sh
   npm run dev
   ```
   The dev server runs at `http://localhost:5173/` by default.
2. Ask the agent to open it and inspect the UI. Example prompts:
   - "Open `http://localhost:5173/cloud-fundamentals/compute/virtual-machines`
     and take an accessibility snapshot of the lesson workspace."
   - "Screenshot the Kubernetes storage lab in both light and dark
     theme at 1440×900 and 390×844."
   - "Navigate the five intro lessons of the Cloud Fundamentals domain
     and report any console errors."
3. Use the snapshots / screenshots as evidence in review summaries. The
   Content Reviewer can ground findings in them ("the sequence scene on
   state 3 renders the `allow` edge in error red at 390 px — screenshot
   attached").

**Safety:**

- Playwright is scoped to `localhost:5173` and explicitly approved URLs
  during a review. Do not point it at third-party sites.
- `--isolated` keeps the automated browser profile separate from your
  real one. Do not drop it.
- Do not type real credentials, PATs, or PII into forms via Playwright
  — the browser session is logged.

---

## 6. Recommended workflows

Engineering Atlas supports two complementary operational workflows. Use **6A**
for end-to-end autonomous delivery from a single prompt, or **6B** when you
want manual, step-by-step confirmation at each stage of a learning-domain slice.

### 6A. Autonomous multi-agent workflow (recommended — one prompt to PR)

Follows [docs/agent-workflow/execution-protocol.md](../agent-workflow/execution-protocol.md)
and [.agents/workflows/autonomous-engineering.md](../../.agents/workflows/autonomous-engineering.md):

1. **Submit one task prompt** using `/teamwork` or `/autonomous-engineering`
   (templates in [.context/TASK_PROMPT_TEMPLATE.md](../../.context/TASK_PROMPT_TEMPLATE.md)).
2. **Automatic Phases 0–5 (no manual phase approval):** `orchestrator` runs
   preflight, creates a feature branch from `origin/main`, initializes
   `.context/runs/<task-id>.md`, and drives `product-analyst` →
   `architecture-tech-lead` → `planner` → parallel/sequential `implementer`
   waves → integration automatically.
3. **Automatic Phases 6–7 (independent QA, review & bounded remediation):**
   `orchestrator` runs the required validation commands verbatim and forwards
   raw outputs to strictly read-only `qa-verification`, while running
   `independent-reviewer` (plus `security-performance`,
   `educational-content-reviewer`, and `simulation-engineer` when relevant).
   Any actionable findings enter the bounded remediation loop (<=3 cycles per
   finding) automatically.
4. **Automatic Phase 8 (commit, push & PR — never merge):** Once verified,
   `release-manager` stages explicit reviewed paths, creates a Conventional
   Commit with `Agent:`/`Model:` trailers, pushes the branch, and opens/updates
   a PR against `main`. You review and merge manually.
5. **Escalation only on real blockers:** The workflow pauses for user input
   **only** for triggers listed in
   [docs/agent-workflow/escalation-policy.md](../agent-workflow/escalation-policy.md)
   (material ambiguity with no safe default, ADR conflict, breaking contract,
   secrets, destructive Git operation, or exhausted retry budget on a blocking
   finding).

For verifying your first live autonomous run after setup, follow
[docs/agent-workflow/first-run-smoke-test.md](../agent-workflow/first-run-smoke-test.md).

### 6B. Interactive / manual workflow for a learning-domain slice

Preserved for hands-on curriculum authoring matching
[AGENT_ORCHESTRATION.md](AGENT_ORCHESTRATION.md) (human-in-the-loop at each
checkpoint):

1. **Prepare.** Say what slice you want: concept names, category, scope,
   providers. Attach any outline you have.
2. **Invoke** `/implement-learning-domain`.
3. **Confirm the outline.** The skill proposes Domain → Category → Concept →
   Lesson/Lab shape before authoring so you can adjust it interactively.
4. **Author.** The skill authors metadata, lesson bodies, scenes,
   knowledge checks, and (if in scope) labs. For labs it invokes
   `/implement-interactive-lab`.
5. **Review in parallel.** The main agent delegates in one turn to
   `educational-content-reviewer`, `architecture-reviewer`, and (if labs
   were added) `simulation-engineer`. All three return findings.
6. **Apply findings.** The main agent synthesises the three reports,
   applies the fixes, and flags genuine conflicts for your decision.
7. **(Optional) UI inspection.** With the dev server running, inspect the new
   concept pages and snapshot key lessons / labs using Playwright MCP (if
   configured) or Antigravity's built-in `browser` subagent at
   `http://localhost:5173`. Catch rendering issues that tests don't.
8. **Validate.** The main agent invokes `/validate-and-prepare-commit`,
   which delegates to `qa-reviewer` for targeted vitest, lint, typecheck,
   and build.
9. **Explicit manual commit approval.** In interactive mode, the main agent
   proposes a conventional-commit message and waits for your explicit approval
   before committing, pushing, or opening a PR.

---

## 7. Validating and reviewing work

Lightweight validation only — do not run the full test suite for
ordinary tasks.

- **Application / content / build config changes:**
  - `npm test -- src/content/<domain>` for a content slice.
  - `npm test -- src/engines/<engine>` for an engine change.
  - `npm run lint`.
  - `npm run typecheck`.
  - `npm run build` — **mandatory** before committing feature work. Runs
    `tsc -b && vite build`.
  - `git diff --check`.
- **Documentation / governance-only changes:**
  - Markdown cross-reference, frontmatter, and configuration consistency checks.
  - `git diff --check`.
  - Skip irrelevant application tests (`vitest`, `eslint src`, `tsc`, `vite build`)
    and report the skip reason honestly.

**How validation executes by mode:**
- **Autonomous mode:** `orchestrator` runs the exact non-destructive validation
  commands verbatim and forwards raw stdout/stderr, exit codes, and `git status`
  to strictly read-only `qa-verification` (`enable_write_tools: false`,
  `commandExecutionPolicy: off`) for independent audit.
- **Interactive mode:** `/validate-and-prepare-commit` delegates to
  `qa-reviewer`, which distinguishes pre-existing failures from regressions
  with evidence and never claims a step passed unless it actually ran.

On Windows PowerShell, if execution policy blocks `npm.ps1` / `npx.ps1`
(`PSSecurityException`), invoke npm through `cmd /c npm ...` (for example
`cmd /c npm run lint`, `cmd /c npm test -- src/content/cloud-fundamentals`).
Do not change the user's PowerShell execution policy.

For UI/visual review, Playwright MCP (optional) or Antigravity's built-in
`browser` subagent against `npm run dev` (`http://localhost:5173`) provides
evidence that automated tests don't: real rendering, real console errors,
real responsive behaviour. Use it when the change affects what learners see.

---

## 8. Git operations

- **Interactive mode:** No commits, pushes, PRs, or merges happen
  automatically; all require explicit user approval.
- **Autonomous multi-agent mode (`/teamwork` / `/autonomous-engineering`):**
  Invoking the autonomous workflow authorizes `orchestrator` to create a task
  branch and `release-manager` to stage explicit reviewed paths, create a
  Conventional Commit with `Agent:`/`Model:` trailers, push the branch, and
  open/update a PR against `main`. See
  [docs/agent-workflow/README.md](../agent-workflow/README.md) and
  [docs/engineering/AGENT_GIT_WORKFLOW.md](../engineering/AGENT_GIT_WORKFLOW.md).
- **Always prohibited without explicit approval:** merging into `main`,
  `git add .` / `git add -A`, `--no-verify`, `--force`, history rewrites,
  `git reset --hard`, `git clean`, and deleting remote branches.
- Conventional commits: `feat(scope): …`, `fix(scope): …`,
  `docs(scope): …`, `refactor(scope): …`, `test(scope): …`,
  `chore(scope): …` with `Agent:` and `Model:` trailers per `.gitmessage`.
- Branch naming: `feat/<scope>`, `fix/<scope>`, `refactor/<scope>`,
  `docs/<scope>`, `test/<scope>`, `chore/<scope>`.
- `main` is protected — never commit or push directly to `main`.

---

## 9. When something doesn't work

- **A rule doesn't seem to apply:** check its frontmatter. `trigger`
  values are `always_on`, `glob`, `model_decision`, `manual` (snake_case).
  Glob rules need a `globs:` list; a missing `globs:` on a `glob` rule
  silently drops it.
- **A skill doesn't show up in the picker:** confirm the folder is
  `.agents/skills/<name>/SKILL.md` (uppercase SKILL.md). Then
  `/skills reload`.
- **A custom agent doesn't show up or fails with `no tool converter registered for read_file`:**
  confirm `.agents/agents/<name>.md` has `subagent: true` and a non-empty
  `description`, or load its prompt dynamically via `define_subagent` (see
  [docs/agent-workflow/troubleshooting.md](../agent-workflow/troubleshooting.md)).
- **MCP tool fails or hangs:** see [MCP_INTEGRATION.md](MCP_INTEGRATION.md)
  §Troubleshooting for each server.
- **Validation reports pre-existing failures:** that's by design — surface them
  with evidence rather than hiding them, and triage separately.
- **Windows PowerShell blocks `npm` or `npx` (`PSSecurityException` on `.ps1`):**
  run via `cmd /c npm ...` (e.g. `cmd /c npm run typecheck`) or `node ./node_modules/...`.
  Do not modify the user's PowerShell execution policy.

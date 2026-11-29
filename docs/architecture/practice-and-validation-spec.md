# Practice Engine & Validation Specification — Engineering Atlas

**Status:** Proposed Specification
**Parent Architecture:** [Learning Experience Architecture](./learning-experience-architecture.md)
**Related ADR:** [ADR-010: Practice Engine, Local Lab Evolution & Activity Decoupling](../decisions/ADR-010-practice-and-local-lab-architecture.md) (`Proposed`)

---

## 1. Purpose & Boundary

The **Practice Engine** (`src/engines/practice/`) provides short, interactive, browser-based engineering drills that build fluency with configuration syntax, CLI commands, code comprehension, and troubleshooting before or alongside local hands-on labs.

**Explicit boundaries:**
- **Not the Assessment Engine (`KnowledgeCheck`):** `KnowledgeCheck` (`src/engines/assessment/knowledge-check.tsx`) checks conceptual comprehension with concise multiple-choice/scenario questions. The Practice Engine focuses on **active production and manipulation** (writing YAML/JSON, assembling CLI commands, fixing misconfigurations, sequencing lifecycles, diagnosing faults) with progressive hints and unlimited retries.
- **Not a browser IDE or terminal:** Engineering Atlas is a frontend-only educational SPA ([ADR-001](../decisions/ADR-001-frontend-only.md)). The Practice Engine does **not** run a shell, Docker daemon, Kubernetes API server, or Monaco/VS Code instance in the browser.
- **Not the Simulation Engine:** Deterministic multi-step system behavior (schedulers, HPA, autoscaling, packet flows) stays in `src/engines/simulation/`.

---

## 2. Exercise Taxonomy (9 Supported Types)

All 9 exercise types share a single envelope (`ExerciseBase`) and discriminated `kind` payload so one `PracticeView` shell handles headers, difficulty badges, progressive hints, retries, validation feedback, and progress reporting uniformly.

### Shared Envelope (`ExerciseBase`)

```ts
export type ExerciseDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface ExerciseHint {
  readonly id: string;
  readonly label: string;     // e.g. "Hint 1: Check the apiVersion"
  readonly text: string;
}

export interface ExerciseBase {
  readonly id: string;                 // globally unique across domains
  readonly title: string;
  readonly prompt: string;             // concise problem statement
  readonly difficulty: ExerciseDifficulty;
  readonly learningObjective: string;  // objective ID or statement
  readonly hints: readonly ExerciseHint[];
  readonly explanation: string;        // shown after pass or explicit "Show solution"
  readonly solutionPreview?: string;   // canonical reference answer (unlockable on demand)
}
```

### Exercise Type Matrix

| # | Exercise Type (`kind`) | User Interaction | Input Representation | Expected Answer Representation | Primary Validation Strategy | Retry & Completion Criteria |
|---|---|---|---|---|---|---|
| 1 | **Multiple-Choice / Multi-Select** (`choice`) | Select one radio or multiple checkboxes (for quick drill sets or diagnostic triage). | `string[]` (selected option IDs) | Exact set of `correctOptionIds` + per-option explanations | Exact set equality (`exact-set`) | Unlimited retries; complete when exact set matches. |
| 2 | **Ordering / Matching** (`ordering` \| `matching`) | Reorder steps via keyboard-accessible Up/Down buttons (no drag-only traps) or map left items to right items via `<select>` / paired buttons. | `string[]` (ordered IDs) or `Record<string, string>` (pairs) | Expected sequence(s) (supporting multiple valid orderings where partial order applies) or expected pair map | Sequence comparison / pair-by-pair diff | Unlimited retries; highlights which positions/pairs are misplaced; complete when all match. |
| 3 | **Fill-in-the-Blank Syntax** (`fill-blank`) | Fill inline monospace inputs embedded inside a snippet (e.g., YAML fields, Dockerfile instructions, SQL clauses, CLI flags). | `Record<string, string>` (blank ID → learner string) | Per-blank list of accepted values, regex pattern, or normalized matcher | Per-blank normalized text / regex / enum check | Unlimited retries; per-blank green/red indicator + hint; complete when all blanks pass. |
| 4 | **YAML Configuration** (`yaml-config`) | Edit a starter YAML template (fix broken value, add missing fields, or author from scaffold) with line numbers, Tab-to-2-spaces, Copy, and Reset. | `string` (raw YAML text) | Expected parsed object subset and/or declarative `FieldRule[]` + optional canonical YAML | Parse YAML → structured AST/field-rule validation (ignores key order & whitespace, reports syntax line/column on parse error) | Unlimited retries; Reset restores starter template; complete when YAML parses and all required field rules pass. |
| 5 | **JSON Configuration** (`json-config`) | Edit a starter JSON document (e.g., IAM policy, RBAC/API payload, Docker `daemon.json`, OpenTelemetry config). | `string` (raw JSON text) | Expected JSON object subset and/or declarative `FieldRule[]` | `JSON.parse()` → structured field/value rules (surfaces JSON syntax error position cleanly) | Unlimited retries; Reset restores starter; complete when JSON parses and all rules pass. |
| 6 | **CLI Command Construction** (`cli-command`) | Type a command in a single-line monospace prompt OR assemble tokens from a structured command builder (optional mode for beginners). | `string` (raw command line) | Parsed `CliSpec`: base executable, required subcommands, required/allowed flags (including short/long aliases like `-n` / `--namespace`), flag values, positional args, optional pipe stages | Tokenized CLI structural parser (flag-order-independent, handles `--flag=val` and `--flag val`, quotes, alias equivalence) | Unlimited retries; reports missing flags, wrong subcommand, or unexpected arguments; complete when structural spec matches. |
| 7 | **Code Reading & Modification** (`code-exercise`) | Read a short focused snippet (Dockerfile, Go/TS/Python handler, Nginx/Envoy config, SQL query) and either answer targeted output/behavior questions or edit specific lines to fix a bug. | `string` (edited code) or `Record<string, string>` (output/line answers) | Static pattern/rule assertions + normalized diff against expected transformation, or expected output match | Static rule validation / normalized text / line-level checks (no arbitrary browser code execution) | Unlimited retries; Reset restores original snippet; complete when all static assertions pass. |
| 8 | **Debugging & Troubleshooting** (`debugging`) | Inspect realistic error output (`kubectl describe`, container logs, HTTP headers, IAM denial trace, broken manifest) and identify root cause + select or write the corrective fix. | Structured diagnosis (`rootCauseId` + optional edited config/command fix) | Expected root cause ID + validation rules for the corrective config/command | Composite validator (exact cause + YAML/CLI/text validator for fix) | Unlimited retries; distinguishes "right cause, wrong fix" vs. "wrong cause"; complete when both diagnosis and fix pass. |
| 9 | **Scenario Engineering Decisions** (`scenario-decision`) | Multi-factor engineering trade-off prompt with constraints (lighter inline cousin of `ChallengeLab` for focused lesson practice). | `Record<string, string \| string[]>` | Authored decision rubric + per-option trade-off feedback (`effective` / `partial` / `ineffective`) | Rubric evaluation + per-option feedback (honest when combination is novel) | Unlimited retries; complete when learner evaluates a design that satisfies required constraints. |

---

## 3. Syntax & Configuration Practice UX

YAML manifests, JSON policies, Dockerfiles, and CLI commands are the highest-value practice surfaces across Kubernetes, Cloud, Docker, and Networking.

### Supported Authoring Patterns
1. **Starter template (from-scaffold):** Learner receives skeleton structure (`apiVersion`, `kind`, `metadata`) and completes `spec`.
2. **Missing-field exercise:** Working manifest with 1–3 critical fields omitted (e.g., missing `selector.matchLabels`, missing `readinessProbe`, missing `storageClassName`).
3. **Incorrect-value exercise:** Syntactically valid manifest with realistic operational bugs (e.g., port mismatch between `Service.spec.targetPort` and `containerPort`, `ReadWriteMany` on a block volume, overly broad IAM wildcard).
4. **Configuration comparison:** Side-by-side (desktop) or tabbed (mobile) view comparing learner config against canonical reference solution after passing or revealing solution — highlighting field-level differences.
5. **Expected-output comparison:** Shows the realistic terminal/API error caused by the broken config alongside the expected healthy output once fixed.

### Lightweight Editor & Syntax Highlighting Strategy (No Full IDE)
- **Do NOT add Monaco Editor or CodeMirror** (hundreds of kilobytes for 10–40 line exercises, heavy focus-trap/mobile-keyboard friction, unnecessary for focused drills).
- **Recommended editing component (`CodeExerciseEditor`):**
  - Controlled `<textarea>` with monospace font (`var(--font-mono)`), line-number gutter, `Tab` → 2-space indentation (with `Escape` to exit focus cleanly for keyboard accessibility!), `Copy` button, and `Reset to starter` button.
  - Read-only code blocks and highlighted previews share a single `CodeBlock` primitive (`src/components/code-block.tsx`) with language badge, Copy button, and optional caption.
  - **Syntax highlighting (open ADR-005 decision before Slice B):** Prefer either a tiny zero-dependency tokenizer covering the platform's exact languages (`yaml`, `json`, `bash`/`sh`, `dockerfile`, `sql`, `hcl`) using existing CSS theme tokens, or a strictly tree-shaken lightweight highlighter if justified by an ADR-005 evaluation. Never load a multi-megabyte grammar pack.

---

## 4. Validation Abstraction

All client-side validators are **pure TypeScript functions** (`(input, spec) => ValidationResult`) with zero React or DOM dependencies, making every exercise rule 100% unit-testable.

```ts
export type ValidationMode =
  | 'client-deterministic'   // automated in browser (exact, normalized, AST, CLI, static rules)
  | 'manual-self-check'      // learner compares against expected output/rubric (honest self-report)
  | 'future-server-verified'; // reserved type tag only — NOT implemented in frontend-only SPA

export interface ValidationFeedbackItem {
  readonly severity: 'pass' | 'error' | 'hint';
  readonly path?: string;    // e.g. 'spec.template.spec.containers[0].ports[0].containerPort' or 'line 12'
  readonly message: string;
}

export interface ValidationResult {
  readonly passed: boolean;
  readonly mode: ValidationMode;
  readonly summary: string;
  readonly items: readonly ValidationFeedbackItem[];
}
```

### Concrete Validator Strategies

| Strategy | Used For | How It Works | Honest Limitation |
|---|---|---|---|
| **Exact Match** | IDs, strict enums, single-choice sets | Deep equality on trimmed values or option ID sets. | Brittle for freeform text — use only where exactness matters. |
| **Normalized Text** | Fill-in-the-blank, expected output snippets | Trims whitespace, normalizes line endings (`\r\n` → `\n`), collapses internal spaces, optional case-insensitivity. | Does not understand semantics of arbitrary prose. |
| **Structured JSON / YAML Comparison** | `json-config`, `yaml-config` | Parses document (`JSON.parse` or lightweight YAML parser), reports syntax errors with line/column, then evaluates declarative `FieldRule[]` (`exists`, `equals`, `oneOf`, `matchesRegex`, `arrayContains`, `forbidden`, `crossFieldEquals` such as `service.targetPort === pod.containerPort`). | Validates static configuration structure and known invariants — does **not** prove live cluster admission or runtime image availability. |
| **CLI Command Structural Check** | `cli-command` | Shell-aware tokenizer (handles single/double quotes and `--flag=value`), validates executable + subcommands, normalizes short/long flag aliases (`-n` ≡ `--namespace`, `-f` ≡ `--filename`, `-o` ≡ `--output`), checks required flags/values and positional args regardless of flag order. | Cannot execute the command or verify live cluster state; complex shell pipes beyond declared stages are out of scope. |
| **Static Rule Validation** | `code-exercise`, `debugging`, Dockerfiles | Declarative regex / line-predicate / ordered-directive checks (e.g., `FROM` precedes `COPY`, `USER` switches off root, no hardcoded secret literal). | Static pattern matching only — never executes untrusted user code via `eval()` or `new Function()`. |
| **Manual Verification** | Open-ended explanations or local execution outputs | Shows canonical reference output + self-check rubric; records `self-reported`, never `verified`. | Relies on learner honesty; clearly labeled in UI. |

### Client-Side vs. Future Server-Side vs. Manual Verification
1. **Client-side deterministic (Primary for Practice Engine):** Instant offline-capable feedback, zero backend cost, deterministic unit tests. Explicitly scoped to static syntax, structure, and known semantic rules.
2. **Manual learner verification (Primary for Local Labs, fallback for open-ended practice):** Explicitly labeled as self-reported.
3. **Server-side / sandbox validation (Not implemented):** Engineering Atlas is frontend-only ([ADR-001](../decisions/ADR-001-frontend-only.md)). The `ValidationResult` contract is pure and serializable so a future server or local bridge could produce the same shape without rewriting Practice UI — but nothing in the design depends on it.

---

## 5. Feedback, Hints, Difficulty & Retry Model

- **Progressive hints:** Hints reveal one at a time (`Show hint 1 of 3`), starting with conceptual direction before pointing to exact fields/flags. `hintsUsed` is tracked neutrally (never penalizes completion).
- **Line-level / field-level feedback:** Validation errors point directly to the YAML/JSON path (`spec.selector.matchLabels`) or CLI flag (`missing required flag --namespace / -n`) and explain *why* the missing or wrong value fails in production, not just "Incorrect".
- **Solution reveal:** Learners can reveal the canonical reference solution after at least one attempt (or explicitly click "Show reference solution" with a confirmation toggle) to avoid getting stuck permanently.
- **Unlimited retries & Reset:** Learners can edit and re-check as many times as needed; `Reset` restores the original starter template cleanly.
- **Completion criteria:** An exercise reaches `status: 'passed'` when its deterministic validator returns `passed: true` (or `attempted` after any submission). Passing an exercise records `passed` in `progressStore.practiceResults` without locking future review or re-practice.

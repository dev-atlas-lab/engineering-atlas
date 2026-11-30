# Local Hands-on Lab Engine Specification — Engineering Atlas

**Status:** Partially Implemented (Slice C Foundation & Slice D Kubernetes Local Labs 1–6 Implemented; `blocked` status & `PersistedProgressV2` planned for Slice E; Kubernetes Labs 7–14 planned for Slice F)
**Parent Architecture:** [Learning Experience Architecture](./learning-experience-architecture.md)
**Related ADR:** [ADR-010: Practice Engine, Local Lab Evolution & Activity Decoupling](../decisions/ADR-010-practice-and-local-lab-architecture.md) (`Proposed`)
**Related Existing Spec:** [LAB_ENGINE.md](../LAB_ENGINE.md)

> **Slices C & D implemented contract:** `src/content/types.ts` implements `CommandPlatform`, extended `CommandBlock` (`description`, `platform`, `expectedOutput`, `workingDirectory`, `platformVariants`), `LabCodeSnippet`, `LabTroubleshootingItem`, `LabCleanupStep`, extended `StarterFile` (`language`), extended `LabTask`, and extended `HandsOnLab`. `src/engines/lab/hands-on-lab-view.tsx` renders all of these reusing `CodeBlock` and `src/lib/download-file.ts`, and `src/stores/progress-store.ts` fixes the premature multi-task completion bug via `computeLabStatus` + `totalTasks`/`taskIds` + `self-completed` semantics (without introducing `PersistedProgressV2`). Slice D authors Kubernetes Local Labs 1–6 (Modules 1 & 2) across `what-is-kubernetes`, `kubernetes-api-server`, `pod`, `yaml-manifests`, `deployment`, and `service` and registers the `kubernetes-local-lab-track` `LearningPath`; `blocked` status / `PersistedProgressV2` (Slice E) and Kubernetes Labs 7–14 (Slice F) remain planned.

---

## 1. Purpose & Evolution Strategy

The **Local Hands-on Lab Engine** guides learners through realistic engineering tasks executed on their **own local machines** (Docker Engine, `kind` / Minikube Kubernetes clusters, `kubectl`, `helm`, Azure CLI, AWS CLI, `curl`/`dig`/networking tools, local databases, and backend runtimes).

### Evolve `HandsOnLab` In Place — Do Not Build a Second Lab Engine

The repository already defines `HandsOnLab` in `src/content/types.ts` and renders it via `src/engines/lab/hands-on-lab-view.tsx`, powering 3 active Cloud Fundamentals labs (`run-and-inspect-a-container-locally`, `trace-dns-resolution-locally`, `inspect-a-token-lab`). Rather than introducing a parallel lab engine, this specification **evolves `HandsOnLab` and `HandsOnLabView` backward-compatibly**:

- **Zero breaking changes:** Every new field on `HandsOnLab`, `LabTask`, `CommandBlock`, `EnvironmentRequirement`, and `StarterFile` is optional so existing labs continue rendering and passing tests unchanged.
- **Close verified audit gaps first (Slice C):**
  1. Render `CommandBlock.description`, `CommandBlock.platform`, and `LabTask.expectedOutput` — currently authored in content (e.g., `src/content/cloud-fundamentals/compute/containers.ts`) but ignored by `HandsOnLabView`.
  2. Add copy-to-clipboard buttons on all commands, verify commands, and starter files, plus single-file download for starter files.
  3. Fix the premature lab-completion bug in `src/stores/progress-store.ts` (`setLabTaskCompleted` currently checks `Object.values(taskProgress).every((t) => t.completed)`, causing Task 1 completion to mark the whole lab complete before Tasks 2–N are touched) by passing explicit `totalTasks`.
  4. Restore `LessonNav` on `src/pages/lab.tsx` so learners keep concept/lesson/lab navigation context while working through a lab.

---

## 2. Frontend-Only Execution & Honesty Boundary

Engineering Atlas is a frontend-only single-page application ([ADR-001](../decisions/ADR-001-frontend-only.md)):

1. **Zero silent or automatic shell execution:** The browser SPA never runs local commands, connects to Docker sockets, queries local `kubeconfig` files, or touches user cloud accounts.
2. **Strict distinction between simulated and real execution:** Local hands-on labs always display a clear notice that tasks are performed on the learner's own environment and completion is **self-reported**.
3. **Honest status labeling:** Completing all checklists in a local lab sets its status to `self-completed` (rendered as **"Self-reported complete"**), **never** `verified` or `passed`.
4. **Future local verification bridge (explicitly out of scope):** If a future milestone ever approves an opt-in local verification companion (for example, a learner-installed CLI tool that inspects a local `kind` cluster and exports a structured JSON report for import into the browser), it must be proposed through a dedicated ADR and remain strictly optional. The core Local Lab Engine must always work 100% standalone without any companion binary.

---

## 3. Local Lab Contract *(Architecture Blueprint — Not Implemented)*

### 3.1 Lab Metadata Envelope (Eager, in `meta.ts`)

`LabMeta` remains lightweight and eager so discovery pages, `LessonNav`, and `LearningPath` views render without pulling lab bodies (ADR-007):

```ts
export interface LabMeta {
  readonly id: string;                 // globally unique across all domains
  readonly title: string;
  readonly type: 'simulation' | 'hands-on' | 'challenge';
  readonly difficulty: 'beginner' | 'intermediate' | 'advanced';
  readonly estimatedTime: string;      // e.g. '25 minutes'
  readonly shortDescription?: string;  // optional summary for path/concept cards
  readonly requiredTools?: readonly string[]; // e.g. ['docker', 'kubectl', 'kind']
}
```

### 3.2 Evolved `HandsOnLab` Body Contract (Lazy, in Concept Chunk)

```ts
export type ShellPlatform = 'bash' | 'powershell' | 'any';

export interface EnvironmentRequirement {
  readonly tool: string;               // e.g. 'kind'
  readonly minVersion?: string;        // e.g. '0.20+'
  readonly optional?: boolean;         // true for alternatives like Minikube
  readonly purpose?: string;           // why this lab needs the tool
  readonly installUrl: string;
  readonly verifyCommand: string;
  readonly verifyExpectedOutput?: string; // e.g. 'kind v0.24.0 ...'
  readonly platformVariants?: Partial<Record<ShellPlatform, string>>;
}

export interface StarterFile {
  readonly filename: string;           // relative path, e.g. 'manifests/deployment.yaml'
  readonly language?: string;          // e.g. 'yaml', 'dockerfile', 'json', 'sh'
  readonly description: string;
  readonly content: string;
}

export interface CommandBlock {
  readonly command: string;
  readonly platform?: ShellPlatform;   // rendered as shell badge / platform switcher
  readonly description: string;        // rendered above command so learner knows WHY
  readonly expectedOutput?: string;    // truncated realistic snippet
  readonly platformVariants?: Partial<Record<ShellPlatform, string>>;
}

export interface TroubleshootingItem {
  readonly id: string;
  readonly symptom: string;            // exact error or observed failure
  readonly likelyCause: string;        // underlying technical mechanism
  readonly recovery: string;           // concrete diagnostic + fix steps
  readonly diagnosticCommand?: string;
}

export interface CleanupStep {
  readonly description: string;
  readonly command: string;
  readonly platform?: ShellPlatform;
  readonly effect: string;             // e.g. 'Deletes the lab namespace and all resources inside it'
}

export interface LabTask {
  readonly id: string;                 // unique within the lab
  readonly title: string;
  readonly goal?: string;              // one-sentence outcome for this step
  readonly instructions: string;       // structured explanation (no wall of text)
  readonly commands?: readonly CommandBlock[];
  readonly expectedOutput?: string;    // rendered clearly below commands
  readonly verificationCommands?: readonly CommandBlock[];
  readonly hints: readonly string[];
  readonly troubleshooting?: readonly TroubleshootingItem[];
  readonly validationChecklist: readonly string[]; // self-checked by learner
}

export interface HandsOnLab {
  readonly overview?: string;          // scenario & architecture context
  readonly environment: readonly EnvironmentRequirement[];
  readonly workspaceTree?: string;     // optional ASCII file tree for multi-file labs
  readonly starterFiles?: readonly StarterFile[];
  readonly setupCommands?: readonly CommandBlock[];
  readonly tasks: readonly LabTask[];
  readonly troubleshooting?: readonly TroubleshootingItem[]; // lab-wide failure modes
  readonly cleanupInstructions?: string; // retained for backward compatibility
  readonly cleanupSteps?: readonly CleanupStep[]; // structured copyable cleanup
  readonly furtherChallenges?: readonly string[]; // optional extension prompts
}
```

> **Authoring guardrail:** Every `HandsOnLab` must include:
> 1. At least one `EnvironmentRequirement` with a runnable `verifyCommand`.
> 2. Concrete expected outputs (command-level or task-level) so learners know what healthy state looks like.
> 3. Explicit verification commands (`verificationCommands` or final verification task) that teach the learner *how engineers prove state*, not just how to run mutations.
> 4. Cleanup instructions (`cleanupSteps` or `cleanupInstructions`) so local clusters, containers, files, or cloud resources are not left behind.

---

## 4. Local Lab Lifecycle & Learner Workflow

Every Local Hands-on Lab follows a predictable **6-phase lifecycle**:

```text
1. Orient & Prerequisites
   └── Read scenario, learning objectives, difficulty, time, and concept/tool prerequisites
         │
         ▼
2. Environment Check & Setup
   └── Run tool verifyCommands, inspect workspace tree, copy/download starter files, run setupCommands
         │
         ▼
3. Guided Execution (Ordered Tasks 1..N)
   └── For each task:
       • Understand the goal (why, not blind copy-paste)
       • Run copyable command(s) (with shell selector if bash/PowerShell differ)
       • Compare local terminal output against Expected Output
       • Expand progressive hints or Troubleshooting accordions only if stuck
         │
         ▼
4. Self-Verification
   └── Run explicit verificationCommands and tick each validationChecklist item honestly
         │
         ▼
5. Cleanup
   └── Run structured cleanupSteps to delete temporary namespaces, containers, or files
         │
         ▼
6. Reflect & Extend
   └── Review key takeaways, try optional furtherChallenges, or move to next lab/concept
```

---

## 5. UX Design for `HandsOnLabView`

To prevent long labs from feeling like unnavigable walls of text on desktop (`1440×900`) or mobile (`390×844`):

| Zone | UX Behavior |
|---|---|
| **Lab Header** | Title, `Local Hands-on` badge, difficulty, estimated time, explicit **"Self-reported — runs on your machine"** badge, and overall progress bar (`Completed X / N tasks`). |
| **Action Bar** | Optional **"Mark Blocked / Need Review"** toggle (records `status: 'blocked'` so learner can revisit later) and **"Reset Lab Progress"** button (with inline confirmation, never silent data loss). |
| **Environment & Setup Panel** | Table/cards of required tools with version, install doc link, copyable `verifyCommand`, and shell selector (`Bash / macOS / Linux` vs. `PowerShell`) when `platformVariants` are present. |
| **Starter Files Panel** | Tabbed file viewer using shared `CodeBlock` with **Copy file** and **Download file** (`Blob` download — purely client-side, zero server needed) plus optional workspace file tree preview. |
| **Task Stepper / Cards** | Ordered task cards with step numbers and completion checkmarks. On mobile, completed tasks collapse cleanly with a summary line while the active task stays expanded. Each command block shows `description` above the copyable command, optional `expectedOutput` in a distinct muted output frame, and `verificationCommands` clearly labeled **"Verify your result"**. |
| **Progressive Hints & Troubleshooting** | Collapsed by default (`<details>` or accessible disclosure buttons). Hints reveal one at a time (`Show Hint 1 of 3`). Troubleshooting entries are keyed by exact symptom (`ErrImagePull`, `CrashLoopBackOff`, `Pending PVC`, `Port already in use`) showing **Likely Cause** + **Diagnostic Command** + **Recovery**. |
| **Cleanup Section** | Always visible at the bottom of the lab with copyable `cleanupSteps` and explicit `effect` notes so learners clean up safely without accidentally deleting unrelated local resources. |

---

## 6. Minimal Lab Progress State Model

Local lab progress lives inside `progressStore` (`PersistedProgressV2`, see [ADR-011](../decisions/ADR-011-learning-progress-and-path-model.md)):

| Status | Meaning | Transition Trigger |
|---|---|---|
| `not-started` | Learner has not checked any item or started the lab. | Default / after Reset. |
| `in-progress` | At least one checklist item or task is marked, but fewer than `totalTasks` are completed. | Checking any checklist item, verification item, or completing `< totalTasks`. |
| `blocked` | Learner hit an environment or troubleshooting blocker and flagged the lab to revisit. | Explicit learner toggle ("Mark as blocked / revisit later"); cleared automatically when progress resumes or completed. |
| `self-completed` | All `totalTasks` in the lab have been marked complete by the learner. | `completedTaskCount === totalTasks && totalTasks > 0`. |

**Why there is no `verified` state for Local Labs:**
- Checking a box in the browser proves learner intent, not cluster state.
- Distinguishing `self-completed` (Local Labs) from automated `passed` (deterministic `Practice` exercises and `SimulationLab` validation rules) preserves platform credibility and upholds `CLAUDE.md` / `AGENTS.md` honesty rules.

---

## 7. Provider-Neutral & Multi-Domain Reusability

Nothing in `HandsOnLab` or `HandsOnLabView` hardcodes Kubernetes, Docker, Azure, or AWS. Every domain supplies its own `EnvironmentRequirement[]`, `StarterFile[]`, `CommandBlock[]`, `TroubleshootingItem[]`, and `CleanupStep[]`:

| Domain | Typical `EnvironmentRequirement` | Typical `StarterFile` | Typical Verification & Cleanup |
|---|---|---|---|
| **Kubernetes** *(First reference track)* | Docker Desktop / Engine, `kubectl`, `kind` (or Minikube), `helm` | Pod/Deployment/Service/Ingress/RBAC YAML manifests | `kubectl get/describe/logs/auth can-i`, `curl`; `kubectl delete namespace <lab-ns>` or `kind delete cluster` |
| **Docker & Containers** | Docker Engine / Docker Desktop | `Dockerfile`, `.dockerignore`, `compose.yaml` | `docker ps`, `docker inspect`, `docker logs`, `curl`; `docker rm -f` / `docker compose down -v` |
| **Cloud CLI (Azure / AWS / GCP)** | `az` CLI, `aws` CLI, `gcloud` CLI *(user's own sandbox account — explicit cost/permissions warning)* | Bicep / ARM / CloudFormation / IAM policy JSON | `az resource show`, `aws iam simulate-principal-policy`; `az group delete` / `aws cloudformation delete-stack` |
| **Networking** | `curl`, `dig`, `openssl`, `ss` / `nc` | Nginx/Envoy config, test TLS cert script | `dig +trace`, `curl -v`, `openssl s_client`; stop local container / remove temp files |
| **Databases** | Docker (Postgres/Redis container), `psql` / `redis-cli` | `schema.sql`, `seed.sql`, `queries.sql` | `EXPLAIN ANALYZE`, row-count & lock queries; `docker rm -f` |
| **Backend & Distributed Systems** | Node.js / Go / Python, Docker Compose, `curl` | Minimal service code, `compose.yaml` | Health/metrics endpoints, fault-injection curl tests; `docker compose down` |

> **Cloud-cost safety rule for future Cloud CLI labs:** Any future lab that instructs a learner to create real cloud resources in Azure, AWS, or GCP MUST carry an explicit top-level **Cloud Resource & Cost Warning** in `overview` and mandatory `cleanupSteps` to tear down billable resources (for example, deleting the dedicated Resource Group or stack).

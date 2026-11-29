# Learning Experience Architecture — Lesson, Practice & Local Lab System

**Status:** Proposed Architecture
**Scope:** Multi-domain learning experience model for Engineering Atlas (Cloud Providers, Docker, Kubernetes, Networking, Databases, Backend Engineering, Distributed Systems).
**Related Specifications:**
- [Practice Engine & Validation Specification](./practice-and-validation-spec.md)
- [Local Hands-on Lab Engine Specification](./local-lab-spec.md)
- [Kubernetes Local Lab Track](./kubernetes-local-lab-track.md)
- [ADR-010: Practice Engine, Local Lab Evolution & Activity Decoupling](../decisions/ADR-010-practice-and-local-lab-architecture.md) (`Proposed`)
- [ADR-011: Learning Progress Schema & Learning Path Model](../decisions/ADR-011-learning-progress-and-path-model.md) (`Proposed`)

---

## 1. Current State Audit (Verified Against Codebase)

Before proposing new capabilities, the live repository (`origin/main` at `ecfb3f9`) was audited directly against earlier M0/M1 design docs (`docs/ARCHITECTURE.md`, `docs/CONTENT_MODEL.md`, `docs/LAB_ENGINE.md`). Several important differences exist between the older design docs and the implemented codebase.

### 1.1 What Already Exists and Should Be Reused

| Subsystem | Actual Implementation Files | Current Capabilities | Reuse Decision |
|---|---|---|---|
| **Content Metadata / Body Split (ADR-007)** | `src/content/types.ts`, `src/content/cloud-fundamentals/index.ts`, `src/content/cloud-fundamentals/concept-loaders.ts`, `src/hooks/use-concept-content.ts` | Eager metadata (`Domain > Category > ConceptMeta > LessonMeta[] / LabMeta[]`), per-concept lazy `import()` chunks (`ConceptContentModule`), strict ID parity tests, caching & error recovery (`ContentLoadError`). | **Reuse and extend.** Preserve eager metadata / lazy body discipline and existing concept/lesson/lab IDs. |
| **Visualization Engine (ADR-008 & ADR-009 Slices 0–3)** | `src/engines/visualization/` (`scene-renderer.tsx`, `visualization-region.tsx`, `svg/*`, `react-flow-scene.tsx`, `visual-resolver.ts`, `assets/asset-registry.ts`) | Declarative SVG topology & sequence scenes, timeline stepping, component inspector, lazy React Flow opt-in, and provider visual model + 13 curated Kubernetes SVGs (ADR-009 still `Proposed`). | **Reuse unchanged.** Lessons and practice scenarios can reference `SceneDefinition` directly. |
| **Deterministic Simulation Engine** | `src/engines/simulation/` (`types.ts`, `use-simulation.ts`, `parameter-control.tsx`), `src/engines/lab/bind-simulation.tsx`, `src/engines/lab/simulation-lab-view.tsx` | Pure deterministic step-forward/back/reset simulations with parameter controls and rule validation; powers all 19 Kubernetes labs and Cloud simulation labs. | **Reuse unchanged.** Simulations remain distinct from Local Labs and Practice exercises. |
| **Lab Engine Views** | `src/engines/lab/` (`hands-on-lab-view.tsx`, `challenge-lab-view.tsx`, `lab-prerequisites.tsx`, `simulation-lab-view.tsx`) | Renders three `LabType`s: `simulation`, `hands-on` (environment, starter files, tasks, commands, checklists, hints, cleanup, honest self-reported notice), and `challenge` (multi-decision trade-off evaluation with per-option feedback). | **Evolve `HandsOnLab` / `HandsOnLabView` in place** rather than building a second lab engine. |
| **Assessment / Knowledge Check** | `src/engines/assessment/knowledge-check.tsx` | Renders `single-choice`, `multi-select`, and `scenario` questions with per-option explanations and objective tags; writes correctness to `progressStore`. | **Reuse for conceptual checks**; keep distinct from interactive syntax/config/CLI practice. |
| **Local Progress Store (ADR-006)** | `src/stores/progress-store.ts` (`idb-keyval`) | Single Zustand store persisted to IndexedDB (`engineering-atlas-progress`), race-safe merge on async load, private-browsing fallback. | **Evolve in place** with a versioned schema (`schemaVersion: 2`) rather than adding new global stores. |
| **Navigation & Layout Shell** | `src/app/routes.tsx`, `src/app/layout/` (`app-shell.tsx`, `sidebar.tsx`, `lesson-nav.tsx`, `header.tsx`), `src/app/breadcrumbs.ts` | Two-level navigation: Level 1 `Sidebar` stops cleanly at Category; Level 2 `LessonNav` lists a concept's lessons and labs with completion indicators. | **Reuse and refine** without expanding Level 1 sidebar into lessons/exercises/steps. |

### 1.2 Architectural Limitations, Bugs & Gaps Found in Code

1. **No Practice Engine exists:** There is no interactive exercise system for YAML/JSON authoring, CLI command construction, fill-in-the-blank syntax, ordering/matching, code reading/modification, or debugging drills. `KnowledgeCheck` (`src/engines/assessment/knowledge-check.tsx`) only supports radio/checkbox options, locks permanently after submission (no retry), offers no hints, and never hydrates prior answers from `progressStore`.
2. **`HandsOnLabView` (`src/engines/lab/hands-on-lab-view.tsx`) has concrete rendering and UX gaps:**
   - Only 3 hands-on labs exist across the entire repo — all in Cloud Fundamentals (`run-and-inspect-a-container-locally` in `compute/containers.ts`, `trace-dns-resolution-locally` in `networking/`, `inspect-a-token-lab` in `identity-and-access-management/`). **Zero** hands-on labs exist in Kubernetes Fundamentals (all 19 Kubernetes labs are browser simulations).
   - `CommandBlock.description` and `CommandBlock.platform` (`src/content/types.ts:137-142`) and `LabTask.expectedOutput` (`src/content/types.ts:156`) are authored in content (e.g., `containers.ts:285-287`) but **never rendered** by `HandsOnLabView`.
   - No copy-to-clipboard buttons on commands, verify commands, or starter files; no starter-file download; no structured troubleshooting (`symptom / cause / recovery`), separate verification commands, or structured cleanup commands.
3. **Premature lab completion bug in `progress-store.ts`:** `setLabTaskCompleted` (`src/stores/progress-store.ts:157-169`) computes `Object.values(taskProgress).every((t) => t.completed)`. Because `taskProgress` only holds tasks the learner has interacted with so far, completing Task 1 alone immediately marks the entire lab `completed` even when Tasks 2–N have never been touched.
4. **Conflated lesson completion and missing Resume state:**
   - `LessonPage` (`src/pages/lesson.tsx:19-21`) calls `markLessonComplete(lesson.id)` immediately on mount — viewing a page for 1 second counts identically to mastering its exercises.
   - `HomePage` (`src/pages/home.tsx`) has no "Continue / Resume learning" card (despite `progress-store.ts:7` referencing one), and `progressStore` tracks neither `lastVisited` nor timestamps.
5. **Broken context on `LabPage`:** `LabPage` (`src/pages/lab.tsx`) omits `LessonNav`, leaving only a bottom `← Back to {concept.title}` link, whereas `ConceptPage` and `LessonPage` render `LessonNav` alongside the workspace.
6. **Unused metadata & plain code blocks:**
   - `ConceptMeta.prerequisites` and `relatedConcepts` are validated in tests but **never rendered** on `ConceptPage`, `CategoryPage`, or `DomainPage`.
   - `LessonContent` (`src/components/lesson-content.tsx:29-37`) renders `{ type: 'code' }` as plain `<pre><code>` without copy controls or syntax highlighting (`block.language` is ignored).
7. **Multi-domain coupling in `src/content/cloud-fundamentals/`:** `domains`, `findDomain`, `findCategory`, `findConcept`, `findConceptById`, and `conceptLoaders` live under `src/content/cloud-fundamentals/index.ts` and `concept-loaders.ts`, even though they already register and load `kubernetes-fundamentals` as well. Adding Docker, Networking, Databases, or Backend domains inside `cloud-fundamentals/` would worsen coupling.
8. **Missing `LearningPath` layer:** The current hierarchy (`Domain > Category > Concept > Lesson / Lab`) works well for reference browsing, but provides no cross-category curated sequence (for example, a progressive 14-lab Kubernetes Local Hands-on Track spanning setup, workloads, networking, storage, security, and troubleshooting).
9. **Zero parsing or syntax-highlighting dependencies in `package.json`:** Current dependencies (`react`, `react-router`, `zustand`, `idb-keyval`, `lucide-react`, `@xyflow/react`, `clsx`, `tailwind-merge`, `class-variance-authority`) include no YAML parser and no syntax highlighter. Any dependency addition requires explicit ADR-005 evaluation.

### 1.3 Backward-Compatibility Contracts That Must Be Preserved

- **Existing URLs (`src/app/routes.tsx`):** `/`, `/:domainId`, `/:domainId/:categoryId`, `/:domainId/:categoryId/:conceptId`, `/:domainId/:categoryId/:conceptId/:lessonId`, and `/:domainId/:categoryId/:conceptId/labs/:labId` must never break.
- **Global ID uniqueness:** `ConceptMeta.id`, `LessonMeta.id`, and `LabMeta.id` remain globally unique across all domains because persisted browser progress is keyed by bare ID.
- **ADR-007 lazy loading:** Eager metadata files (`index.ts`, `meta.ts`) must never import lesson, practice, lab, or simulation bodies.
- **Existing content modules:** All 30 active Cloud Fundamentals concepts, 100+ Kubernetes concepts, 19 Kubernetes simulation labs, 3 existing Cloud hands-on labs, and all challenge labs must continue working unchanged with zero mandatory rewrite.
- **Hard platform constraints (ADR-001):** Frontend-only SPA, local browser persistence only, deterministic simulations, English-only content, zero silent shell execution on the learner's machine.

---

## 2. Learning Experience Model

### 2.1 The Learning Loop & Flexible 7-Stage Journey

Engineering Atlas organizes learning around five core learner actions:

**Learn → Visualize → Practice → Build → Verify**

Operationalized across seven **optional, composable learning stages**:

| # | Stage | Purpose | Primary Engine / Surface | Required? |
|---|---|---|---|---|
| 1 | **Learn** | Conceptual foundation, problem statement, why the mechanism exists. | Lesson sections (`LessonContent`) | Yes (core entry) |
| 2 | **Understand Internals** | Runtime behavior, architecture, failure modes, provider mechanics. | Lesson sections + `ProviderDetailsView` | Optional (as topic warrants) |
| 3 | **Visualize** | Architecture topologies, protocol sequences, state transitions, simulations. | `VisualizationRegion` (SVG / lazy React Flow) + `SimulationLabView` | Optional |
| 4 | **Practice** | Short, focused browser exercises on syntax, YAML/JSON, CLI, code, debugging. | **Practice Engine** (`src/engines/practice/`) | Optional |
| 5 | **Hands-on Lab** | Multi-step practical tasks run by the learner in their own local terminal/cluster. | **Local Lab Engine** (`HandsOnLabView`, evolved) | Optional |
| 6 | **Challenge** | Open-ended engineering trade-off decisions or multi-requirement troubleshooting tasks. | `ChallengeLabView` / capstone local labs | Optional |
| 7 | **Verify & Review** | Self-validation checklists, deterministic exercise checks, conceptual knowledge checks, spaced revisit of weak areas. | `KnowledgeCheck` + Practice validation + Local Lab self-check + Progress summary | Recommended per concept |

**Flexibility rules:**
- **No forced template:** A short conceptual lesson (e.g., *Desired State vs. Actual State*) may include only *Learn + Visualize + Knowledge Check*. A practical Kubernetes concept (e.g., *Deployments*) may include *Learn + Visualize + Practice (YAML & `kubectl` drills) + Simulation + Local Hands-on Lab*.
- **Progressive depth:** Beginners can complete Learn → Practice → Guided Local Lab without being overwhelmed; experienced engineers can jump directly to Internals, Practice drills, or Local Labs (navigation never hard-locks content).

### 2.2 Proposed Extensible Domain Model

To evolve cleanly without breaking `src/content/types.ts`, the domain model adds **activity references**, **learning objectives with stable IDs**, **practice definitions**, **enhanced local lab definitions**, and a **Learning Path overlay** while preserving the existing `Domain > Category > Concept` tree:

```text
Domain (reference hierarchy — browsable)
  └── Category (cohesive topic group)
        └── Concept (provider-independent engineering concept)
              ├── Lesson(s)          ──refs──▶ VisualizationRef, PracticeActivityRef[], LabRef[]
              ├── PracticeSet(s)     (lazy, owned by concept or shared activity module)
              └── Lab(s)             (simulation | hands-on | challenge)

LearningPath (optional curated sequence overlay — spans categories or domains)
  └── LearningModule (ordered stage/milestone inside a path)
        └── PathItemRef (lesson | practice | lab | concept — by globally unique ID)
```

#### Illustrative TypeScript Domain Contracts *(Architecture Blueprint — Not Implemented)*

```ts
// --- Stable Learning Objectives & Prerequisites -----------------------------

export interface LearningObjective {
  readonly id: string;            // stable ID, e.g. 'k8s-pod-define-manifest'
  readonly statement: string;     // measurable outcome
}

export type PrerequisiteRef =
  | { readonly type: 'concept'; readonly conceptId: string; readonly label: string; readonly reason?: string }
  | { readonly type: 'lesson'; readonly lessonId: string; readonly label: string; readonly reason?: string }
  | { readonly type: 'lab'; readonly labId: string; readonly label: string; readonly reason?: string }
  | { readonly type: 'tool'; readonly tool: string; readonly version?: string; readonly installUrl: string; readonly verifyCommand: string }
  | { readonly type: 'knowledge'; readonly label: string; readonly description: string };

// --- Reusable Activity References (Lightweight, Eager-Safe) -----------------

export interface PracticeActivityRef {
  readonly practiceId: string;    // globally unique PracticeSet or Exercise ID
  readonly title: string;         // display label for inline callout / nav
  readonly placement?: 'inline' | 'end-of-lesson';
  readonly recommended?: boolean;
}

export interface LabRef {
  readonly labId: string;         // references LabMeta.id (same concept or cross-concept)
  readonly title: string;
  readonly type: 'simulation' | 'hands-on' | 'challenge';
  readonly relation: 'primary' | 'follow-up' | 'prerequisite';
}

export interface VisualizationRef {
  readonly sceneId: string;       // references a SceneDefinition in a concept's *.scenes.ts
  readonly caption?: string;
}

// --- Lesson & Completion Criteria -------------------------------------------

export type LessonKind =
  | 'concept'         // existing: foundational mental model & internals
  | 'provider'        // existing: Azure / AWS / provider-specific implementation
  | 'comparison'      // existing: honest multi-provider architectural comparison
  | 'practical'       // new: syntax, configuration, CLI, guided walkthrough
  | 'troubleshooting'; // new: failure diagnosis, symptoms, investigation workflow

export interface LessonCompletionCriteria {
  readonly mode: 'viewed' | 'knowledge-check-attempted' | 'practice-completed';
  readonly requiredPracticeIds?: readonly string[];
}

export interface LessonMeta {
  readonly id: string;
  readonly title: string;
  readonly kind: LessonKind;
  readonly providerId?: ProviderId;
  readonly estimatedMinutes?: number;
  readonly difficulty?: 'beginner' | 'intermediate' | 'advanced';
  readonly hasPractice?: boolean; // lightweight eager hint for UI badges
}

export interface LessonBody {
  // Backward-compatible: string[] continues working; LearningObjective[] enables per-objective tracking
  readonly learningObjectives: readonly (string | LearningObjective)[];
  readonly analogy?: string;
  readonly sections: readonly LessonSection[];
  readonly providerDetails?: ProviderImplementationDetails;
  readonly visualization?: SceneDefinition;          // existing inline scene
  readonly visualizationRefs?: readonly VisualizationRef[]; // optional multi-scene support
  readonly practiceRefs?: readonly PracticeActivityRef[];
  readonly labRefs?: readonly LabRef[];
  readonly knowledgeCheck?: readonly KnowledgeCheckQuestion[];
  readonly completionCriteria?: LessonCompletionCriteria;
  readonly furtherReading?: readonly ReferenceLink[];
}

// --- Learning Path Overlay (Curated Sequence Across Categories) -------------

export type PathItemRef =
  | { readonly kind: 'concept'; readonly id: string; readonly optional?: boolean }
  | { readonly kind: 'lesson'; readonly conceptId: string; readonly id: string; readonly optional?: boolean }
  | { readonly kind: 'practice'; readonly conceptId: string; readonly id: string; readonly optional?: boolean }
  | { readonly kind: 'lab'; readonly conceptId: string; readonly id: string; readonly optional?: boolean };

export interface LearningModule {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly objectives: readonly string[];
  readonly items: readonly PathItemRef[];
}

export interface LearningPath {
  readonly id: string;            // e.g. 'kubernetes-local-lab-track'
  readonly domainId: string;      // primary domain (or 'multi-domain')
  readonly title: string;
  readonly description: string;
  readonly difficulty: 'beginner' | 'intermediate' | 'advanced';
  readonly estimatedHours: number;
  readonly prerequisites?: readonly PrerequisiteRef[];
  readonly modules: readonly LearningModule[];
}
```

#### Ownership Boundaries & Activity Decoupling

| Artifact | Owned By | Bundling & Loading (ADR-007) |
|---|---|---|
| `Domain`, `Category`, `ConceptMeta`, `LessonMeta`, `PracticeMeta`, `LabMeta`, `LearningPath` | Eager curriculum metadata (`src/content/registry.ts` + per-domain `meta.ts` / `paths.ts`) | Eager entry bundle (titles, IDs, counts, order only — **zero bodies**). |
| `LessonBody` | Concept content module (`<category>/<concept>.ts`) | Lazy per-concept chunk. References practices and labs by ID (`practiceRefs`, `labRefs`) rather than embedding their full definitions inline. |
| `PracticeSet` / `ExerciseDefinition` | Concept's `practices/` file (`<concept>.practices.ts`) or domain-level shared practice module, registered in `ConceptContentModule.practices` | Lazy per-concept chunk (or lazy shared practice loader if reused across multiple concepts). Never imported by eager metadata. |
| `LabBody` (`HandsOnLab`, `SimulationLab`, `ChallengeLab`) | Concept's `labs/` file (`<concept>.labs.ts`) or domain-level lab module, registered in `ConceptContentModule.labs` | Lazy per-concept chunk. A lesson links to a lab via `labRefs` without duplicating commands or starter files. |
| `SceneDefinition` | Concept/domain `*.scenes.ts` | Lazy chunk alongside the concept that renders it. |

**Why reference instead of embed?**
1. Multiple lessons (and a `LearningPath`) can point to the same YAML drill or local lab without duplicating authoring data or breaking progress keys.
2. Practice sets and local labs can be unit-tested, schema-validated, and opened independently (dedicated practice drawer/panel or lab route) while still appearing inline at the exact moment a lesson needs them.
3. Lesson files stay concise and readable instead of turning into 1,500-line monoliths.

### 2.3 Lesson Types Recommendation (Smallest Useful Set)

Evaluating the 7 candidate types against Engineering Atlas's existing `LessonKind = 'concept' | 'provider' | 'comparison'`:

- **Keep existing 3:** `concept`, `provider`, `comparison` (100% backward-compatible with all existing lessons and tests).
- **Add only 2 new kinds:**
  - `practical` — covers configuration, syntax, CLI workflows, and guided tutorials (replaces splitting "configuration", "guided tutorial", and "practical project" into three overlapping tags; projects are modeled as capstone `HandsOnLab`s, not lessons).
  - `troubleshooting` — dedicated failure-diagnosis lessons organized around symptoms, diagnostic commands, root-cause isolation, and recovery.
- **Do NOT add** `deep-dive` or `architecture` as separate `LessonKind` values: in Engineering Atlas, *every* concept lesson already covers internals and architecture (per `AGENTS.md` §6), and difficulty/depth is better represented by `difficulty` and `estimatedMinutes` metadata rather than inflating taxonomy.

**Final recommended `LessonKind` union (5 values):** `'concept' | 'provider' | 'comparison' | 'practical' | 'troubleshooting'`.

---

## 3. Component & Engine Architecture

```text
src/
├── content/
│   ├── types.ts                      # Domain, Lesson, Practice, Lab, Path contracts
│   ├── registry.ts                   # Domain-neutral eager index (extracts shared exports from cloud-fundamentals/index.ts)
│   ├── loaders.ts                    # Domain-neutral lazy concept/activity loader registry
│   ├── cloud-fundamentals/           # Re-exports registry helpers for backward compatibility
│   └── kubernetes-fundamentals/      # + paths.ts (Kubernetes Local Lab Track) & local labs
├── engines/
│   ├── visualization/                # Existing SVG + lazy React Flow + ADR-009 visual resolver
│   ├── simulation/                   # Existing deterministic browser simulations
│   ├── assessment/                   # Existing conceptual KnowledgeCheck (enhanced with retry + persisted state)
│   ├── practice/                     # NEW: Practice Engine (exercises, validators, feedback, hints)
│   └── lab/                          # EVOLVED: SimulationLabView, HandsOnLabView (Local Lab Engine), ChallengeLabView
├── components/
│   ├── code-block.tsx                # NEW shared primitive: syntax-highlighted, copyable, resettable code/command display
│   └── lesson-content.tsx            # Reuses shared CodeBlock; renders optional inline PracticeCallout / LabCallout
└── stores/
    └── progress-store.ts             # Single Zustand store (ADR-006), evolved to schemaVersion: 2 in IndexedDB
```

### Clear Boundary Between the Four Interactive Engines

| Engine | Primary Pedagogical Role | Learner Input | Validation Mode |
|---|---|---|---|
| **Visualization Engine** | Show structure, flows, and stepped lifecycles. | Inspect nodes, scrub timeline. | None (observational). |
| **Simulation Engine** | Explore deterministic system behavior under changing parameters/failures. | Sliders, toggles, step/replay controls. | Automated state-rule assertions against simulated state. |
| **Assessment Engine (`KnowledgeCheck`)** | Verify conceptual understanding after reading. | Single-choice, multi-select, scenario options. | Deterministic option matching + per-option explanations. |
| **Practice Engine (NEW)** | Build fluency with syntax, YAML/JSON config, CLI commands, code reading, debugging. | Text, structured YAML/JSON edits, command assembly, ordering/matching, fault identification. | Client-side deterministic validators (normalized text, parsed AST/field rules, CLI token/flag parser, static rules) + progressive hints & unlimited retries. |
| **Local Lab Engine (`HandsOnLab`)** | Execute real infrastructure tasks on the learner's own machine. | Learner runs commands locally, inspects real output, checks off steps/verification items. | **Manual self-reported verification** (honesty rule: never claimed as platform-verified). |

---

## 4. UX and Navigation Architecture

### 4.1 Three-Level Navigation (Zero Sidebar Bloat)

Preserve Engineering Atlas's clean information architecture (`M1B_DESIGN_DECISIONS.md` §1) while making Practices, Local Labs, and Learning Paths first-class:

1. **Level 1 — Global Sidebar (`src/app/layout/sidebar.tsx`):**
   - Keeps **Domains → Categories** ONLY.
   - Adds a compact top-level **Tracks / Learning Paths** entry (or a "Tracks" link per domain header) without ever listing individual concepts, lessons, exercises, or lab steps in the sidebar.
   - Displays subtle per-category progress fraction (e.g., `3/5`) on expanded desktop view only.
2. **Level 2 — Context Navigation (`LessonNav` on `ConceptPage`, `LessonPage`, AND `LabPage`):**
   - **Restore `LessonNav` on `LabPage` (`src/pages/lab.tsx`)** so learners switching between a lesson, its practice set, and its local lab never lose place or context.
   - Groups a concept's items cleanly in sequence:
     - Lessons (numbered with completion dot / check)
     - Practice sets (distinct icon + `Practice` chip + solved count, e.g. `2/3`)
     - Labs (distinct badges differentiating `Sim`, `Local Lab`, and `Challenge`, plus status dot: empty / half-filled `in-progress` / filled `completed`)
   - When entered from a **Learning Path** (`?path=kubernetes-local-lab-track` or `/paths/:pathId`), a compact path banner above the workspace shows `Module 2 of 5 · Lab 3 of 14` with Previous/Next links along the track — without replacing the concept's own `LessonNav`.
3. **Level 3 — In-Page Learning Workspace:**
   - **Concept Overview (`ConceptPage`):** Renders **Prerequisites** (clickable links to prerequisite concepts with completion badges so learners immediately see gaps), learning objectives, estimated time, difficulty, and direct entry points for Lessons, Practice, and Labs.
   - **Lesson Workspace (`LessonPage`):** Flow reads naturally top-to-bottom: Header (title, kind badge, difficulty, duration) → Learning Objectives → Visualization → Lesson Sections (with copyable syntax-highlighted code blocks) → Embedded Practice Drills (compact collapsible or inline cards for `placement: 'inline'`) or End-of-Lesson Practice section → Knowledge Check → "Apply this locally" Lab handoff card linking directly to the concept's `HandsOnLab` or `SimulationLab`.
   - **Home Page (`HomePage`):** Adds a single clean **Continue Learning** card powered by `progressStore.lastVisited` (resuming the exact lesson, practice exercise, or local lab step where the learner left off) plus a **Guided Tracks** section surfacing Learning Paths alongside Learning Domains.

### 4.2 Responsive & Narrow-Screen Behavior (`390×844` and `1440×900`)

- **Mobile (`< lg`):** Level 1 sidebar remains a slide-over drawer; Level 2 `LessonNav` stays a compact horizontal scrollable pill strip (already implemented in `lesson-nav.tsx:35`), keeping lesson/practice/lab switching one tap away.
- **Code & YAML editors on narrow screens:** Single-column stacked layout (prompt & starter template above, editor/validation feedback below), horizontal scroll contained inside `<pre>` / editor box (`overflow-x-auto`) so the page never overflows horizontally, and large touch-friendly Copy / Reset / Check buttons (`≥ 40 px` tap target).
- **Local Lab steps on narrow screens:** Collapsible step cards so learners reading instructions on a tablet/phone beside a laptop terminal can focus on one step at a time without scrolling past completed steps.

---

## 5. Progress and Learning Analytics Model (Frontend-Only)

### 5.1 Four Distinct Learning Signals

Engineering Atlas explicitly separates four concepts that many platforms conflate:

| Dimension | Meaning | Source of Truth | Example |
|---|---|---|---|
| **Completion** | Learner reached/finished an item (`viewed` for passive reading; `self-completed` for local labs). | Route view or learner self-report. | Opened lesson; checked off all local lab tasks. |
| **Correctness** | Learner produced a valid answer on a deterministic check. | Client-side Practice Validator or `KnowledgeCheck`. | Passed YAML manifest validator on attempt 2; answered 3/4 knowledge-check questions correctly. |
| **Mastery** | Derived, non-gamified readiness indicator across a concept or module. | Computed selector (not stored redundantly): lessons viewed + knowledge checks passed + required practice exercises solved. | Concept shows "Practiced (4/4 checks passed)" vs. "Read only". |
| **Verification** | Independent automated confirmation against real execution or deterministic engine. | Only `SimulationLab` (engine rules) and deterministic `Practice` exercises earn automated pass status. **Local Labs are ALWAYS `self-completed`, never `verified`**, unless a future opt-in local bridge independently checks them. | UI displays `Self-reported complete` for Local Labs vs. `Passed` for YAML/CLI practice. |

No XP points, streaks, leaderboards, or badges — progress indicators exist purely to help engineers navigate, resume, and identify weak areas to revisit.

### 5.2 Persisted Schema Evolution (`progressStore` v2)

Building on `src/stores/progress-store.ts` (Zustand + `idb-keyval`, single key `'engineering-atlas-progress'`):

```ts
export interface PersistedProgressV2 {
  readonly schemaVersion: 2;
  readonly completedLessons: Record<string, { readonly status: 'viewed' | 'completed'; readonly updatedAt: string }>;
  readonly completedObjectives: Record<string, true>; // keyed by LearningObjective.id
  readonly knowledgeCheckResults: Record<string, Record<string, {
    readonly correct: boolean;
    readonly attempts: number;
    readonly lastAttemptAt: string;
  }>>;
  readonly practiceResults: Record<string, {
    readonly exerciseId: string;
    readonly status: 'not-started' | 'attempted' | 'passed';
    readonly attempts: number;
    readonly hintsUsed: number;
    readonly lastSubmittedAt?: string;
  }>;
  readonly labs: Record<string, {
    readonly labId: string;
    readonly status: 'not-started' | 'in-progress' | 'blocked' | 'self-completed';
    readonly totalTasks: number; // fixes the premature-completion bug in v1!
    readonly startedAt?: string;
    readonly updatedAt?: string;
    readonly completedAt?: string;
    readonly taskProgress: Record<string, {
      readonly taskId: string;
      readonly completed: boolean;
      readonly checklist: Record<string, boolean>;
      readonly verificationChecked: Record<string, boolean>;
    }>;
  }>;
  readonly lastVisited?: {
    readonly path: string;
    readonly kind: 'lesson' | 'practice' | 'lab' | 'concept';
    readonly title: string;
    readonly timestamp: string;
  };
}
```

**Backward-compatible v1 → v2 migration:** On `load()`, if stored data has no `schemaVersion` (existing v1 shape `{ completedLessons: Record<string, true>, knowledgeCheckResults: Record<string, Record<string, boolean>>, labs }`), a pure migration function upgrades it in memory before merging with any pre-load writes and persists v2 back to IndexedDB — losing zero learner progress.

**Persistence limitations & future migration path:**
- IndexedDB is origin- and browser-profile-scoped; clearing site data or switching machines loses local progress, and private browsing falls back to session memory.
- **Recommended frontend-only safeguard (Slice E):** Add a simple **Export / Import Progress JSON** control in settings/header (validating `schemaVersion`) so learners can back up or move progress across machines without introducing a backend or authentication.
- If a backend account system is ever approved via a future ADR, `PersistedProgressV2` (with per-record `updatedAt` timestamps) provides a clean sync payload without rewriting UI consumers.

---

## 6. Architecture Decisions & Technical Constraints Evaluation

| # | Decision Area | Evaluation & Recommendation |
|---|---|---|
| 1 | **Lesson content vs. reusable activity definitions** | Lessons reference practices (`practiceRefs`) and labs (`labRefs`) by globally unique ID; definitions live in dedicated concept/domain modules inside lazy chunks (ADR-007). Avoids duplication and keeps lesson files maintainable. |
| 2 | **Practice Engine vs. Assessment Engine** | Keep `KnowledgeCheck` focused on concise conceptual comprehension (enhanced with retry + persisted hydration) and build `src/engines/practice/` for skill-building interactive exercises (YAML/JSON/CLI/code/debugging/ordering). Share feedback UI primitives, not bloated monolithic components. |
| 3 | **Lab Engine vs. Simulation Engine** | Keep `SimulationEngine` strictly for browser-run deterministic models and evolve `HandsOnLabView` for learner-executed local terminal labs. Never blur simulated state with real local infrastructure results. |
| 4 | **Static content vs. data-driven rendering** | Continue authoring structured TypeScript modules (ADR-005) rendered by shared data-driven engine components. Zero CMS, zero MDX migration, full compile-time type checking and Vitest schema validation. |
| 5 | **Local lab instructions vs. future local execution bridge** | Initial Local Lab Engine is 100% instruction-driven + self-reported. Document a future opt-in local CLI companion (e.g., an explicit learner-installed `atlas-verify` tool exporting signed/structured check output) strictly as a **separate future extension**, never a dependency. |
| 6 | **Client-side validation boundaries** | Validate structure, syntax, required fields, normalized output, and CLI semantics deterministically in the browser. Never pretend client-side static validation proves runtime cluster execution (e.g., valid Pod YAML syntax does not prove an image exists on Docker Hub). |
| 7 | **Progress persistence** | Keep single Zustand store + `idb-keyval` (ADR-006), bump to versioned `schemaVersion: 2`, fix the `setLabTaskCompleted` bug by passing explicit `totalTasks`, and add JSON export/import later. |
| 8 | **Code editor & syntax-highlighting strategy** | **Do NOT install Monaco or CodeMirror** (massive bundle cost for short 10–40 line YAML/JSON/CLI drills). Use a lightweight controlled `<textarea>` + synchronized syntax-highlighted overlay (or clean monospace editor with tab/indent support and line numbers). Evaluate a tiny zero-DOM YAML parser (e.g., `yaml` ~15 KB gzip) and lightweight tokenizer via an explicit ADR-005 check before Slice B — zero dependencies added in this design phase. |
| 9 | **Provider-neutral contracts** | Core types (`PracticeExercise`, `HandsOnLab`, `LearningPath`, `EnvironmentRequirement`, `ValidationRule`) contain zero AWS, Azure, Docker, or Kubernetes hardcoding. Domains supply content, tool requirements, and domain-specific static validators through pluggable rule definitions. |
| 10 | **Backward compatibility & content migration** | Every new field on `LessonMeta`, `LessonBody`, `HandsOnLab`, and `ConceptMeta` is optional. All 30 Cloud Fundamentals concepts, 100+ Kubernetes concepts, 19 simulations, and 3 existing hands-on labs continue passing all tests without modification. |

---

## 7. Implementation Roadmap (Independently Reviewable Slices)

Based on the Phase 1 codebase audit, the roadmap refines the suggested sequence in one key way: **extracting the domain-neutral content registry (`src/content/registry.ts`) and fixing existing `HandsOnLabView` / `progressStore` bugs early** prevents building new Kubernetes labs on top of known gaps.

### Slice A — Learning Domain Foundation & Registry Hygiene
- **Scope:**
  - Extract domain-neutral eager registry helpers (`domains`, `findDomain`, `findCategory`, `findConcept`, `findConceptById`, `conceptLoaders`) into `src/content/registry.ts` & `src/content/loaders.ts` with backward-compatible re-exports from `src/content/cloud-fundamentals/`.
  - Add optional `LessonKind` extensions (`'practical' | 'troubleshooting'`), `LearningObjective`, `PracticeActivityRef`, `LabRef`, `LearningPath`, and `LearningModule` types to `src/content/types.ts`.
  - Render existing `ConceptMeta.prerequisites` on `ConceptPage` and restore `LessonNav` on `LabPage`.
- **Non-goals:** Practice UI, Local Lab view changes, progress schema v2, new curriculum content.
- **Dependencies:** Approval of ADR-010 & ADR-011.
- **Acceptance criteria:** Existing routes, loaders, and all Cloud + Kubernetes index tests pass unchanged; `LabPage` displays `LessonNav`; prerequisites render as navigable links on `ConceptPage`; `npm run build` succeeds with no eager content-body leakage.
- **Testing strategy:** Focused unit tests for `registry.ts`, `ConceptPage`, `LabPage`, and metadata/body boundary checks.
- **Documentation:** Update `docs/CONTENT_MODEL.md` and `docs/ARCHITECTURE.md` to reflect `registry.ts` and `LearningPath`.

### Slice B — Practice Engine Foundation
- **Scope:**
  - Add shared `CodeBlock` component (copyable, caption, language label, optional lightweight syntax highlighting after ADR-005 evaluation).
  - Build `src/engines/practice/` (`types.ts`, deterministic `validators.ts`, `practice-view.tsx`, exercise renderers for initial high-value types: `multiple-choice`/`multi-select`, `fill-in-the-blank`, `cli-command`, `yaml-config`, `json-config`, and `ordering`/`matching`).
  - Support hints, reset-to-starter, unlimited retries, and structured field/line feedback.
  - Upgrade `KnowledgeCheck` with a clean Retry button.
  - Wire optional `practiceRefs` rendering inside `LessonPage` (lazy-loaded with the concept chunk).
  - *Note:* If a YAML parser library (e.g., `yaml`) is needed for structured YAML validation, submit a focused ADR-005 dependency evaluation before installing it.
- **Non-goals:** Browser terminal, full IDE (Monaco/CodeMirror), server-side grading, mass migration of existing lessons.
- **Dependencies:** Slice A.
- **Acceptance criteria:** Deterministic unit tests pass for every validator (exact, normalized, JSON/YAML structural, required field rules, CLI token/flag rules); `PracticeView` renders and validates starter/incorrect/fixed inputs with accessible keyboard interaction; zero regressions on existing lessons.
- **Testing strategy:** Pure validator unit tests (`validators.test.ts`), component interaction tests (`practice-view.test.tsx`), bundle-size check on Lesson chunk.
- **Documentation:** Update `docs/architecture/practice-and-validation-spec.md` with implemented validator signatures.

### Slice C — Local Lab Engine Foundation (Evolving `HandsOnLab`) — *Implemented*
- **Scope:**
  - Extend `HandsOnLab` / `LabTask` / `CommandBlock` types backward-compatibly in `src/content/types.ts` (adding optional `workingDirectory`, `platformVariants`, `codeBlocks`, `starterFiles`, `verificationCommands`, `troubleshooting`, `cleanupSteps`, and `cleanupWarning`).
  - Upgrade `src/engines/lab/hands-on-lab-view.tsx`:
    - Render previously ignored `cmd.description`, `cmd.platform`, and `task.expectedOutput`.
    - Reuse shared copyable `CodeBlock` for environment verify commands, starter files (with browser-side download via `src/lib/download-file.ts`), task commands, verification commands, and cleanup commands.
    - Add structured troubleshooting disclosures (`symptom / likelyCause / diagnosticSteps / diagnosticCommand / resolution`) and destructive cleanup warnings.
    - Preserve strict honesty banner (`Self-reported — not automatically verified`) and `self-completed` semantics.
  - Fix the premature lab-completion bug in `progress-store.ts` via `computeLabStatus`, `totalTasks`/`taskIds`, and `self-completed` status without introducing `PersistedProgressV2`.
- **Non-goals:** Local execution bridge, backend verification, `PersistedProgressV2`, authoring the 14-lab Kubernetes track.
- **Dependencies:** Slice A and shared `CodeBlock` from Slice B.
- **Acceptance criteria:** All 3 existing Cloud Fundamentals hands-on labs (`run-and-inspect-a-container-locally`, `trace-dns-resolution-locally`, `inspect-a-token-lab`) render cleanly with zero regressions; completing 1 of N tasks leaves status `in-progress`, not complete; copy/download/hints/troubleshooting/cleanup/checklist work cleanly.
- **Testing strategy:** `download-file.test.ts`, `hands-on-lab-view.test.tsx`, `progress-store.test.ts` (all 7 multi-task completion regression cases), `lab.test.tsx`, `lesson-nav.test.tsx`, and Cloud Fundamentals schema tests.
- **Documentation:** Updated `docs/architecture/local-lab-spec.md`, `docs/CONTENT_MODEL.md`, `docs/ARCHITECTURE.md`, `docs/PRODUCT_ROADMAP.md`, and `ADR-010`.

### Slice D — Kubernetes Local Lab MVP (Labs 1–6 + YAML/CLI Practice)
- **Scope:**
  - Author `LearningPath` registration for the Kubernetes Local Lab Track (`paths.ts`) and build **Modules 1 & 2 (Labs 1–6)**:
    1. Local Kubernetes Environment Setup (Docker Desktop, `kubectl`, `kind` primary, `Minikube` alternative)
    2. `kubectl` Fundamentals
    3. Namespaces & Pods
    4. YAML Manifests
    5. Deployments & ReplicaSets
    6. Services & Cluster Networking
  - Pair each lab with targeted YAML and CLI practice drills (using Slice B Practice Engine).
- **Non-goals:** Labs 7–14, Helm, Docker/Azure/AWS tracks.
- **Dependencies:** Slices A, B, and C.
- **Acceptance criteria:** Every lab validates cleanly against schema/content tests (valid concept links, unique IDs, non-empty environment verify commands, cleanup commands, self-check items); every YAML/CLI practice exercise passes automated validator tests; learners can navigate the track end-to-end from Path Overview → Lesson → Practice → Local Lab.
- **Testing strategy:** Kubernetes content/schema tests (all labs + practices load lazily), validator unit tests for all authored YAML/CLI drills, manual walkthrough of commands against a real `kind` cluster.
- **Documentation:** Mark MVP labs active in `docs/architecture/kubernetes-local-lab-track.md` and `docs/PRODUCT_ROADMAP.md`.

### Slice E — Unified Learning Progress & Resume Experience
- **Scope:**
  - Upgrade `progressStore` (`src/stores/progress-store.ts`) to `schemaVersion: 2` with automatic v1 → v2 migration.
  - Persist `practiceResults` (attempts, hintsUsed, status), `completedObjectives`, richer `knowledgeCheckResults` (hydrated back into `KnowledgeCheck` UI), lab `blocked` state, and `lastVisited`.
  - Add a **Continue Learning** card on `HomePage`, weak-area revisit hints (unpassed checks/practices), and **Export / Import Progress JSON** utility.
  - Support explicit `completionCriteria` so lessons with required practices distinguish "Viewed" from "Practiced".
- **Non-goals:** User accounts, cloud sync, gamification (streaks/XP/leaderboards).
- **Dependencies:** Slices B and C.
- **Acceptance criteria:** Existing v1 IndexedDB snapshots migrate cleanly with zero data loss; Home resumes last visited lesson/practice/lab; revisiting a `KnowledgeCheck` or `PracticeView` reflects prior attempts; JSON export/import round-trips cleanly.
- **Testing strategy:** `progress-store.test.ts` (v1→v2 migration, pre-load write race, JSON export/import validation), `home.test.tsx`, `knowledge-check.test.tsx`.
- **Documentation:** Update `docs/ARCHITECTURE.md` persistence section and mark ADR-011 implemented.

### Slice F — Expand Kubernetes Track (Labs 7–14) & Multi-Domain Reuse
- **Scope:**
  - Author **Modules 3–5 (Labs 7–14)** of the Kubernetes Local Lab Track (ConfigMaps & Secrets, Storage/PV/PVC/SC, Probes & Resources, Scheduling, RBAC & ServiceAccounts, Ingress, Troubleshooting & Observability, Helm & Deployment Workflows).
  - Validate cross-domain reuse by upgrading the existing Docker lab (`run-and-inspect-a-container-locally`) to the enriched `HandsOnLab` schema and piloting at least one Azure CLI / AWS CLI practice set (CLI command construction + JSON/IAM policy practice).
- **Non-goals:** Executing cloud CLI commands against user accounts.
- **Dependencies:** Slices D and E.
- **Acceptance criteria:** Full 14-lab Kubernetes track passes schema/validator tests; zero Kubernetes-specific assumptions leak into `src/engines/practice/` or `src/engines/lab/`; Docker/Azure/AWS exercises reuse identical engine components.
- **Testing strategy:** Cross-domain schema tests, CLI/JSON validator tests, bundle chunk inspection (per-concept chunks stay disciplined).
- **Documentation:** Update `docs/PRODUCT_ROADMAP.md` and domain curriculum guides.

---

## 8. Risks and Unresolved Questions

1. **YAML parser dependency (ADR-005 gate):** Structured YAML validation in Slice B requires parsing YAML in the browser (e.g., `yaml` package vs. subset parser). A tiny hand-rolled subset parser breaks on real Kubernetes manifests (multi-document `---`, comments, block scalars, anchors); adopting `yaml` (~15 KB gzip, lazy-loaded inside the Practice chunk) needs explicit ADR-005 user approval before Slice B.
2. **Syntax highlighting approach:** Plain `<pre><code>` works today with zero bundle cost, but YAML/JSON/CLI exercises benefit significantly from readable syntax coloring. Choosing between a minimal custom regex tokenizer (zero deps, covers YAML/JSON/bash/Dockerfile cleanly) vs. a lightweight library (`prismjs` / `shiki`) must be decided before Slice B.
3. **Cross-concept vs. concept-owned lab routes:** Today every lab URL is `/:domainId/:categoryId/:conceptId/labs/:labId`. Standalone setup labs (such as Lab 1: *Local Kubernetes Environment Setup*) may either attach to an existing concept (e.g., `what-is-kubernetes`) to preserve existing routing unchanged, or introduce a path-level route `/paths/:pathId/labs/:labId`. Attaching to existing concepts is simpler and zero-breaking, while `/paths/:pathId` acts as a curated index — confirm before Slice A.
4. **Lesson completion semantics:** Shifting from auto-complete on mount (`useEffect` in `lesson.tsx`) to explicit `Viewed` vs. `Practiced` states may change how existing completed dots appear for current users; confirm desired default before Slice E.
5. **Local verification bridge scope:** If learners later request automated verification of `kind` cluster state, that must be designed as an entirely separate, opt-in local CLI companion via a future ADR — never embedded into the web SPA.

# Architecture — Engineering Atlas

## System Overview

Engineering Atlas is a frontend-only single-page application. All content is bundled at build time, split into per-concept chunks that load on demand. All state is local to the browser.

```
┌──────────────────────────────────────────────────────┐
│                    Browser                           │
│                                                      │
│  ┌─────────────────────────────────────────────────┐ │
│  │              Application Shell                  │ │
│  │  ┌──────────┬───────────────────────────────┐   │ │
│  │  │  Domain  │      Active Workspace         │   │ │
│  │  │ Explorer │                               │   │ │
│  │  │          │  ┌─────────────────────────┐  │   │ │
│  │  │          │  │  Visualization Engine   │  │   │ │
│  │  │          │  │  (React Flow / SVG / D3)│  │   │ │
│  │  │          │  └─────────────────────────┘  │   │ │
│  │  │          │  ┌─────────────────────────┐  │   │ │
│  │  │          │  │  Content Renderer       │  │   │ │
│  │  │          │  │  (MDX / Components)     │  │   │ │
│  │  │          │  └─────────────────────────┘  │   │ │
│  │  │          │  ┌─────────────────────────┐  │   │ │
│  │  │          │  │  Lab / Simulation       │  │   │ │
│  │  │          │  │  Engine                 │  │   │ │
│  │  │          │  └─────────────────────────┘  │   │ │
│  │  └──────────┴───────────────────────────────┘   │ │
│  └─────────────────────────────────────────────────┘ │
│                                                      │
│  ┌─────────────────────────────────────────────────┐ │
│  │              Persistence Layer                  │ │
│  │         (IndexedDB / LocalStorage)              │ │
│  └─────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────┘
```

---

## Application Layers

### 1. Application Shell

The outermost layer. Handles routing, layout, navigation, and global state.

**Responsibilities:**
- Top-level routing (React Router).
- Responsive layout: navigation bar, sidebar, main content area.
- Domain explorer sidebar: browse domains, categories, concepts.
- Breadcrumb and progress indicators.
- Theme management (light/dark).
- Global keyboard shortcuts.

**Key decisions:**
- File-system routing vs. centralized route config — recommend centralized for explicit control over learning paths.
- Sidebar state managed with Zustand.

### 2. Domain Explorer

The navigation layer for browsing learning content.

**Responsibilities:**
- Render domain > category > concept hierarchy.
- Show completion state per concept.
- Support search and filtering.
- Handle concept prerequisites (show recommended learning order).

**Data source:** Static content index generated at build time.

### 3. Learning Workspace

The primary content area where a learner studies a concept.

**Responsibilities:**
- Load and render lesson content (MDX or TypeScript-driven).
- Mount the appropriate visualization for the current lesson.
- Provide section navigation within a lesson.
- Handle provider tab switching (concept vs. Azure vs. AWS vs. comparison).
- Coordinate between visualization, content, and lab zones.

**Layout modes:**
- **Visualization-primary:** Canvas takes most of the viewport. Text alongside or below.
- **Content-primary:** Text-driven lesson with inline visualizations.
- **Lab-primary:** Lab instructions and simulation controls dominate.
- **Split:** Side-by-side visualization and content (desktop only).

### 4. Visualization Engine

Renders interactive technical diagrams and architecture views.

**Responsibilities:**
- Accept a scene definition (nodes, edges, boundaries, state).
- Render as declarative SVG by default (ADR-008); React Flow only for a scene that opts into graph interaction.
- Support component inspection (select a node to see its details and connections).
- Support state transitions and timeline control (step, scrub), keeping the diagram in sync with the step.
- Provide reusable SVG primitives and one visual language (node kinds, edge flow, boundaries, status) shared by every diagram.

**Architecture:**

```
Scene Definition (data: nodes, edges, states, boundaries, interaction?)
  │
  ├── SceneRenderer (picks rendering strategy)
  │     ├── SvgTopologyScene (default, SVG)
  │     ├── SvgSequenceScene (default, SVG)
  │     └── ReactFlowScene (lazy, only interaction: 'graph')
  │         └── shared: svg-tokens, svg-layout, svg-primitives, svg-legend
  │
  ├── ComponentInspector (details + connections)
  │
  └── TimelineController (step/scrub)
```

SVG is the default so that scenes are scalable, themeable, accessible, and light; React Flow is lazy-loaded and kept out of the eager lesson chunk. See [SVG_VISUALIZATION_STANDARD.md](SVG_VISUALIZATION_STANDARD.md) and [VISUALIZATION_ENGINE.md](VISUALIZATION_ENGINE.md) for the full specification, and ADR-008 for the decision.

### 5. Simulation Engine

Manages deterministic, steppable simulations.

**Responsibilities:**
- Define simulation state and transition rules.
- Execute transitions deterministically (same inputs → same outputs).
- Support step-forward, step-backward, and replay.
- Expose user-controllable parameters.
- Validate simulation outcomes against expected results.

**Architecture:**

```
SimulationDefinition
  ├── initialState
  ├── parameters (user-controllable)
  ├── transitions[] (state → event → state)
  └── validationRules[]

SimulationRuntime
  ├── currentState
  ├── history[] (all past states for step-back)
  ├── step(direction)
  ├── reset()
  ├── setParameter(key, value)
  └── validate() → ValidationResult
```

The simulation engine is **decoupled from the visualization engine**. A simulation produces state; the visualization engine renders it. This allows the same simulation to power different visual representations.

### 6. Lab Engine & Practice Engine

Manages lab experiences: instructions, tasks, validation, and progress, alongside interactive browser-based practice drills.

**Lab Engine (`src/engines/lab/`, Local Lab Foundation evolved in Slice C):**
- Load lab definitions (`simulation`, `hands-on`, `challenge`).
- Render prerequisites, environment verification commands, starter files (with safe client-side `Blob` download via `src/lib/download-file.ts`), tasks, command descriptions/platforms/shell variants, code snippets (via shared `CodeBlock`), expected outputs, verification commands, structured troubleshooting, and clearly separated cleanup sections with destructive warnings.
- Track task completion using explicit `self-completed` semantics (never remotely verified; zero local shell execution) and full-lab `totalTasks`/`taskIds` evaluation in `progressStore`.
- Save lab progress locally in IndexedDB.

See [LAB_ENGINE.md](LAB_ENGINE.md) and [local-lab-spec.md](architecture/local-lab-spec.md) for full specifications.

**Practice Engine (`src/engines/practice/`, implemented in Slice B):**
- Domain-neutral pure TypeScript validation engine supporting 9 exercise types (`choice`, `ordering`, `matching`, `fill-blank`, `yaml-config`, `json-config`, `cli-command`, `debugging`, `scenario-decision`).
- Deterministic client-side validation (`mode: 'client-deterministic'`) with zero network calls, zero `eval`/`Function`, and zero shell execution.
- Lazily loaded (`LessonPracticeSection` via `React.lazy` + `src/content/practice-loaders.ts`) only when a lesson declares `kind: 'practice'` `activityRefs`, keeping the `yaml` parser and practice content out of the eager app bundle and out of lessons without practice drills.
- Shared `CodeBlock` (`src/components/code-block.tsx`) with zero-dependency syntax highlighting (`yaml`, `json`, `shell`, `text`), copy-to-clipboard, and lightweight accessible `<textarea>` editing (no Monaco/CodeMirror).

> **Remaining proposed evolution (ADR-010, Slices D & F, not yet implemented):** Authoring the 14-lab [Kubernetes Local Lab Track](architecture/kubernetes-local-lab-track.md) and multi-domain local lab expansion remain planned for Slices D and F. See [ADR-010](decisions/ADR-010-practice-and-local-lab-architecture.md) (`Proposed`).

### 7. Persistence Layer

All data is stored locally in the browser.

**Storage strategy:**

| Data | Storage | Reason |
|---|---|---|
| User preferences (theme, sidebar) | LocalStorage | Small, simple key-value |
| Learning progress | IndexedDB | Structured, queryable |
| Lab checkpoints | IndexedDB | May include complex state |
| Last visited concept | LocalStorage | Quick access |

**Constraints:**
- No server sync. Data exists only in this browser.
- Graceful degradation if storage is unavailable (private browsing).
- Export/import progress as JSON (future consideration).

> **Implemented evolution (ADR-011):** [ADR-011](decisions/ADR-011-learning-progress-and-path-model.md) (`Implemented`) keeps the single `progressStore` footprint (ADR-006) while upgrading its IndexedDB payload to `PersistedProgressV2` (`schemaVersion: 2`) with `v1 → v2` migration, separated completion/correctness/mastery/verification tracking, `lastVisited` resume state, and client-side JSON export/import.

---

## State Management

> **Superseded for M2 onward** by `docs/decisions/ADR-006-reduced-state-management-footprint.md`. The six-store design below was the M0 intent; M2 implemented only `progressStore`, with the other five deferred until a real cross-cutting need for each appears. The table is kept here as the original design record.

**Zustand** for application state, organized by concern:

| Store | Responsibility |
|---|---|
| `navigationStore` | Sidebar state, current route, breadcrumb |
| `workspaceStore` | Current concept, active lesson, active tab |
| `visualizationStore` | Current scene, timeline position, inspector state |
| `simulationStore` | Simulation state, parameters, history |
| `progressStore` | Completion state, lab progress |
| `preferencesStore` | Theme, layout preferences |

Stores are independent. No store imports another store. Cross-store coordination happens in React components or hooks.

---

## Content Pipeline

```
src/content/
  ├── registry.ts             Domain-neutral eager metadata index (ADR-011 Slice A)
  ├── loaders.ts              Domain-neutral per-concept dynamic import registry (ADR-007 / ADR-011 Slice A)
  ├── paths.ts                Eager LearningPath overlays referencing concepts/labs by ID (ADR-011 Slice A)
  └── <domain>/
        ├── Metadata (eager, in the entry bundle)
        │     domain.ts / index.ts, */index.ts, */meta.ts
        │     domains, categories, ConceptMeta, LessonMeta[], LabMeta[]
        │     → Home, domain/category/path pages, badges, breadcrumbs, lesson nav, prerequisites
        │
        └── Concept content (lazy, one chunk per concept)
              domain-loaders.ts, */<concept>.ts (+ <concept>.scenes.ts, simulation views)
              lesson bodies (including optional lazy-safe activityRefs), scenes, labs, knowledge checks, simulations
              → loaded through src/content/loaders.ts when a concept, lesson or lab is opened
```

Content is code: no CMS, no content API. "Lazy" means a dynamic `import()` of a module bundled at build time from the same origin. Nothing is fetched from anywhere else.

- **Metadata is the single source of truth** for ids, titles, order and status. Content modules hold bodies keyed by id, and the loader checks that both sides list exactly the same ids.
- **Metadata never imports content.** Tests read the metadata and registry files' source and fail if they import a content module or loader.
- **Loading:**
  - `conceptContentLoader` caches each concept once it loads, and concurrent requests share one load. A failure is not cached.
  - Failures are typed as `ContentLoadError`.
  - `useConceptContent(conceptId)` turns a load into `loading` / `ready` / `error` state for a page and ignores results for a concept the user has already navigated away from.
- **Pages:** lesson and lab pages render their heading, breadcrumbs and `LessonNav` from metadata straight away, then render the body when it loads. Discovery and Learning Path overview pages never load concept content.
- **Recovery:** a failed download offers a full page reload. Chromium caches a failed dynamic import for the life of the page, so retrying in place cannot work.

See `docs/decisions/ADR-007-per-concept-content-loading.md` and `docs/decisions/ADR-011-learning-progress-and-path-model.md` (Implemented across Slices A–F3, including `PersistedProgressV2` and `LearningPath` integration).

---

## Routing

```
/                                                 → Home / Domain Explorer
/paths/:pathId                                    → LearningPath overview (Slice A)
/:domainId                                        → Domain overview
/:domainId/:categoryId                            → Category overview
/:domainId/:categoryId/:conceptId                 → Concept overview (with prerequisites & related links)
/:domainId/:categoryId/:conceptId/:lessonId       → Specific lesson
/:domainId/:categoryId/:conceptId/labs/:labId     → Lab (with LessonNav)
```

---

## Performance Considerations

- **Code splitting:** Page components are lazy routes. Each concept's learning content is its own chunk, loaded on demand (ADR-007). Domain and category metadata stays in the entry bundle because every page reads it synchronously.
- **Visualization lazy loading:** Heavy visualization libraries (D3, React Flow) are loaded only when needed.
- **Static content:** No API calls. Navigation is instant after initial load.
- **Asset optimization:** SVG for diagrams (scalable, small). Raster images only when necessary.

---

## Testing Strategy

| Layer | Testing Approach |
|---|---|
| Content model | Unit tests — validate structure, relationships, no broken links |
| Simulation engine | Unit tests — deterministic input/output, step-back correctness |
| Visualization engine | Component tests — renders without error, responds to state changes |
| Lab engine | Component tests — task tracking, validation display |
| Application shell | Integration tests — navigation, routing, layout |
| Full learning flow | E2E tests — navigate to concept, view lesson, complete lab |

# Service Curriculum Blueprint — Azure & AWS Depth Standard

> **Scope:** Authoring specification, complexity tiering rules, 6-level curriculum architecture, contract mappings, and quality gates for expanding Engineering Atlas from cross-cloud fundamentals into deep Azure and AWS engineering coverage.
> **Status:** Audit & Planning Specification (no application or lesson source code modified in this task).

---

## 1. Purpose and Relationship to Existing Platform Contracts

This blueprint translates the [Classification, Depth & Scoring Rubrics](./SERVICE_COVERAGE_MATRIX.md#2-classification-depth--scoring-rubrics) and [Gap Analysis](./SERVICE_COVERAGE_GAP_ANALYSIS.md) into a repeatable instructional design standard grounded in Engineering Atlas's existing platform architecture:

| Platform Contract | Role in Curriculum Authoring | Current Repository Status |
|---|---|---|
| [Content Model](../CONTENT_MODEL.md) | Defines domain → category → concept → lesson/lab/assessment hierarchy | Canonical contract (`src/content/types.ts`) |
| [SVG Visualization Standard](../SVG_VISUALIZATION_STANDARD.md) | Governs declarative SVG `topology` and `sequence` scenes, tokens, and failure-path markers | Canonical contract (`src/engines/visualization/types.ts`) |
| [Lab Engine Specification](../LAB_ENGINE.md) | Governs pure deterministic simulations, `HandsOnLab`, and `ChallengeLab` views | Canonical contract (`src/engines/lab/`, `src/engines/simulation/`) |
| [ADR-001](../decisions/ADR-001-frontend-only.md) | Prohibits backend runtimes, cloud-account API calls, or server-side command execution | Accepted |
| [ADR-002](../decisions/ADR-002-concept-first-cloud-content.md) | Separates provider-agnostic concepts from `ProviderImplementationDetails` (`'azure' \| 'aws'`) | Accepted |
| [ADR-007](../decisions/ADR-007-per-concept-content-loading.md) | Enforces metadata/body split (`meta.ts` vs `<concept>.ts`) and per-concept lazy chunks | Accepted |
| [ADR-008](../decisions/ADR-008-svg-first-visualization.md) | Mandates declarative SVG scenes by default; lazy-loads `@xyflow/react` only when `interaction: 'graph'` | Accepted |
| [ADR-009](../decisions/ADR-009-provider-specific-svg-visual-system.md) | Restricts bundled provider icons to explicitly cleared assets in `src/engines/visualization/assets/asset-registry.ts` (currently 0 cleared Azure/AWS SVGs) | Proposed (User approval required before bundling vendor icons) |
| [ADR-010](../decisions/ADR-010-practice-and-local-lab-architecture.md) | Defines browser `PracticeExercise` validators and upgraded `HandsOnLabView` (`self-completed` semantics) | Proposed (Practice MVP & Local Lab engine implemented in Slices B–C) |
| [ADR-011](../decisions/ADR-011-learning-progress-and-path-model.md) | Defines `PersistedProgressV2` and `LearningPath` curriculum overlays (`src/content/paths.ts`) | Implemented |
| [Learning Experience Architecture](../architecture/learning-experience-architecture.md) | Establishes the **Learn → Visualize → Practice → Build → Verify** pedagogical loop | Implemented across K8s/Networking; unused (`0` exercises) in Cloud |

Engineering Atlas is **not** a documentation mirror, SKU catalog, or passive glossary. Every service module authored under this blueprint must teach *mechanisms, operational behaviour, failure boundaries, and architectural trade-offs* rather than restating vendor marketing pages.

---

## 2. Service Complexity Tiering Matrix

Not every audited item deserves equal lesson volume or dedicated labs. Attempting to build standalone `D4`/`D5` modules for all 210 audited `Cloud service`s would fragment the curriculum into shallow boilerplate. All audited items are therefore governed by three service tiers plus strict bundling rules.

| Tier | Target Depth | Target Audience & Scope | Expected Module Footprint | Representative Services |
|---|---|---|---|---|
| **Tier 1 — Flagship Core Services** | **`D4` Production** (selective **`D5` Advanced Architecture** capstones) | Foundational compute, containers, storage, relational/NoSQL databases, virtual networking/routing/delivery, IAM, secrets/KMS, core messaging, and observability services that underpin most production workloads. | Dedicated multi-lesson `ConceptMeta` module (3–6 lessons), 1–2 interactive SVG scenes, ≥1 browser `PracticeExercise`, ≥1 deterministic `SimulationDefinition` and/or rich `HandsOnLab`, ≥1 comparison table, scenario-driven `KnowledgeCheck`. | Azure VMs / VMSS, EC2 / Auto Scaling, Azure Functions, AWS Lambda, AKS, EKS, Azure Container Apps, Amazon ECS, Blob Storage, Amazon S3, Azure SQL, Amazon RDS / Aurora, Cosmos DB, DynamoDB, Azure VNet, Amazon VPC, Application Gateway / ALB, Front Door / CloudFront, Entra ID, AWS IAM, Key Vault, AWS KMS, Service Bus, SQS/SNS/EventBridge, Azure Monitor, CloudWatch. |
| **Tier 2 — Core Workload & Integration Services** | **`D3` Engineering** (targeted **`D4`** on security/DR anchors) | Essential PaaS, hybrid, data pipeline, AI platform, IaC/DevOps, governance, and disaster recovery services where real production usage requires mechanism, configuration, integration, and failure understanding. | Focused `ConceptMeta` module (2–4 lessons), ≥1 architectural/sequence SVG scene, accurate `ProviderImplementationDetails`, applied config/integration examples (CLI/IaC/SDK), comparison vs Tier-1/peer services, scenario `KnowledgeCheck`, and targeted lab/practice where failure mechanics warrant it. | App Service, Elastic Beanstalk, ACI, Fargate, ACR, ECR, Azure Files, EFS, Managed Disks, EBS, Managed Redis, ElastiCache, Azure PostgreSQL/MySQL, ExpressRoute/Direct Connect, Transit Gateway, API Management, API Gateway, Event Hubs, Kinesis, Logic Apps, Step Functions, ADF, AWS Glue, Athena, Redshift, Fabric, Databricks, AI Foundry, Bedrock, SageMaker, Bicep/ARM, CloudFormation, CDK, Azure DevOps, CodePipeline, Azure Policy, Organizations/SCPs, Backup, Site Recovery, DMS, Azure Arc, AWS Outposts. |
| **Tier 3 — Focused, Bundled & Specialized Services** | **`D2` Fundamentals** to **`D3` Engineering** | Specialized compute, niche data stores, single-purpose AI APIs, developer utilities, or migration/edge appliances that rarely merit standalone 5-lesson courses in isolation. | **Bundled into cohesive family/pattern concepts** (1–2 targeted lessons inside a shared category concept or comparison lesson) unless learner demand justifies promotion. Dedicated architectural trade-offs and trigger criteria ("when to pick Tier 3 over Tier 1/2") required; zero mechanical 10-section boilerplate. | Azure Batch, Dedicated Hosts, Lightsail, App Runner, Queue/Table Storage, Storage Gateway, MemoryDB, DocumentDB, Neptune, Shield, Macie, Relay, AppFlow, Data Exchange, Speech/Vision/Document Intelligence/AI Search, Rekognition/Textract/Comprehend/Polly/Lex, Trusted Advisor, Compute Optimizer, CodeBuild/CodeDeploy/CodeArtifact/CodeConnections, Snow Family, Local Zones, Wavelength. |

### Anti-Boilerplate & Anti-Fragmentation Rules

1. **No SKU-by-SKU proliferation:** Capabilities classified as `Service feature or capability` in the [Service Coverage Matrix](./SERVICE_COVERAGE_MATRIX.md) (for example, Subnets, Route Tables, NSGs, Security Groups, Lifecycle Policies, Managed Identities, App Registrations, Resource Groups, Subscriptions, Alerts, Diagnostic Settings) **must** live inside their parent service or architecture module rather than becoming standalone top-level courses.
2. **Cohesive family bundling for Tier 3:** Specialized narrow APIs (such as managed OCR, speech, translation, or code-artifact repositories) must be taught as cohesive architectural families highlighting selection trade-offs, integration seams, latency/cost constraints, and operational governance.
3. **Zero shallow filler:** A shorter, mechanism-rich 2-lesson module that meets the **4-Pillar `D3` Gate** is always preferred over a padded 5-lesson module reciting portal click-paths.

---

## 3. Six-Level Learning Architecture per Service

Aligned with Engineering Atlas's **Learn → Visualize → Practice → Build → Verify** loop, deep cloud services progress through six structured curriculum levels. Tier 1 services implement all six levels; Tier 2 services implement Levels 1–5 with targeted Level 6 practice/labs; Tier 3 services implement Levels 1–3 cleanly within bundled family concepts.

| Blueprint Level | Target Depth Contribution | Core Pedagogical Questions Answered | Primary Content Artifacts |
|---|---|---|---|
| **Level 1 — Orientation & Mental Model** | Contributes **`D1` Overview** (Discovery, Fundamentals) | What problem does the service solve? Where does it sit in the cloud taxonomy (`IaaS`/`PaaS`/`Serverless`/`Managed Control Plane`)? What workload triggers choosing it over simpler or lower-level alternatives? | `ConceptMeta` entry, `lessonType: 'concept'`, clear problem statement, service classification note. |
| **Level 2 — Architecture & Internal Mechanisms** | Establishes **`D2` → `D3` Engineering** core (Architecture, Internals) | What are the **control plane** and **data plane** components? How do requests, state transitions, partitioning/sharding, replication, queuing, or cold-start execution paths actually execute internally? What are the implicit physical/logical boundaries (AZ, Region, VPC/VNet, Tenant)? | Deep mechanism sections (`sections[]`), declarative SVG `topology` and `sequence` scenes (`SceneDefinition`), explicit control/data boundary boxes and failure-path markers. |
| **Level 3 — Configuration, Integration & Provider Mechanics** | Completes **`D3` Engineering** (Configuration, Integration) | What configuration knobs govern behaviour (SKUs/tiers, concurrency, consistency, networking injection, retention, scaling metrics)? How do applications integrate via CLI, IaC (Bicep/Terraform/CloudFormation/CDK), SDKs, Private Link, and identity federation? How do Azure and AWS diverge structurally? | Structured configuration tables, IaC/CLI code examples, honest `ProviderImplementationDetails` (`azure` / `aws`) linked to live official docs, cross-provider `lessonType: 'comparison'` analysis. |
| **Level 4 — Security, Reliability, Performance & Cost Trade-offs** | Drives **`D4` Production** → **`D5` Advanced Architecture** (Security, Reliability, Performance, Cost) | What are the blast-radius boundaries, encryption key ownership models (PMK vs CMK), IAM/RBAC/resource-policy interactions, AZ/region failure modes, RPO/RTO implications, throttling/quota limits, and dominant pricing dimensions (egress, IOPS, provisioned vs serverless, NAT/gateway traps)? | Architecture trade-off tables, quota/throttling breakdowns, FinOps anti-patterns, scenario analysis explaining *why* naive defaults fail under scale or partial outage. |
| **Level 5 — Operations & Troubleshooting** | Completes **`D4` Production** (Operations, Troubleshooting) | Which telemetry signals matter (`Control Plane audit logs` vs `Data Plane metrics/traces`), what alerts catch degradation early, and how do engineers systematically diagnose real failures (`HTTP 429` throttling, `502`/`504` gateway timeouts, RBAC/IAM deny, DNS private-zone split-horizon leaks, partition hot keys)? | Symptom → telemetry query/check → root-cause → remediation runbook matrices, operational log/metric inspection examples. |
| **Level 6 — Practice, Interactive Simulation, Hands-On Labs & Verification** | Secures **`D3`–`D5`** experiential mastery (Hands-on, Simulation, Assessment) | Can the learner actively reason through configuration, debug broken policies/topologies, observe state transitions deterministically, execute safe CLI/IaC builds (local emulator or clearly labelled real-account build steps), and diagnose realistic production scenarios under assessment? | Pure deterministic `SimulationDefinition<TState>`, browser `PracticeExercise`, upgraded `HandsOnLab` (`self-completed`), multi-step `ChallengeLab`, and scenario-based `KnowledgeCheck`. |

---

## 4. Mapping Blueprint Levels onto Engineering Atlas Contracts

Authoring must work **with** Engineering Atlas's existing TypeScript and Vite chunk architecture rather than inventing new engines unnecessarily.

### 4.1 Metadata / Content Split and Chunk Isolation (ADR-007)

* **Concept metadata (`meta.ts`):** Every category folder keeps `ConceptMeta[]` (imported by the domain's `index.ts`) strictly free of lesson body or simulation imports. Concept, lesson, and lab IDs **must remain globally unique** across `cloud-fundamentals`, `kubernetes-fundamentals`, `networking-fundamentals`, and all future Azure/AWS domains (because `PersistedProgressV2` stores progress keys by bare lesson/lab ID).
* **Per-concept loader (`domain-loaders.ts`):** Every active concept maps 1:1 to a dynamic `import()` entry in the domain's `domain-loaders.ts` merged into `src/content/loaders.ts` (`cloud-fundamentals/concept-loaders.ts` acts as a compatibility re-export), loading its `<concept>.ts` (`ConceptContentModule`).
* **Domain parity tests:** Every newly added domain must replicate the structural enforcement suite present in `src/content/cloud-fundamentals/index.test.ts` (metadata/body import boundary test, global ID uniqueness across all registered domains, loader completeness, scene state arity checks, simulation binding checks, and cross-link integrity), fixing the partial enforcement parity gap currently observed in `kubernetes-fundamentals`.

### 4.2 Dual-Track Authoring Model: Cross-Cloud Conceptual vs Provider-Dedicated Domains

Our audit (`CROSS_CLOUD_SERVICE_MAPPING.md` and `SERVICE_COVERAGE_GAP_ANALYSIS.md`) demonstrated why forcing **every** Azure and AWS service into mirrored `ProviderImplementationDetails` tabs breaks down as topics move from `D1`/`D2` into `D3`–`D5`:

1. **Cross-Cloud Conceptual & Comparative Track (`cloud-fundamentals`, `networking-fundamentals`, `kubernetes-fundamentals`):**
   * Retains vendor-neutral mechanism education and structural side-by-side comparisons (`providers: ['azure', 'aws']`, `ProviderImplementationDetails`).
   * **Cross-linking rule:** New Azure/AWS service modules **must** declare `prerequisites` and `relatedConcepts` pointing back to real `ConceptMeta.id` entries in `cloud-fundamentals` (`virtual-networks`, `subnets-and-routing`, `identity-and-authentication`, `containers`, etc.), `networking-fundamentals` (`subnets-cidr-and-gateways`), and `kubernetes-fundamentals` (rather than re-teaching TCP/TLS, CIDR math, or Kubernetes pod scheduling).
2. **Provider-Dedicated Service Engineering Track (Planned Azure & AWS Architecture / Service Modules):**
   * When services diverge significantly in control plane, policy language, or ecosystem primitives (e.g., AWS IAM JSON/STS/SCP evaluation vs Entra ID + Tenant + Management Group + Azure RBAC; VPC Route Tables + IGW/NAT/TGW vs Azure VNet System Routes + UDR + Hub-Spoke/Virtual WAN; AKS/EKS control-plane vs CNI integration), author dedicated provider-scoped concepts (`providers: ['azure']` or `providers: ['aws']`) so lessons can inspect real resource schemas, IaC/CLI flags, and failure behaviors accurately without forcing synthetic 1:1 parity.
   * **Single Canonical Home Rule:** Every service in the [15-Domain Taxonomy](./SERVICE_COVERAGE_MATRIX.md#4-detailed-domain-by-domain-coverage-tables) belongs to **one primary domain** (for example, ACR/ECR live in `4.2 Containers & Orchestration`, Key Vault/Secrets Manager live in `4.7 Security & Key Management`, CloudFormation/Bicep live in `4.12 DevOps & Developer Services`) with explicit `relatedConcepts` pointers from adjacent domains (`4.6 IAM`, `4.13 Governance`). Never duplicate full service lessons across multiple categories.

### 4.3 Visualizations (ADR-008 & ADR-009)

* **SVG-first (`SceneDefinition`):** All architecture diagrams use `type: 'topology'` (multi-tier/boundary interactions, hub-spoke, private endpoints, multi-region failover) and all control-plane/data-plane request or authentication flows use `type: 'sequence'` (STS assume-role exchange, OIDC workload identity token exchange, Blue/Green traffic shift, DNS private-resolver forwarding).
* **Sequence state arity rule:** `sequence` scenes must define exact step progression with `states.length === edges.length + 1` where `states[0]` is the initial baseline before step 1 fires.
* **Denied/blocked traffic explicitness:** Failure, RBAC deny, NSG/NACL block, and throttled `429` paths **must** use semantic `flow: 'deny' | 'blocked' | 'pending'` tokens—never ordinary arrows—and never hardcode hex colors outside SVG design tokens.
* **Accessible descriptions:** Every `SceneDefinition` includes a rich `description` rendered into `<desc>` describing the architectural invariant shown.
* **React Flow restraint:** Restrict `interaction: 'graph'` to service dependency or blast-radius graph exploration where user node manipulation aids learning.
* **Provider brand icon gating (ADR-009):** `src/engines/visualization/assets/asset-registry.ts` currently holds `0` cleared Azure/AWS icons. Diagrams must compose cleanly using Engineering Atlas's generic semantic SVG primitives (`server`, `database`, `loadbalancer`, `boundary`, etc.) unless and until ADR-009 is user-approved and specific brand assets are legally cleared and registered.

### 4.4 Deterministic Simulations (`src/engines/simulation/`, `src/engines/lab/`)

* **Pure engine logic:** Each simulation defines `SimulationDefinition<TState>` (`createInitialState`, `steps`/`apply`) in pure TypeScript alongside its concept module, keeping React presentation cleanly separated and binding via `bindSimulation(simulation, renderState)` inside the concept's own lazy chunk.
* **Strict determinism:** Zero `Math.random()`, `Date.now()`, or external `fetch` calls inside simulation reducers. Stochastic traffic bursts, node failures, or retry jitter must be deterministically seeded or input-driven via `SimulationParameter[]`.
* **Real mechanism modelling:** Simulations are warranted **only** when non-obvious stateful dynamics exist (for example: AWS IAM explicit-deny vs SCP vs permission-boundary vs RBAC evaluation; Lambda/Functions concurrency scaling & cold-start bursts; DynamoDB/Cosmos DB partition-key hotspotting & RU/RCU throttling; SQS/Service Bus visibility timeout, lock renewal & dead-lettering; Multi-region Aurora/Cosmos replication lag vs RPO/RTO failover; NAT Gateway SNAT port exhaustion). Label-toggling UI toys should remain SVG `SceneDefinition` diagrams instead.
* **Verification rule:** Every new simulation must ship with targeted Vitest unit tests exercising `computeHistory`, parameter variations, failure states, and validation rules (`validationRules`). (Remediation of the currently untested `sharedResponsibilitySimulation` is explicitly required in Roadmap Phase 1.)

### 4.5 Browser Practice Exercises & Local/Cloud Hands-On Labs (ADR-001 & ADR-010)

The **Cloud Fundamentals** domain currently has **`0` browser `PracticeExercise` entries** compared to 9 in Kubernetes and 10 in Networking (`19` platform total). New cloud service engineering phases close this gap using both lab modes while respecting [ADR-001](../decisions/ADR-001-frontend-only.md):

1. **Browser `PracticeExercise` (`src/engines/practice/`, `src/content/practice-loaders.ts`):**
   * Best suited for deterministic client-side drills validated purely in-browser: IAM JSON policy & trust-policy debugging, Azure RBAC scope/role-definition selection, Bicep/CloudFormation/Terraform IaC snippet validation, subnet CIDR & route-table next-hop tracing, S3 bucket-policy / CORS / KMS key-policy checks, and CloudWatch/Log Analytics diagnostic log filtering.
2. **Offline Emulator-Backed `HandsOnLab` (Local-First Safe Execution):**
   * Wherever high-fidelity open/official local emulators exist (**Azurite** for Azure Blob/Queue/Table Storage, **Azure Service Bus Emulator**, **Azure Event Hubs Emulator**, **Cosmos DB Linux/Docker Emulator**, **LocalStack** for AWS S3/SQS/SNS/DynamoDB/IAM/Lambda basics, plus `kind`/`minikube` + Terraform/Bicep dry-run validation), hands-on labs provide reproducible Docker Compose / CLI steps, expected JSON/stdout outputs, starter files, troubleshooting steps, and cleanup instructions.
3. **Real Cloud CLI / IaC `HandsOnLab` (`self-completed` Honesty Contract):**
   * Managed control planes without faithful local emulators (such as AKS, EKS, ExpressRoute, Direct Connect, Front Door, CloudFront, Entra ID Conditional Access, Organizations/Control Tower, SageMaker/Bedrock) use carefully scoped, least-privilege, cost-bounded Azure CLI (`az`), AWS CLI (`aws`), Bicep, or Terraform/CDK labs featuring explicit cost/quota warnings, destructive-cleanup guards, expected output verification patterns, and clear **`self-completed` learner attestation**—the SPA never pretends to execute shell commands or verify cloud state remotely.

### 4.6 Learning Paths & Progress Model (ADR-011)

* Under current `src/content/paths.ts` validation (`lines 129–131` verified on disk), each `LearningPath` binds to a single `domainId` (`'multi-domain'` is explicitly rejected).
* **Authoring Guidance:** Until a deliberate future ADR-011 extension explicitly adds multi-domain learning paths (flagged for user architectural review in the Roadmap), organize curriculum tracks as **domain-scoped `LearningPath` overlays** aligned to clean domain IDs (such as a `cloud-fundamentals` Core Path plus targeted Azure / AWS track paths within their respective registered domains), using `ConceptMeta.prerequisites` for cross-domain linkage where concepts span domains. *(Note: exact future domain IDs and path module filenames are to be confirmed via domain registration when implementation slices begin.)*

---

## 5. Authoring Quality Gate Checklist (PR Acceptance Gate)

No service module should be promoted to `available` (`D3`+ claim) until an independent review verifies all applicable gates below.

### 5.1 Baseline `D2` Fundamentals Gate
* [ ] Classification verified (`Cloud service` vs `Service feature or capability` vs `Architecture pattern` / `Management concept` / `Supporting technology`) — no minor features inflated into standalone service courses.
* [ ] Core purpose, problem solved, control-plane vs workload-plane terminology, and primary selection triggers accurately explained.
* [ ] No factual drift against official Azure (`learn.microsoft.com`) or AWS (`docs.aws.amazon.com`) documentation (no deprecated SKUs/services presented as current recommendations; no fabricated capabilities like NLB Anycast IPs or misclassified SaaS/NoSQL comparison rows).

### 5.2 Four-Pillar `D3` Engineering Gate (Strict Anti-Inflation Rule)
To earn **`D3 — Engineering`**, a service must meet **all four architectural pillars** simultaneously (`Arch ≥ 2`, `Int ≥ 2`, `Cfg ≥ 2`, `Integ ≥ 2`), plus verified provider specifics and assessment:
* [ ] **Architecture (`≥ 2`):** Explains internal components, control plane vs data plane, and network/identity boundaries with ≥1 declarative SVG diagram (`topology` or `sequence` passing arity & accessible `<desc>` checks).
* [ ] **Internals (`≥ 2`):** Explains concrete request flow, scaling unit mechanics, partitioning/sharding, locking/lease lifecycles, or failure handling—not just feature lists.
* [ ] **Configuration (`≥ 2`):** Documents real operational parameters, SKU/tier trade-offs, quotas/limits, and non-default production settings accurately.
* [ ] **Integration (`≥ 2`):** Demonstrates real integration via CLI, IaC (Bicep/CloudFormation/Terraform/CDK), SDKs, Private Link/Endpoints, or service-to-service event triggers.
* [ ] **Verified Provider Details:** Accurate `ProviderImplementationDetails` (`azure` and/or `aws`) reflecting honest architectural differences and verified official documentation URLs.
* [ ] **Applied `KnowledgeCheck`:** Scenario-based questions testing mechanism failure, selection trade-offs, and misconfiguration consequences (never pure definition trivia).

### 5.3 `D4` Production Gate
* [ ] All `D3` gates pass **plus** `Security ≥ 2`, `Reliability ≥ 2`, `Operations ≥ 2`, `Troubleshooting ≥ 2`, `Performance ≥ 2`.
* [ ] Covers least-privilege identity/RBAC/resource policy, encryption (PMK vs CMK / KMS / Key Vault), AZ/region failure behaviour, scaling limits/throttling (`429`, SNAT exhaustion, cold starts), telemetry queries/metrics, and symptom → root-cause → remediation guides.
* [ ] Includes ≥1 verified practical asset: deterministic `SimulationDefinition<TState>` (with passing `computeHistory` unit tests) **and/or** browser `PracticeExercise` **and/or** verified emulator/IaC `HandsOnLab` with cleanup and `self-completed` notes.

### 5.4 `D5` Advanced Architecture Gate
* [ ] All `D4` gates pass **plus** `Cost ≥ 2`, cross-service blast-radius analysis, multi-region consistency/RPO/RTO trade-offs, FinOps pricing traps (NAT egress, cross-AZ traffic, idle provisioned throughput vs serverless inflection points), and cross-provider trade-off depth.
* [ ] Anchored by a multi-service capstone simulation or diagnostic `ChallengeLab` forcing trade-off resolution under conflicting reliability, security, latency, and cost constraints.

### 5.5 Repository Invariant Checks before Merging Service Work
* [ ] Unique global `ConceptMeta`, `LessonMeta`, `LabMeta`, and `PracticeExercise` IDs confirmed across all registered domains.
* [ ] Metadata/body isolation verified (`meta.ts` never imports `<concept>.ts` or simulations).
* [ ] All relative doc links, external provider doc URLs, and cross-concept links resolve cleanly.
* [ ] Production Vite build (`npm run build`), targeted Vitest suites (`npm test -- <scope>`), ESLint (`npm run lint`), and TypeScript check (`npm run typecheck`) executed and passing prior to merging implementation PRs.

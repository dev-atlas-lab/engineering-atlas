# Cloud Service Coverage Audit — Executive Summary

> **Audit Date:** `2026-12-07` · **Repository Baseline:** `origin/main` (`f69483a`) · **Audit Suite:** [Matrix](./SERVICE_COVERAGE_MATRIX.md) · [Cross-Cloud Mapping](./CROSS_CLOUD_SERVICE_MAPPING.md) · [Gap Analysis](./SERVICE_COVERAGE_GAP_ANALYSIS.md) · [Blueprint](./SERVICE_CURRICULUM_BLUEPRINT.md) · [13-Phase Roadmap](./AZURE_AWS_CURRICULUM_ROADMAP.md)

---

## 1. Headline Verdict

Engineering Atlas has built a crisp, interactive pedagogical foundation—delivering **`3` active domains, `40` categories, `210` active concepts (`0` `coming-soon`), `511` lessons, `79` labs, `19` browser Practice exercises, and `3` Learning Paths**. However, **depth across the Azure and AWS cloud ecosystems is overwhelmingly entry-level and severely unbalanced**:

* **`152` of `210` concepts (`72.4%`)** live in vendor-neutral `kubernetes-fundamentals` (`274` lessons, `33` labs), and **`24`** sit in `networking-fundamentals` (`51` lessons, `15` labs), while `cloud-fundamentals` has **`34` concepts** (`186` lessons including `56` `provider` lessons, `31` labs, **`0` Practice exercises**).
* Across **`210` standalone `Cloud service`s audited (`93 Azure`, `117 AWS`)**:
  * **`108` (`51.4%`) are `D0 — Missing`** (`45 Azure`, `63 AWS`)
  * **`44` (`21.0%`) are `D1 — Overview`** (`22 Azure`, `22 AWS`)
  * **`56` (`26.7%`) are `D2 — Fundamentals`** (`25 Azure`, `31 AWS`)
  * **`2` (`1.0%`) reach `D3 — Engineering`** (`1 Azure`: `Azure VNet`; `1 AWS`: `Amazon VPC`)
  * **`0` (`0.0%`) reach `D4 — Production`**
  * **`0` (`0.0%`) reach `D5 — Advanced Architecture`**
* Across **all `241` audited items** (adding `16` capabilities, `8` patterns, `4` supporting technologies, and `3` management concepts): **`112` (`46.5%`) `D0`**, **`49` (`20.3%`) `D1`**, **`68` (`28.2%`) `D2`**, **`12` (`5.0%`) `D3`**, **`0` `D4`**, **`0` `D5`**.
* **Five core cloud domains are virtually empty (`94%`–`100%` `D0`/`D1`):** **Databases & Caching (`4.4`: `10/16 D0, 6/16 D1`)**, **Messaging, Eventing & Integration (`4.8`: `17/18 D0, 1 D1`)**, **Data Engineering & Analytics (`4.9`: `16/16 D0`)**, **AI & Machine Learning (`4.10`: `15/15 D0`)**, and **DevOps & Developer Services / IaC (`4.12`: `11/11` services `D0`, `14/14` total `D0`)**.

---

## 2. Direct Answers to All 10 Primary Audit Questions

| # | Audit Question | Verified Answer (`2026-12-07`) |
|---|---|---|
| **1** | **Which Azure & AWS service domains are currently represented?** | Only foundational infrastructure primitives appear consistently (`4.1` Compute, `4.3` Storage, `4.5` Networking, `4.6` IAM, `4.7` Security basics, `4.11` Monitoring basics, `4.13` Cost/Org overview, `4.14` DR overview). Even well-represented domains drop to introductory mentions across workload PaaS, Databases, and Managed Kubernetes. |
| **2** | **Which major services are already covered?** | `28` of `34` `cloud-fundamentals` concepts carry both Azure and AWS `providerDetails` (`56` provider lessons), touching flagship IaaS/network/storage/security names (`VMs/EC2`, `VMSS/Auto Scaling`, `Functions/Lambda`, `ACA/ECS/Fargate`, `Blob/S3`, `VNet/VPC`, `ALB/AppGW`, `NLB/Azure LB`, `Front Door/CloudFront`, `Private Link/PrivateLink`, `Entra/IAM`, `Key Vault/KMS`, `Monitor/CloudWatch`). |
| **3** | **Which services have only introductory coverage (`D1`)?** | **`44` `Cloud service`s** sit at **`D1 — Overview`**, including **`AKS`**, **`EKS`**, **`Azure App Service`**, **`AWS Elastic Beanstalk`**, **`Azure SQL DB`**, **`SQL MI`**, **`Cosmos DB`**, **`Amazon RDS`**, **`Aurora`**, **`DynamoDB`**, **`AWS Step Functions`**, **`ExpressRoute`**, **`Direct Connect`**, **`Azure Backup`**, **`AWS Backup`**, **`Azure Arc`**, **`AWS Outposts`**, **`Control Tower`**, **`Cost Management`**, **`Cost Explorer`**. |
| **4** | **Which services have meaningful technical depth (`D3`+ today)?** | Under the strict **4-Pillar `D3` Anti-Inflation Gate** (`Arch ≥ 2`, `Int ≥ 2`, `Cfg ≥ 2`, `Integ ≥ 2` + verified docs + applied assessment), only **`2` `Cloud service`s (`1.0%`)** qualify at **`D3`**: `Azure VNet` (`1` Azure) and `Amazon VPC` (`1` AWS)—reinforced by `networking-fundamentals` Module 9 (`net-practice-scenario-cloud-egress`, CLI/IaC route-check concepts, and topology sims)—alongside **`10` capabilities/patterns/supporting technologies** (`Kubernetes Foundations`, `Azure Subnets/UDRs`, `NSGs`, `AWS Subnets/Route Tables`, `Security Groups/NACLs`, `Multi-Tier VPC/VNet Reference Architecture`, `Azure RBAC`, `AWS IAM Policies`, `Log Analytics`, `CloudWatch Logs`). **`0` services reach `D4` or `D5`.** |
| **5** | **Which services have architecture explanations and internal mechanism coverage?** | Core concepts in `cloud-fundamentals` and `networking-fundamentals` Module 9 (`VNet/VPC`, `Routing`, `LB`, `IAM/STS`, `KMS`, `VMSS`, `Blob/S3`, `Monitor/CloudWatch`) explain conceptual flow cleanly (`Arch=2`, `Int=1–2`) with SVG diagrams, yet **`24` of `34` Cloud concept modules lack `CodeBlock`s** (`0` of `34` contain cloud CLI provisioning or IaC snippets), throttling configuration and integration depth (`Cfg=1`, `Integ=1`). |
| **6** | **Which services have practical labs?** | `cloud-fundamentals` provides **`3` hands-on labs** (`run-and-inspect-a-container-locally`, `inspect-a-token-lab`, `trace-dns-resolution-locally`), **`6` challenge labs**, **`0` browser `PracticeExercise` entries** (vs. `19` across K8s & Networking), and leaves **`7` concepts completely lab-less** (`cloud-service-models`, `cloud-deployment-models`, `serverless-functions`, `data-centers-and-edge-locations`, `application-load-balancing`, `network-load-balancing`, `block-storage`). |
| **7** | **Which services have interactive simulations?** | **`22` deterministic simulations** exist in `cloud-fundamentals` (+ `1` cloud topology and `1` firewall rule sim in Networking Mod 7/9). `21` of `22` Cloud simulations carry passing unit tests covering VM sizing, autoscale, zone/region failover, IAM/RBAC evaluation, KMS envelope encryption, log/trace investigation, and packet routing; **`1` of `22` (`sharedResponsibilitySimulation`) currently has zero unit test coverage**, and **no simulations exist** for serverless cold starts, databases, messaging queues/streams, CNI IP exhaustion, or IaC drift. |
| **8** | **Which services have operational and troubleshooting coverage?** | Concentrated heavily in `monitoring-and-observability` (`logging`, `metrics-and-alerting`, `distributed-tracing`, `end-to-end-incident-investigation`) and `networking-fundamentals` Modules 7 & 9. Across almost all Compute, Storage, Security, and DR modules, **`Ops = 0`** and **`Trb = 0–1`**. Furthermore, `log-investigation.ts` (`'payment'`) and `trace-waterfall.ts` (`'bank-api'`) contradict each other on the exact same incident. |
| **9** | **Which important services are missing entirely (`D0`)?** | **`108` `Cloud service`s (`51.4%`)**, spanning almost the entire modern cloud workload layer: **Service Bus, SQS, SNS, Event Grid, EventBridge, Event Hubs, Kinesis, API Management, API Gateway, Logic Apps, Managed PostgreSQL/MySQL, Azure Managed Redis, ElastiCache, Microsoft Fabric, ADF, Glue, Athena, Redshift, Databricks, OpenSearch, Microsoft Foundry, Bedrock, SageMaker AI, Bicep, CloudFormation, CDK, CodePipeline, Azure DevOps, Landing Zones, Azure Migrate, MGN, DMS.** |
| **10** | **What should be developed next, and in what order?** | Execute the **13-Phase Roadmap**: **Phase 1–2 (`P0`)** fix confirmed factual/lifecycle errors (`Snowcone`, `Basic LB`, `Azure Local`, `disaster-recovery.ts`, `cloud-service-models.ts`, `virtual-networks.ts`, etc.), add `sharedResponsibilitySimulation` tests, activate Cloud's `0 -> 10` Practice Engine pilot on lab-less concepts, and resolve sidebar/path scalability (`FIND-ARCH-02`..`04`). **Phases 3–6 (`P0`)** elevate Compute/Serverless, close **Databases (`4.4`)**, elevate IAM/Security to `D4`/`D5`, and Storage (`4.3`) to `D4`. **Phases 7–9 (`P1`)** complete Advanced Networking, **Messaging (`4.8`)**, and **AKS/EKS/ECS/ACA**. **Phases 10–13 (`P2`–`P3`)** close **IaC/DevOps (`4.12`)**, **Observability/FinOps (`4.11`/`4.13`)**, **Data (`4.9`)**, and **AI/ML/Migration/Hybrid + `D5` Capstones**. |

---

## 3. Historical Claims Revalidated Against Repository Truth

| Historical Assumption Cited Before Audit | Verified Repository Fact (`2026-12-07`) | Verdict |
|---|---|---|
| `ProviderId` is `'azure' \| 'aws'` | Confirmed in `src/content/providers.ts`. | **Confirmed** |
| Previously reported `56` provider lessons | Exact count across all 10 `cloud-fundamentals` `meta.ts` files is **`56` `provider` lessons** (`28` Azure + `28` AWS) among `186` Cloud lessons (`511` total platform lessons). | **Confirmed** |
| `28` of `34` Cloud concepts carry Azure + AWS | Exact match (`28` concepts carry `1` Azure + `1` AWS provider lesson; `6` carry `0`). | **Confirmed** |
| K8s lacks dedicated AKS/EKS provider coverage | `152` active concepts / `274` lessons / `33` labs in `kubernetes-fundamentals` have **`0` provider lessons** (`AKS`/`EKS` sit at `D1` via 2-line cloud concept notes). | **Confirmed** |
| `CLOUD_FUNDAMENTALS_CURRICULUM.md` claims Network Security & DR are Coming soon & every simulation is tested | **False / Stale:** All `34` concepts are `available` (`0` coming-soon platform-wide); `sharedResponsibilitySimulation` has **zero `.test.ts` coverage**. | **Corrected** |

---

## 4. Highest-Priority Next Action (`Phase 1 Implementation Ticket`)

Before adding new services, authorize **`Phase 1 — Slice 1` (`fix/cloud-accuracy-practice-pilot`)**:
1. Remediate all **11 confirmed factual inaccuracies** and **6 outdated product/lifecycle references** (`2026-12-07` verified) across `cloud-fundamentals`, `networking-fundamentals` Mod 9, `paths.ts`, and curriculum status docs.
2. Add missing unit tests for `sharedResponsibilitySimulation` (`FIND-ARCH-06`) and close the raw-glob test guard gap on `domain.ts` (`FIND-ARCH-04`).
3. Launch the **Cloud Practice Engine Pilot (`0 -> 10` deterministic `PracticeExercise` drills)** closing all `7` currently lab-less `cloud-fundamentals` concepts plus IAM/RBAC JSON policy drills.

---

## 5. Complete Audit Deliverable Set

1. **[SERVICE_COVERAGE_MATRIX.md](./SERVICE_COVERAGE_MATRIX.md)** — Canonical 15-domain taxonomy (`241` items; `210` `Cloud service`s), full 15-dimension coverage matrix, source-file evidence, and `2026-12-07` official doc anchors.
2. **[CROSS_CLOUD_SERVICE_MAPPING.md](./CROSS_CLOUD_SERVICE_MAPPING.md)** — Native-first comparisons across all `10` prompt anchors + domain-by-domain equivalence matrix (`Direct` / `Partial` / `Alternative` / `None`).
3. **[SERVICE_COVERAGE_GAP_ANALYSIS.md](./SERVICE_COVERAGE_GAP_ANALYSIS.md)** — Confirmed Findings vs. Unverified Hypotheses spanning missing domains, shallow `D1`/`D2` depths, zero Practice adoption, factual errors, duplication with `networking-fundamentals`, and `FIND-ARCH-01`..`07`.
4. **[SERVICE_CURRICULUM_BLUEPRINT.md](./SERVICE_CURRICULUM_BLUEPRINT.md)** — Tier 1–3 service matrix, 6-level pedagogical progression, `ADR-001`–`011` contract alignment, and PR quality gates (`D3` 4-Pillar Gate, `D4`, `D5`).
5. **[AZURE_AWS_CURRICULUM_ROADMAP.md](./AZURE_AWS_CURRICULUM_ROADMAP.md)** — `P0`–`P3` prioritized **13-Phase Implementation Roadmap**, milestone metrics, deferred/bundled decisions, and Phase 1 execution blueprint.
6. **[PRODUCT_ROADMAP.md](../PRODUCT_ROADMAP.md)** — Cross-referenced under active cross-cutting planning initiatives without altering shipped `M0`–`M5+` milestones.

---

## 6. Phase 1 Completion Addendum (`2026-12-08`)

Following merge of PR #37, **Phase 1 (`fix/cloud-accuracy-practice-pilot`)** completed all baseline remediation and Cloud Practice Pilot objectives while leaving the `2026-12-07` `D0`–`D5` service expansion audit metrics clearly preserved as historical baseline:

- **Accuracy & Lifecycle Remediation (`20/20` Closed):** Resolved all `11` technical inaccuracies, `6` retired/stale service references (`Azure Local`, `AWS Snowcone` / `Snowball Edge`, `Azure Basic LB` retirement, `Azure SQL Failover Groups`, `Azure Spot VMs`, GA `Predictive autoscale`, `Azure Cross-region Load Balancer`, fiber RTT, subnet `.2`/`.3` reservations, Cosmos DB/DynamoDB row, `log-investigation` vs. `trace-waterfall` alignment), and `3` core doc inconsistencies ([traceable checklist](./SERVICE_COVERAGE_GAP_ANALYSIS.md#4-phase-1-remediation-status--traceable-checklist-2026-12-08)).
- **Cloud Practice Engine Pilot (`0 -> 10` Exercises; `29` Total Platform-Wide):** Added `10` deterministic `PracticeExercise` drills in [cloud-exercises.ts](../../src/content/cloud-fundamentals/practice/cloud-exercises.ts), lazily wired in [practice-loaders.ts](../../src/content/practice-loaders.ts), attached to all **`7` previously lab-less Cloud concepts** plus IAM, Object Storage, and DR (`34/34` Cloud concepts now carry interactive practice/lab coverage).
- **Simulation & Boundary Test Parity (`22/22` Cloud Simulations Tested):** Added [shared-responsibility-model.test.ts](../../src/content/cloud-fundamentals/cloud-computing-models/shared-responsibility-model.test.ts) and strengthened `cloud-fundamentals/index.test.ts` (`./domain.ts` raw check) and `registry.test.ts` (`29` registered exercises).
- **Next Gate:** **Phase 2** (Platform Architecture Scaling — sidebar navigation scaling, `multi-domain` path evolution, K8s test parity) followed by **Phases 3–6 (`P0`)** core Compute, Databases, IAM/Security, and Storage engineering elevation.

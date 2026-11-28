# Provider Icon Source & Licensing Audit (ADR-009 — Slice 0)

**Date:** 2026-11-28
**Related ADR:** [ADR-009: Provider-Specific SVG Visual System](../decisions/ADR-009-provider-specific-svg-visual-system.md) (`Proposed`)
**Repository audited for:** `dev-atlas-lab/engineering-atlas` (GitHub visibility: **PUBLIC**; no root `LICENSE` file currently present)
**Scope:** Documentation-only upstream source, version, and licensing audit. No SVG files or vendor archives were downloaded or vendored during this audit.

---

## 1. Executive Summary

Under [ADR-009](../decisions/ADR-009-provider-specific-svg-visual-system.md), each provider visual system (`kubernetes`, `azure`, `aws`) is audited and cleared **independently** before any SVG asset may be committed to this repository. Because `dev-atlas-lab/engineering-atlas` is a **public GitHub repository**, any raw `.svg` file committed under `src/engines/visualization/assets/` is redistributed publicly as a standalone file — not merely displayed as part of a rendered educational web page.

| Provider Visual System | Primary Official Source | Audited Version / Commit | Clearance Status | Adoption Decision |
|---|---|---|---|---|
| **Kubernetes** | `kubernetes/community/icons` | Commit `a620d469b204a55912856084eae1f92a299b4852` (2026-11-18) | **`CLEARED`** | Eligible for unmodified redistribution under **Apache-2.0** (or CC-BY-4.0), subject to Linux Foundation Trademark Usage Guidelines and attribution notices. First eligible pilot provider. |
| **Microsoft Azure** *(+ Microsoft Entra ID)* | Microsoft Learn Azure Architecture Icons & Entra Architecture Icons | Azure: Nov 2026 update (page updated 2026-11-04); Entra: Oct 12, 2023 update (page updated 2023-10-23). *ZIP archives not downloaded.* | **`NEEDS_LEGAL_REVIEW`** | **Defer vendoring.** Public Learn terms permit use in architectural diagrams/training materials, but public-repo redistribution of standalone SVGs and click-through ZIP terms are not yet verified. |
| **AWS** | AWS Architecture Icons (`aws.amazon.com/architecture/icons/`) | Quarterly cadence (Q1/Q2/Q3; no Q4); Trademark Guidelines updated 2026-11-05. *ZIP archive not downloaded.* | **`NEEDS_LEGAL_REVIEW`** | **Defer vendoring.** No explicit public-repo redistribution license found on web page; AWS Trademark Guidelines restrict third-party publication licenses and fair use of logos. High likelihood of remaining `DEFERRED` unless AWS clarifies permission. |

**Key outcome for Tier 1 scenes:** All three Tier 1 scenes (`rbacScopeScene`, `managedIdentityScene`, `instanceRoleScene`) belong to Azure and AWS. Because both providers are currently **`NEEDS_LEGAL_REVIEW`** and their click-through ZIP packages have not been inspected, **zero Tier 1 nodes are cleared for `USE_OFFICIAL_ASSET` today**. Under ADR-009's independent adoption policy, Tier 1 Azure/AWS scenes remain generic until cleared, while **Kubernetes** is immediately cleared to serve as the first real-asset pilot once ADR-009 is accepted and Slices 1–2 are complete.

---

## 2. Source Inventory and Pinned Versions / SHAs

| Provider | Official Distribution URL | Supporting Terms / Guidelines URL(s) | Audited Release / Pinned Reference | Archive Downloaded? |
|---|---|---|---|---|
| **Kubernetes** | `https://github.com/kubernetes/community/tree/master/icons` | `https://github.com/kubernetes/community/blob/master/icons/README.md`<br>`https://github.com/kubernetes/community/blob/master/LICENSE`<br>`https://www.linuxfoundation.org/legal/trademark-usage` | Git commit `a620d469b204a55912856084eae1f92a299b4852` (2026-11-18, *"Restore the width of the white box in the vpa icon to match hpa"*) | No (inspected live tree and `README.md` via GitHub API) |
| **Microsoft Azure** | `https://learn.microsoft.com/en-us/azure/architecture/icons/` | `https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks` | Page last updated `2026-11-04`; latest icon batch listed: **November 2026** (ZIP filename & SHA-256 unverified) | No (click-through ZIP gated by terms acceptance; prohibited in Slice 0) |
| **Microsoft Entra ID** | `https://learn.microsoft.com/en-us/entra/architecture/architecture-icons` | `https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks` | Page last updated `2023-10-23`; latest package listed: **October 12, 2023** (ZIP filename & SHA-256 unverified) | No (click-through ZIP gated by terms acceptance; prohibited in Slice 0) |
| **AWS** | `https://aws.amazon.com/architecture/icons/` | `https://aws.amazon.com/trademark-guidelines/` | Quarterly release cadence (Q1 end of Jan, Q2 end of Apr, Q3 end of Jul; no Q4). Trademark Guidelines last updated `2026-11-05`. Exact ZIP filename & SHA-256 unverified. | No (prohibited in Slice 0) |

---

## 3. Per-Provider Licensing Findings

### 3.1 Kubernetes Community Icons — Status: `CLEARED`

- **Official source:** `https://github.com/kubernetes/community/tree/master/icons`
- **Pinned commit SHA:** `a620d469b204a55912856084eae1f92a299b4852` (2026-11-18)
- **Applicable license (explicitly scoped to the icon set):**
  From `icons/README.md` (`https://github.com/kubernetes/community/blob/master/icons/README.md`):
  > "The Kubernetes Icons Set is licensed under a choice of either Apache-2.0 or CC-BY-4.0 (Creative Commons Attribution 4.0 International). The Kubernetes logo is a registered trademark of The Linux Foundation, and use of it as a trademark is subject to The Linux Foundation's Trademark Usage Guidelines at https://www.linuxfoundation.org/trademark-usage/."
  - Note that the main Kubernetes wheel logo lives separately at `https://github.com/kubernetes/kubernetes/tree/master/logo` and is **not** part of `kubernetes/community/icons`.
- **Redistribution in public repo and deployed website:** **Permitted** under Apache-2.0 (preferred for a software repository) or CC-BY-4.0. Both licenses expressly grant reproduction, distribution, and public display rights in public or private repositories and bundled web applications, provided copyright/license notices are retained.
- **Trademark, attribution, and modification obligations:**
  - Preserve the Apache-2.0 license notice and attribution to the Kubernetes community in `ATTRIBUTIONS.md` and `MANIFEST.json`.
  - Under Linux Foundation Trademark Usage Guidelines (`https://www.linuxfoundation.org/legal/trademark-usage`):
    > "A logo should not be displayed with color variations, or with other elements superimposed on top of the logo."
    - Keep all Kubernetes icon SVGs **unmodified** (no color changes, no design alterations, no aspect-ratio distortion).
    - Do not imply endorsement, sponsorship, or certification by CNCF or The Linux Foundation.
    - Include trademark notice: *"Kubernetes® is a registered trademark of The Linux Foundation."*
- **Technical finding from verified upstream tree (`a620d469b204a55912856084eae1f92a299b4852`):**
  - `icons/svg/resources/` (31 icons) and `icons/svg/infrastructure_components/` (4 icons: `ca.svg`, `control-plane.svg`, `etcd.svg`, `node.svg`) provide **both `labeled/` and `unlabeled/`** SVG variants.
  - `icons/svg/control_plane_components/` (6 icons: `api.svg`, `c-c-m.svg`, `c-m.svg`, `k-proxy.svg`, `kubelet.svg`, `sched.svg`) currently provides **`labeled/` SVGs only** (no `unlabeled/` directory). Because Engineering Atlas nodes always render an adjacent text label, using `unlabeled/` SVGs avoids redundant miniature text inside `20×20` icons — meaning `control_plane_components/labeled/*.svg` requires visual legibility inspection before adoption.

---

### 3.2 Microsoft Azure Architecture Icons (+ Microsoft Entra ID) — Status: `NEEDS_LEGAL_REVIEW`

- **Official sources:**
  - Azure Architecture Icons: `https://learn.microsoft.com/en-us/azure/architecture/icons/` (updated `2026-11-04`, November 2026 batch).
  - Microsoft Entra Architecture Icons: `https://learn.microsoft.com/en-us/entra/architecture/architecture-icons` (updated `2023-10-23`, October 12, 2023 batch).
- **Applicable terms (Microsoft Learn "Icon terms"):**
  - Azure page:
    > "Microsoft permits the use of these icons in architectural diagrams, training materials, or documentation. You can copy, distribute, and display the icons only for the permitted use unless granted explicit permission by Microsoft. Microsoft reserves all other rights."
  - Entra page:
    > "Microsoft permits the use of these icons in architectural diagrams, training materials, or documentation. You might copy, distribute, and display the icons only for the permitted use unless granted explicit permission by Microsoft. Microsoft reserves all other rights."
- **Guidelines & Trademark obligations:**
  - Azure/Entra "General guidelines":
    - Do: Use icons to illustrate how products work together; include product name close to the icon; use icons as they appear within Azure.
    - Don't: Do not crop, flip, rotate, distort, or change icon shape; do not use Microsoft product icons to represent your own product/service (Entra also prohibits use in marketing communications).
  - Microsoft Trademark and Brand Guidelines (`https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks`):
    > "However, our logos, app and product icons, illustrations, photographs, videos, and designs can never be used without an express license."
    - Requires a trademark footnote (e.g., *"Microsoft, Azure, and Microsoft Entra are trademarks of the Microsoft group of companies."*), prohibits implying endorsement or affiliation, and reserves Microsoft's right to revoke permission at any time.
- **Why `NEEDS_LEGAL_REVIEW` (not `CLEARED`):**
  1. **Public repository redistribution vs. web display:** While rendering icons inside educational diagrams on the deployed Engineering Atlas website aligns with *"architectural diagrams, training materials, or documentation"*, committing standalone `.svg` files into a **public, forkable GitHub repository** (`dev-atlas-lab/engineering-atlas`) redistributes raw icon files where downstream forkers could reuse them outside permitted purposes. Whether public-repo source inclusion is covered by *"copy, distribute, and display the icons only for the permitted use"* requires human/legal confirmation (and confirmation via `trademarks@microsoft.com` if ambiguous).
  2. **Uninspected click-through ZIP terms:** Both pages require clicking *"I agree to the above terms"* to download the ZIP, and the Entra page notes the ZIP bundles a *"branding playbook ... and terms of use"*. Because downloading packages is out of scope for Slice 0, any additional package-internal terms and exact filenames remain uninspected.
  3. **Future repository license interaction:** Proprietary Microsoft icons (*"Microsoft reserves all other rights"*) cannot be covered by any future open-source repository license and would require an explicit exclusion clause in `LICENSE` / `ATTRIBUTIONS.md`.

---

### 3.3 AWS Architecture Icons — Status: `NEEDS_LEGAL_REVIEW`

- **Official source:** `https://aws.amazon.com/architecture/icons/`
- **Supporting terms:** AWS Trademark Guidelines & License Terms (`https://aws.amazon.com/trademark-guidelines/`, last updated `2026-11-05`).
- **Applicable statements inspected:**
  - AWS Architecture Icons page:
    > "We allow customers and partners to use these toolkits and assets to create architecture diagrams. AWS architecture icons are designed to be simple, so you can easily use them in diagrams. You can also put icons in materials like whitepapers, presentations, data sheets, and posters."
  - AWS Trademark Guidelines §3(d), §9, §13, §15:
    - §3(d): *"Any use of the AWS Marks or Program Content outside the scope of the foregoing licenses requires Licensor's prior written permission."*
    - §9 (Logo Display): *"You will not alter the logo images in any manner, including but not limited to changing the proportion, color, or font of the AWS Marks, or adding or removing any elements to or from the images."* Requires clear space and readable backgrounds.
    - §13 (Fair Use): *"Any such use should be in plain text only (no logos) and used to make true factual statements."*
    - §15 (Third Party Publications): *"In most cases, AWS does not provide licenses or other authorization for use of AWS content in third party publications, including screenshots, diagrams, code, documentation, or other copyrightable materials. However, AWS does not object to limited fair use of such materials for educational or non-profit purposes."*
- **Why `NEEDS_LEGAL_REVIEW` (higher risk of `DEFERRED`):**
  1. **No explicit redistribution grant:** Unlike Kubernetes (Apache-2.0 / CC-BY-4.0) or Microsoft's narrower *"copy, distribute, and display"* text, the AWS Architecture Icons web page contains **no formal license or redistribution clause** — only a general statement allowing *"customers and partners"* to create architecture diagrams and materials.
  2. **Tension with AWS Trademark Guidelines:** §13 limits fair use to plain text (no logos), §15 states AWS generally does not grant licenses for third-party publications while not objecting to *"limited fair use ... for educational or non-profit purposes"*, and §3(d) requires prior written permission outside narrow customer/partner agreements.
  3. **Uninspected Asset Package ZIP:** Because Slice 0 prohibits downloading the AWS Asset Package ZIP, any license/terms text bundled inside the ZIP and exact internal SVG filenames (including whether AWS STS has a distinct official icon) remain unverified.
  4. **Recommended escalation:** Inspect any terms file inside the official AWS Asset Package ZIP during legal review, and if public-repo redistribution remains unclear, either request written clarification from `trademarks@amazon.com` or move AWS to **`DEFERRED`** (keeping AWS scenes generic under ADR-009's independent adoption policy).

---

## 4. Tier 1 Asset Inventory (Node-by-Node Audit)

All nodes below were verified directly against the committed scene definitions in `src/content/cloud-fundamentals/identity-and-access-management/`.

Because **Microsoft Azure** and **AWS** are both **`NEEDS_LEGAL_REVIEW`** and their ZIP archives were not downloaded in Slice 0, **every candidate official cloud asset below is marked `DEFER`**, while link-local metadata endpoints (`imds`) are marked **`KEEP_GENERIC`**.

### 4.1 `rbacScopeScene` (`azure-rbac-scope-explorer`)
Source: `src/content/cloud-fundamentals/identity-and-access-management/authorization-and-policies.scenes.ts` (topology, 10 nodes).
*Layout note:* Bottom row (`appWeb`, `sqlOrders`, `kvProd`, `vmTest` at `x: 0, 140, 280, 400`) currently has a 4 px overlap between `kvProd` (`280..404`) and `vmTest` (`400..524`) that must be fixed if/when migrated.

| Scene ID / Node ID | Conceptual Resource Represented | Proposed Official Asset | Exact Upstream Path / Identifier | Semantic Equivalence Evidence | Provider Status | Decision |
|---|---|---|---|---|---|---|
| `azure-rbac-scope-explorer` / `corp` | Azure Management Group (`Management group: Corp`) | `azure:management-groups` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Node `data.Level = 'Management group'`; Azure scope hierarchy top level | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-rbac-scope-explorer` / `prod` | Azure Subscription (`Subscription: Prod`) | `azure:subscriptions` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Node `data.Level = 'Subscription'`, trusts one Microsoft Entra tenant | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-rbac-scope-explorer` / `dev` | Azure Subscription (`Subscription: Dev`) | `azure:subscriptions` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Node `data.Level = 'Subscription'` | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-rbac-scope-explorer` / `rgWeb` | Azure Resource Group (`RG: rg-web`) | `azure:resource-groups` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Node `data.Level = 'Resource group'` | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-rbac-scope-explorer` / `rgData` | Azure Resource Group (`RG: rg-data`) | `azure:resource-groups` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Node `data.Level = 'Resource group'` | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-rbac-scope-explorer` / `rgDev` | Azure Resource Group (`RG: rg-dev`) | `azure:resource-groups` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Node `data.Level = 'Resource group'` | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-rbac-scope-explorer` / `appWeb` | Azure Web App (`app-web`, `data.Type = 'Web app'`) | `azure:app-services` *(verify whether App Service is intended)* | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Label says `Web app` without explicitly naming Azure App Service; confirm editorial intent before mapping | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-rbac-scope-explorer` / `sqlOrders` | Azure SQL Database (`sql-orders`, `data.Type = 'SQL database'`) | `azure:sql-database` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Azure RBAC resource under `rg-data`; `data.Type = 'SQL database'` | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-rbac-scope-explorer` / `kvProd` | Azure Key Vault (`kv-prod`, `data.Type = 'Key Vault (Azure RBAC permission model)'`) | `azure:key-vault` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Explicitly names Azure Key Vault with Azure RBAC permission model | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-rbac-scope-explorer` / `vmTest` | Azure Virtual Machine (`vm-test`, `data.Type = 'Virtual machine'`) | `azure:virtual-machine` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Azure VM resource under `rg-dev` | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |

### 4.2 `managedIdentityScene` (`azure-managed-identity-flow`)
Source: `src/content/cloud-fundamentals/identity-and-access-management/workload-and-federated-identity.scenes.ts` (sequence, 4 nodes).

| Scene ID / Node ID | Conceptual Resource Represented | Proposed Official Asset | Exact Upstream Path / Identifier | Semantic Equivalence Evidence | Provider Status | Decision |
|---|---|---|---|---|---|---|
| `azure-managed-identity-flow` / `app` | Application running on an Azure VM (`App on the VM`) | `azure:virtual-machine` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Scene title and steps specifically describe an Azure VM with an attached managed identity | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-managed-identity-flow` / `imds` | Azure Instance Metadata Service (`169.254.169.254`) | None (generic `gateway`) | N/A — link-local platform endpoint, not a standalone Azure Portal resource | No semantically exact standalone Azure Architecture service icon; must not substitute VM or API Management icon | N/A | **`KEEP_GENERIC`** |
| `azure-managed-identity-flow` / `entra` | Microsoft Entra ID (`Microsoft Entra ID`) | `azure:entra-id` | `UNVERIFIED` *(verify whether SVG is in Nov 2026 Azure ZIP or Oct 2023 Microsoft Entra ZIP)* | Explicitly names Microsoft Entra ID issuing managed identity access tokens | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `azure-managed-identity-flow` / `kv` | Azure Key Vault (`Key Vault`) | `azure:key-vault` | `UNVERIFIED` *(Nov 2026 Azure ZIP not downloaded)* | Explicitly names Key Vault with Azure RBAC (`Key Vault Secrets User`) | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |

### 4.3 `instanceRoleScene` (`aws-instance-role-flow`)
Source: `src/content/cloud-fundamentals/identity-and-access-management/workload-and-federated-identity.scenes.ts` (sequence, 4 nodes).
*Note:* `federationScene` in the same file is provider-agnostic and remains `KEEP_GENERIC` permanently.

| Scene ID / Node ID | Conceptual Resource Represented | Proposed Official Asset | Exact Upstream Path / Identifier | Semantic Equivalence Evidence | Provider Status | Decision |
|---|---|---|---|---|---|---|
| `aws-instance-role-flow` / `app` | Application running on Amazon EC2 (`App on EC2`) | `aws:ec2` | `UNVERIFIED` *(AWS Asset Package ZIP not downloaded)* | Scene title and steps describe an EC2 instance launched with an IAM instance profile | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `aws-instance-role-flow` / `imds` | EC2 Instance Metadata Service v2 (`169.254.169.254`) | None (generic `gateway`) | N/A — instance-local metadata endpoint, not a standalone AWS service icon | No semantically exact standalone AWS service icon; must not substitute EC2 or IAM icon | N/A | **`KEEP_GENERIC`** |
| `aws-instance-role-flow` / `sts` | AWS Security Token Service (`AWS STS`) | `aws:sts` *(conditional on exact STS icon existing)* | `UNVERIFIED` *(AWS Asset Package ZIP not downloaded; verify distinct STS resource icon vs. IAM)* | Explicitly names AWS STS issuing temporary role credentials; do **not** substitute generic AWS IAM if no exact STS icon exists | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |
| `aws-instance-role-flow` / `s3` | Amazon S3 (`Amazon S3`) | `aws:s3` | `UNVERIFIED` *(AWS Asset Package ZIP not downloaded)* | Explicitly names Amazon S3 authorizing `s3:GetObject` | `NEEDS_LEGAL_REVIEW` | **`DEFER`** |

---

## 5. Cleared Pilot Reference — Verified Kubernetes SVG Inventory

Because **Kubernetes (`kubernetes/community/icons` @ `a620d469b204a55912856084eae1f92a299b4852`)** is the only provider currently **`CLEARED`**, its exact upstream SVG paths were verified via the GitHub API (without downloading any SVG files) as a ready reference for a future Kubernetes pilot (e.g., `pvPvcStorageClassScene` or `clusterArchitectureScene`):

- **Verified `unlabeled/` resource SVGs** (`icons/svg/resources/unlabeled/`):
  `pod.svg`, `deploy.svg`, `rs.svg`, `sts.svg`, `ds.svg`, `job.svg`, `cronjob.svg`, `svc.svg`, `ep.svg`, `ing.svg`, `netpol.svg`, `pv.svg`, `pvc.svg`, `sc.svg`, `vol.svg`, `cm.svg`, `secret.svg`, `sa.svg`, `role.svg`, `c-role.svg`, `rb.svg`, `crb.svg`, `ns.svg`, `hpa.svg`, `vpa.svg`, `quota.svg`, `limits.svg`, `crd.svg`, `group.svg`, `user.svg`, `psp.svg`.
- **Verified `unlabeled/` infrastructure SVGs** (`icons/svg/infrastructure_components/unlabeled/`):
  `control-plane.svg`, `node.svg`, `etcd.svg`, `ca.svg`.
- **Verified `labeled/`-only control plane SVGs** (`icons/svg/control_plane_components/labeled/` — *no `unlabeled/` variant upstream*):
  `api.svg`, `sched.svg`, `c-m.svg`, `c-c-m.svg`, `kubelet.svg`, `k-proxy.svg`.

*Pilot implication:* Scenes built solely from `resources/unlabeled/` + `infrastructure_components/unlabeled/` (for example, `pvPvcStorageClassScene`: `pod.svg`, `pvc.svg`, `pv.svg`, `sc.svg` while keeping `provisioner` and `backing` generic) avoid the `labeled/`-only tiny-text question entirely and make the cleanest first real-asset pilot!

---

## 6. Deferred Items and Unresolved Questions

1. **Microsoft Azure / Entra public-repo redistribution review:** Human/legal review must inspect the click-through ZIP terms/branding playbook for the November 2026 Azure package and October 2023 Entra package and confirm whether committing unmodified `.svg` files to this **public** GitHub repository is within Microsoft's permitted use (or request clarification from `trademarks@microsoft.com`).
2. **AWS Architecture Icons legal review:** Human/legal review must inspect the official AWS Asset Package ZIP contents for any embedded license/terms document and determine whether public-repo redistribution is permitted or whether written permission from `trademarks@amazon.com` is required. If unresolved, AWS moves from `NEEDS_LEGAL_REVIEW` to **`DEFERRED`**.
3. **Exact Azure & AWS filenames and versions:** Pin exact ZIP filenames, SHA-256 checksums, and internal SVG paths only after legal clearance authorizes downloading the packages.
4. **Repository root `LICENSE` interaction:** `dev-atlas-lab/engineering-atlas` currently has no root `LICENSE` file. If an open-source license is added later, third-party vendor assets (especially any proprietary Microsoft/AWS icons if ever cleared) must be explicitly excluded from the repository-wide license grant.
5. **Kubernetes `control_plane_components/labeled/` legibility:** Confirm during Slice 2/pilot visual QA whether `labeled/` control-plane SVGs (`api.svg`, `sched.svg`, `kubelet.svg`, etc.) remain crisp at `20×20` px or if control-plane components should stay generic unless upstream adds `unlabeled/` variants.
6. **Technical rendering prerequisites still open in ADR-009:** Vite 8 `?url&no-inline` build verification, cross-browser `<image href>` crispness, provider-icon slot & `SvgSequenceScene` header geometry, uniform dark-mode icon container token, and `vercel.json` `/assets/*` rewrite review.

---

## 7. Independent Provider Adoption Decisions

Following [ADR-009 §7](../decisions/ADR-009-provider-specific-svg-visual-system.md#7-asset-governance-and-independent-provider-adoption-policy):

| Provider | Decision | Immediate Effect |
|---|---|---|
| **Kubernetes** | **`CLEARED`** (Apache-2.0 + LF Trademark Guidelines) | Approved to proceed as the first real-asset pilot after ADR-009 acceptance and Slices 1–2. |
| **Microsoft Azure / Entra** | **`NEEDS_LEGAL_REVIEW`** | Deferred; all Azure scenes (`rbacScopeScene`, `managedIdentityScene`) remain generic until cleared. Does not block Kubernetes. |
| **AWS** | **`NEEDS_LEGAL_REVIEW`** | Deferred; all AWS scenes (`instanceRoleScene`) remain generic until cleared. Does not block Kubernetes. Never hotlink AWS assets. |

---

## 8. Recommended Next Steps

1. **Human review of this audit & ADR-009:** Review whether you want to accept ADR-009 on a **Kubernetes-first pilot basis** (keeping Azure and AWS explicitly deferred pending legal review) once the technical prerequisites are confirmed, or hold ADR-009 `Proposed` until Slice 1–2 pilot validation proves `?url&no-inline` and `<image href>` rendering.
2. **Do not block engineering on AWS/Azure legal review:** Once ADR-009 is accepted (or authorized as a prototype spike), execute **Slice 1** (pure TypeScript discriminated `VisualContext`, empty typed `asset-registry.ts`, pure `resolveNodeVisual` + `validateSceneVisuals`, and closing the Kubernetes Slices 3A–3C validation gap) — zero vendor assets required.
3. **Run the first real-asset pilot with Kubernetes (`CLEARED`):** After Slice 2 (renderer integration, fallback wrappers, geometry, and Vite `?url&no-inline` build verification), pilot Slice 3–4 with curated `unlabeled/` Kubernetes resource SVGs (e.g., `pvPvcStorageClassScene`) under Apache-2.0.
4. **In parallel (optional, human-led):** Perform legal/policy review of the Microsoft Azure/Entra and AWS click-through icon packages (contacting `trademarks@microsoft.com` / `trademarks@amazon.com` if needed) before considering any Azure or AWS icon vendoring.

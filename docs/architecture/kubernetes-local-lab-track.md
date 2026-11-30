# Kubernetes Local Lab Track — Engineering Atlas

**Status:** Partially Implemented — Modules 1 & 2 (Labs 1–6) Implemented in Slice D; Module 3 (Labs 7–10) Implemented in Slice F1; Module 4 (Labs 11–12) Implemented in Slice F2; Module 5 (Labs 13–14) Planned for Slice F3
**Parent Architecture:** [Learning Experience Architecture](./learning-experience-architecture.md)
**Local Lab Contract:** [Local Hands-on Lab Engine Specification](./local-lab-spec.md)
**Practice Contract:** [Practice Engine & Validation Specification](./practice-and-validation-spec.md)
**Related ADRs:** [ADR-010](../decisions/ADR-010-practice-and-local-lab-architecture.md) (`Proposed`), [ADR-011](../decisions/ADR-011-learning-progress-and-path-model.md) (`Proposed`)

---

## 1. Track Organization Decision: `LearningPath` Overlay on Existing Concepts

### How Should the 14 Local Labs Be Organized?

`src/content/kubernetes-fundamentals/` contains **20 categories** covering architecture, workloads, networking, configuration, pod lifecycle, scheduling, resource management, scaling, deployment strategies, networking internals, ingress, security, storage, and reliability — originally with **19 browser-based simulation labs** and **0 local hands-on labs** prior to Slice D (which adds **6 local hands-on labs** across Modules 1 & 2), Slice F1 (which adds **4 local hands-on labs** across Module 3), and Slice F2 (which adds **2 local hands-on labs** across Module 4).

Three organizational options were evaluated:

1. **Create a separate `kubernetes-labs` domain:** Rejected — duplicates navigation, fragments lessons from their practical labs, and violates the concept-first model ([ADR-002](../decisions/ADR-002-concept-first-cloud-content.md)).
2. **Scatter labs across concepts with no track index:** Rejected — learners have no clear starting point (setup → `kubectl` → Pods → YAML → Deployments → Services → Storage → Security → Troubleshooting → Helm) and cannot track end-to-end hands-on mastery.
3. **Recommended — Register a `LearningPath` (`kubernetes-local-lab-track`) with 5 progressive Modules that reference 14 Local Labs owned by their matching existing concepts:**
   - **Zero route breakage:** Every lab lives under its natural concept URL (`/:domainId/:categoryId/:conceptId/labs/:labId`) and loads lazily inside that concept's chunk (ADR-007).
   - **Curated progression without sidebar bloat:** A dedicated track overview page (`/paths/kubernetes-local-lab-track`) presents the 5 ordered modules, prerequisite readiness, tool setup status, and completion progress while keeping the Level 1 sidebar strictly at Domain > Category.
   - **Paired learning loop:** Each lab links directly back to its conceptual lesson(s), SVG visualizations, browser simulations, and targeted browser Practice drills (YAML/CLI/debugging).

---

## 2. Standard Local Environment Strategy

To avoid environment fragmentation across macOS, Windows (WSL2 / PowerShell), and Linux:

- **Primary recommended cluster tool:** **`kind` (Kubernetes IN Docker)** — lightweight, fast multi-node cluster creation on top of Docker, supports multi-node scheduling/taints/topology labs (Lab 10), Ingress port mappings (`80`, `443`) and `NodePort` verification (`30080`) configured in Lab 1, and deterministic clean teardown (`kind delete cluster --name atlas-lab`).
- **Supported alternative:** **Minikube** — documented as an optional alternative in Lab 1 for learners who already have it installed, noting minor differences (e.g., `minikube addons enable ingress` and single-node defaults).
- **Namespace isolation discipline:** Labs 2–14 run inside dedicated namespaces (e.g., `atlas-lab-03`, `atlas-lab-05`, `atlas-lab-07` through `atlas-lab-12`) so learners can clean up each lab independently without recreating the entire `kind` cluster between labs.
- **Image hygiene:** All labs use small, standard, publicly available container images (e.g., `nginx:1.27-alpine`, `busybox:1.36.1`, `registry.k8s.io/e2e-test-images/agnhost`, `hashicorp/http-echo`, `curlimages/curl:8.6.0`) pinned to explicit tags (never `:latest` unless demonstrating `imagePullPolicy` behavior).

---

## 3. Track Overview: 5 Modules, 14 Progressive Local Labs

| Module | Labs | Delivery Slice | Core Focus |
|---|---|---|---|
| **Module 1: Environment & CLI Foundations** | Labs 1–2 | Implemented (Slice D) | Local cluster setup (`kind` / Minikube) and `kubectl` operational fluency |
| **Module 2: Core Workloads, YAML & Services** | Labs 3–6 | Implemented (Slice D) | Namespaces, Pods, declarative YAML, Deployments/ReplicaSets, Services & DNS |
| **Module 3: Configuration, Storage & Runtime Reliability** | Labs 7–10 | Implemented (Slice F1) | ConfigMaps/Secrets, PV/PVC/StorageClasses, Probes/Resources/QoS, Scheduling |
| **Module 4: Security & North-South Traffic** | Labs 11–12 | Implemented (Slice F2) | RBAC & ServiceAccounts, Ingress controller & path/host routing |
| **Module 5: Operations, Troubleshooting & Packaging** | Labs 13–14 | Planned (Slice F3) | Structured cluster/Pod debugging and Helm release workflows |

---

## 4. Detailed Specification of All 14 Local Labs

> **Implementation status note:** Modules 1 and 2 (Labs 1–6) are **Implemented (Slice D)**, Module 3 (Labs 7–10) is **Implemented (Slice F1)**, and Module 4 (Labs 11–12) is **Implemented (Slice F2)** with full step-by-step `HandsOnLab` manuals, starter YAML manifests, platform variants, verification commands, troubleshooting guides, and cleanup steps. Module 5 (Labs 13–14) remains planned for **Slice F3**. Additional **Paired Browser Practice** drills listed below beyond the existing 9 Slice B pilot practice exercises are deferred to a future practice expansion slice.

---

### Module 1 — Environment & CLI Foundations *(Implemented — Slice D)*

#### Lab 1: Local Kubernetes Environment Setup *(Implemented — Slice D)*
- **Attached Concept:** `kubernetes-fundamentals / foundations / what-is-kubernetes` (`labId: k8s-lab-01-local-env-setup`)
- **Learning Objectives:**
  - Verify a working container runtime (Docker Desktop or Docker Engine) and `kubectl` client following Kubernetes version skew rules.
  - Create and inspect a local multi-node `kind` cluster (or alternative Minikube cluster).
  - Understand `kubeconfig` contexts so commands never accidentally target a non-local cluster.
- **Prerequisites:** Basic terminal familiarity; container fundamentals (`cloud-fundamentals / compute / containers`).
- **Required Tools (S-5 alignment):** Docker (`24+`), `kubectl` (`1.29+`, observing the Kubernetes `±1` minor version skew policy relative to the cluster API server), `kind` (`0.24+`, primary) *or* Minikube (`1.32+`, optional alternative).
- **Main Practical Tasks:**
  1. Run tool verification checks (`docker version`, `kubectl version --client`, `kind version`) and confirm `kubectl` meets the Kubernetes `±1` minor version skew policy (**S-5**).
  2. Download a starter `kind-cluster.yaml` (1 control-plane + 2 worker nodes with `extraPortMappings` for container ports `80`, `443`, and `30080` to support both Lab 6 `NodePort` verification and Lab 12 Ingress routing — **S-3**) and create the `atlas-lab` cluster.
  3. Inspect `kubectl config current-context`, cluster nodes (`kubectl get nodes -o wide`), and system control-plane Pods in `kube-system`.
- **Paired Browser Practice (YAML / CLI) *(Deferred beyond existing 9 Slice B pilot exercises)*:** CLI command drill for inspecting contexts (`kubectl config get-contexts`, `use-context`) and YAML fill-in-the-blank for a `kind` `Cluster` config.
- **Expected Outcomes:** `kubectl get nodes` shows 1 `control-plane` and 2 `worker` nodes in `Ready` state; `kube-system` core Pods (`kube-apiserver`, `etcd`, `coredns`) are `Running`.
- **Verification Approach:** Run `kubectl cluster-info` and `kubectl get nodes`; confirm context equals `kind-atlas-lab` via self-check checklist.
- **Cleanup Requirements:** Keep the `atlas-lab` cluster running for Labs 2–14, with explicit teardown command (`kind delete cluster --name atlas-lab`) documented for learners finishing early.

#### Lab 2: `kubectl` Fundamentals *(Implemented — Slice D)*
- **Attached Concept:** `kubernetes-fundamentals / architecture / kubernetes-api-server` (`labId: k8s-lab-02-kubectl-fundamentals`)
- **Learning Objectives:**
  - Navigate Kubernetes API resources, shortnames, and schema docs using `kubectl api-resources` and `kubectl explain`.
  - Inspect cluster state across output formats (`-o wide`, `-o yaml`, `-o jsonpath`) and dry-run modes (`--dry-run=client`).
  - Distinguish client-side inspection commands from API mutations.
- **Prerequisites:** Lab 1 (`k8s-lab-01-local-env-setup`); lessons `kubernetes-cluster-architecture` & `kubernetes-api-server`.
- **Required Tools:** `kubectl`, running `atlas-lab` cluster.
- **Main Practical Tasks:**
  1. Explore API groups and resource schemas (`kubectl api-resources`, `kubectl explain pod.spec.containers`).
  2. Query cluster nodes and `kube-system` Pods using label selectors (`-l`), custom columns, and `jsonpath`.
  3. Generate starter YAML without mutating the cluster using `--dry-run=client -o yaml`.
  4. Watch live API server events with `kubectl get events -A --sort-by=.metadata.creationTimestamp`.
- **Paired Browser Practice (YAML / CLI) *(Covered in part by existing Slice B pilot exercises; additional drills deferred)*:** CLI command construction drills (`kubectl get`, `-o jsonpath`, `--dry-run=client -o yaml`, `kubectl explain`).
- **Expected Outcomes:** Learner retrieves targeted fields cleanly, generates valid manifest scaffolds via dry-run, and reads sorted cluster events.
- **Verification Approach:** Compare `kubectl explain` and `jsonpath` query outputs against expected snippets; self-verify no stray workloads were created in `default`.
- **Cleanup Requirements:** Remove any temporary generated `.yaml` files created in the local working directory.

---

### Module 2 — Core Workloads, YAML & Services *(Implemented — Slice D)*

#### Lab 3: Namespaces and Pods *(Implemented — Slice D)*
- **Attached Concept:** `kubernetes-fundamentals / workloads / pod` (`labId: k8s-lab-03-namespaces-and-pods`)
- **Learning Objectives:**
  - Isolate workloads inside a dedicated Namespace and observe cross-namespace visibility.
  - Create single-container and multi-container (sidecar) Pods and inspect shared network/localhost semantics.
  - Execute commands inside containers, stream logs, and forward ports locally.
- **Prerequisites:** Lab 2; lessons `namespaces`, `pod`, `multi-container-pods`.
- **Required Tools:** `kubectl`, `curl`, running `atlas-lab` cluster.
- **Main Practical Tasks:**
  1. Create namespace `atlas-lab-03` and launch a pinned `nginx` Pod with labels.
  2. Inspect lifecycle transitions with `kubectl describe pod`, stream logs (`kubectl logs`), and open an interactive check (`kubectl exec`).
  3. Run a 2-container Pod (web container + sidecar utility container) and verify both containers share `localhost` and a shared `emptyDir` volume.
  4. Use `kubectl port-forward` to verify HTTP reachability from the local machine.
- **Paired Browser Practice (YAML / CLI) *(Covered in part by existing Slice B pilot exercises; additional drills deferred)*:** CLI drills for `kubectl logs -c <container>` and `kubectl exec -n <ns> ... -- <cmd>`; debugging drill for targeting the wrong namespace or missing `-c` flag.
- **Expected Outcomes:** Both single-container and 2-container Pods reach `Running` (`1/1` and `2/2` Ready); `curl http://localhost:8080` returns the served page.
- **Verification Approach:** Verify `kubectl get pods -n atlas-lab-03` shows `2/2 Running`, sidecar sees shared volume file, and `curl` returns `200 OK`.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-03`.

#### Lab 4: YAML Manifests *(Implemented — Slice D)*
- **Attached Concept:** `kubernetes-fundamentals / configuration / yaml-manifests` (`labId: k8s-lab-04-yaml-manifests`)
- **Learning Objectives:**
  - Author, validate, diff, and apply declarative YAML manifests (`apiVersion`, `kind`, `metadata`, `spec`).
  - Understand `kubectl apply` vs. `kubectl create` and how `last-applied-configuration` tracks declarative drift.
  - Diagnose indentation, schema, and label-selector errors before and during apply, and understand why live container `env` updates target a `Deployment` template rather than an immutable bare `Pod`.
- **Prerequisites:** Lab 3; lessons `kubernetes-objects`, `yaml-manifests`, `declarative-vs-imperative-configuration`, `labels-and-selectors`.
- **Required Tools:** `kubectl`, running `atlas-lab` cluster.
- **Main Practical Tasks:**
  1. Inspect starter multi-document YAML containing an intentional schema error and catch it via `kubectl apply --dry-run=server`.
  2. Fix the manifest, apply it to `atlas-lab-04`, and inspect `kubectl diff -f` before declaratively updating labels and container `env` on a `Deployment` workload (**S-2 alignment:** bare `Pod` `spec.containers[*].env` fields are immutable after creation, so declarative `env` and label updates with `kubectl diff -f` target a `Deployment`).
  3. Query resources by equality and set-based label selectors (`-l 'app=web,tier in (frontend,edge)'`).
- **Paired Browser Practice (YAML / CLI) *(Covered in part by existing Slice B pilot exercises; additional drills deferred)*:** YAML missing-field and incorrect-value exercises (fixing `apiVersion`, `metadata.labels`, container `ports`), plus fill-in-the-blank on `metadata` vs. `spec`.
- **Expected Outcomes:** Server-side dry-run succeeds cleanly; `kubectl diff -f` previews exact `Deployment` template `env` and label changes; label queries return only matching workloads/Pods.
- **Verification Approach:** Confirm applied labels/annotations and updated container `env` on the `Deployment` Pods in `atlas-lab-04` without manual delete/recreate errors.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-04`.

#### Lab 5: Deployments and ReplicaSets *(Implemented — Slice D)*
- **Attached Concept:** `kubernetes-fundamentals / workloads / deployment` (`labId: k8s-lab-05-deployments-and-replicasets`)
- **Learning Objectives:**
  - Observe how a Deployment owns ReplicaSets and how ReplicaSets reconcile deleted Pods.
  - Perform a zero-downtime rolling update, record change causes via the `kubernetes.io/change-cause` annotation, inspect rollout history, and trigger a rollback after a faulty image update.
  - Scale replicas declaratively and observe `maxSurge` / `maxUnavailable` behavior.
- **Prerequisites:** Lab 4; lessons `replicaset`, `deployment`, `rolling-updates`, `rollback`.
- **Required Tools:** `kubectl`, running `atlas-lab` cluster.
- **Main Practical Tasks:**
  1. Apply a 3-replica Deployment in `atlas-lab-05` and delete one Pod to observe automatic self-healing by the ReplicaSet.
  2. Update the container image to a new version, annotate the Deployment with `kubernetes.io/change-cause` via `kubectl annotate` (**S-1 alignment:** replaces the deprecated `--record` flag), and monitor `kubectl rollout status`.
  3. Trigger an intentional bad rollout (non-existent image tag), observe stuck ReplicaSet with old Pods still serving, and roll back via `kubectl rollout undo`.
- **Paired Browser Practice (YAML / CLI) *(Covered in part by existing Slice B pilot exercises; additional drills deferred)*:** YAML debugging drill (fixing mismatched `spec.selector.matchLabels` vs. `spec.template.metadata.labels`) and CLI drills for `kubectl rollout status/history/undo`.
- **Expected Outcomes:** Deleted Pod is replaced immediately; bad update stalls without dropping healthy availability; `rollout undo` restores healthy `3/3` Ready Pods with clear `CHANGE-CAUSE` entries in `kubectl rollout history`.
- **Verification Approach:** Run `kubectl get deploy,rs,pods -n atlas-lab-05` and `kubectl rollout history deployment/<name> -n atlas-lab-05`; confirm active ReplicaSet matches rolled-back revision.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-05`.

#### Lab 6: Services and Cluster Networking *(Implemented — Slice D)*
- **Attached Concept:** `kubernetes-fundamentals / networking / service` (`labId: k8s-lab-06-services-and-networking`)
- **Learning Objectives:**
  - Expose Pods stably via `ClusterIP` and `NodePort` (`30080`) Services and inspect `Endpoints` / `EndpointSlices`.
  - Verify internal DNS resolution (`<service>.<namespace>.svc.cluster.local`) via CoreDNS from an in-cluster client Pod and understand probabilistic per-connection Service load distribution.
  - Diagnose a broken Service caused by a label-selector or `targetPort` mismatch.
- **Prerequisites:** Lab 5; lessons `pod-networking`, `service`, `clusterip`, `nodeport`, `coredns`.
- **Required Tools:** `kubectl`, `curl`, running `atlas-lab` cluster (with `30080` host port mapping from Lab 1).
- **Main Practical Tasks:**
  1. Deploy a 2-replica backend Deployment and expose it with a `ClusterIP` Service in `atlas-lab-06`.
  2. Inspect `kubectl get endpointslices -n atlas-lab-06` and verify traffic reaches backend Pod IPs from a temporary debug Pod using `nslookup` and repeated `wget`/`curl` requests (**S-4 alignment:** `kube-proxy` iptables/IPVS load distribution across `EndpointSlice` Pod IPs is probabilistic per new connection rather than a strict deterministic round-robin sequence).
  3. Expose or update the Service with an explicit `NodePort` (`nodePort: 30080`) verification step alongside `ClusterIP` (**S-3 alignment:** verified against the `30080` `extraPortMappings` configured in Lab 1's `kind-cluster.yaml`).
  4. Apply a starter broken Service (mismatched selector + wrong `targetPort`), verify empty `Endpoints`, fix the YAML, and re-verify traffic.
- **Paired Browser Practice (YAML / CLI) *(Covered in part by existing Slice B pilot exercises; additional drills deferred)*:** YAML incorrect-value drill fixing `port` vs. `targetPort` vs. `containerPort` and selector mismatch; CLI drill inspecting `endpointslices`.
- **Expected Outcomes:** CoreDNS resolves the Service FQDN to the `ClusterIP`; `EndpointSlice` lists both healthy Pod IPs; `NodePort` `30080` responds cleanly; broken Service transitions from 0 endpoints to 2 endpoints after fix.
- **Verification Approach:** Run `kubectl get svc,endpointslices -n atlas-lab-06`, verify in-cluster DNS/HTTP responses across repeated requests, and verify `NodePort` `30080` reachability.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-06`.

---

### Module 3 — Configuration, Storage & Runtime Reliability *(Implemented — Slice F1)*

#### Lab 7: ConfigMaps and Secrets *(Implemented — Slice F1)*
- **Attached Concept:** `kubernetes-fundamentals / configuration / configmaps` (`labId: k8s-lab-07-configmaps-and-secrets`)
- **Learning Objectives:**
  - Externalize application configuration via ConfigMaps and sensitive values via Secrets.
  - Compare environment-variable injection (`envFrom`) vs. mounted volume files (including live file projection behavior vs. static env vars).
  - Understand base64 encoding in Secrets vs. real encryption at rest.
- **Prerequisites:** Lab 5; lessons `configmaps`, `secrets`, `secrets-security`.
- **Required Tools:** `kubectl`, running `atlas-lab` cluster.
- **Main Practical Tasks:**
  1. Create a ConfigMap (declarative YAML) and a Secret in `atlas-lab-07`.
  2. Mount the ConfigMap as a volume file and inject Secret keys as environment variables in a Deployment.
  3. Update the ConfigMap, observe that mounted files refresh (eventually) while existing env vars remain unchanged until Pod restart.
- **Paired Browser Practice (YAML / CLI):** YAML authoring drill adding `envFrom` and `volumes`/`volumeMounts` with `readOnly: true`; choice/debugging drill on base64 misconceptions and why env vars do not hot-reload.
- **Expected Outcomes:** Container reads both env vars and mounted config files; ConfigMap edit appears in the mounted file after kubelet sync without Pod recreation.
- **Verification Approach:** Run `kubectl exec` to inspect mounted file content and environment variables before and after updating the ConfigMap.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-07`.

#### Lab 8: PersistentVolumes, PersistentVolumeClaims, and StorageClasses *(Implemented — Slice F1)*
- **Attached Concept:** `kubernetes-fundamentals / storage-fundamentals / persistent-volume-claims` (`labId: k8s-lab-08-storage-pv-pvc-sc`)
- **Learning Objectives:**
  - Inspect the cluster's default `StorageClass` and `WaitForFirstConsumer` binding behavior.
  - Dynamically provision a `PersistentVolumeClaim`, write data from a Pod, delete the Pod, and verify data survives on a replacement Pod.
  - Diagnose a `Pending` PVC caused by an invalid `StorageClass` or incompatible access mode.
- **Prerequisites:** Lab 5; lessons `persistent-volumes`, `persistent-volume-claims`, `storageclass`, `waitforfirstconsumer`, `pvc-pending-troubleshooting`.
- **Required Tools:** `kubectl`, running `atlas-lab` cluster (`kind` ships with `local-path-provisioner` / `standard` StorageClass).
- **Main Practical Tasks:**
  1. Inspect `kubectl get storageclass -o yaml` to observe provisioner, reclaim policy, and `volumeBindingMode`.
  2. Apply a PVC in `atlas-lab-08` (observe `Pending` while waiting for first consumer), attach a Pod writing a timestamped file to the mounted path, and verify `Bound` state.
  3. Delete and recreate the Pod; confirm persisted data remains intact.
  4. Apply a misconfigured PVC (`storageClassName: non-existent`) and inspect events explaining why it remains `Pending`.
- **Paired Browser Practice (YAML / CLI):** YAML missing-field drill for PVC (`accessModes`, `resources.requests.storage`, `storageClassName`) and debugging exercise matching `WaitForFirstConsumer` vs. invalid StorageClass events.
- **Expected Outcomes:** Valid PVC binds to a dynamically provisioned PV; data written by Pod 1 is readable by Pod 2; invalid PVC clearly reports provisioning failure in `kubectl describe pvc`.
- **Verification Approach:** Confirm file contents inside Pod 2 via `kubectl exec` and check `kubectl get pv,pvc -n atlas-lab-08`.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-08` and verify dynamically provisioned PV is reclaimed (`kubectl get pv`).

#### Lab 9: Probes and Resource Management *(Implemented — Slice F1)*
- **Attached Concept:** `kubernetes-fundamentals / pod-lifecycle / readiness-probes` (`labId: k8s-lab-09-probes-and-resources`)
- **Learning Objectives:**
  - Configure `readinessProbe`, `livenessProbe`, and `startupProbe` and observe their distinct effects on Service endpoints vs. container restarts.
  - Set CPU/memory `requests` and `limits`, observe QoS class assignment (`Guaranteed`, `Burstable`, `BestEffort`), and trigger an intentional `OOMKilled` (`Exit Code 137`) event.
- **Prerequisites:** Lab 6; lessons `liveness-probes`, `readiness-probes`, `cpu-requests-and-limits`, `memory-requests-and-limits`, `resource-qos-classes`, `oomkilled`.
- **Required Tools:** `kubectl`, running `atlas-lab` cluster.
- **Main Practical Tasks:**
  1. Deploy a web workload with both a `readinessProbe` and `livenessProbe`, then toggle readiness failure and observe the Pod removed from `EndpointSlice` without restarting.
  2. Trigger a failing `livenessProbe` and observe kubelet restarting the container (`RESTARTS` increments).
  3. Deploy a memory-allocating test container with a low memory limit (`32Mi`), observe `OOMKilled` (`exitCode: 137`) in `kubectl describe pod`, and verify QoS classes across three sample Pods.
- **Paired Browser Practice (YAML / CLI):** YAML authoring drill configuring `httpGet` readiness/liveness probes and `resources.requests/limits`; debugging drill distinguishing readiness vs. liveness failures and diagnosing exit code `137`.
- **Expected Outcomes:** Unready Pod disappears from Service endpoints while staying `Running`; failed liveness triggers restart; memory-capped container terminates with `Reason: OOMKilled`.
- **Verification Approach:** Inspect `kubectl get endpointslices`, `kubectl describe pod`, and `status.qosClass` via `jsonpath`.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-09`.

#### Lab 10: Scheduling and Node Behavior *(Implemented — Slice F1)*
- **Attached Concept:** `kubernetes-fundamentals / scheduling / taints-and-tolerations` (`labId: k8s-lab-10-scheduling-and-nodes`)
- **Learning Objectives:**
  - Control Pod placement across worker nodes using node labels, `nodeSelector`, and `nodeAffinity`.
  - Apply node taints and Pod tolerations (`NoSchedule` vs. `NoExecute`) and observe `Pending` scheduler events when constraints cannot be satisfied.
  - Observe how `cordon` and `drain` safely prepare a node for maintenance.
- **Prerequisites:** Lab 1 (multi-node `kind` cluster), Lab 5; lessons `scheduling-deep-dive`, `node-selectors`, `node-affinity-and-anti-affinity`, `taints-and-tolerations`.
- **Required Tools:** `kubectl`, multi-node `atlas-lab` `kind` cluster.
- **Main Practical Tasks:**
  1. Label worker node 1 (`workload=dedicated`) and schedule a Pod targeting it via `nodeSelector` and `requiredDuringSchedulingIgnoredDuringExecution`.
  2. Taint worker node 2 (`maintenance=true:NoSchedule`), deploy an untolerated Pod (verify it avoids node 2 or stays `Pending` if pinned), then add a matching toleration and verify scheduling succeeds.
  3. Cordon a worker node, observe new Pods avoid it, then uncordon cleanly.
- **Paired Browser Practice (YAML / CLI):** YAML drill adding `tolerations` and `affinity.nodeAffinity`; CLI drill for `kubectl label node`, `kubectl taint node`, and removing a taint (`key-`).
- **Expected Outcomes:** Pods land strictly on matching nodes; untolerated Pods fail scheduling with explicit `FailedScheduling` taint events; tolerated Pods schedule onto the tainted node.
- **Verification Approach:** Verify `NODE` column via `kubectl get pods -n atlas-lab-10 -o wide` and check `kubectl describe pod` scheduler events.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-10`, remove test node taint (`kubectl taint nodes <node> maintenance-`), remove test node label (`kubectl label nodes <node> workload-`), and ensure all nodes are uncordoned (`kubectl uncordon <node>`).

---

### Module 4 — Security & North-South Traffic *(Implemented — Slice F2)*

#### Lab 11: RBAC and ServiceAccounts
- **Attached Concept:** `kubernetes-fundamentals / identity-and-access / rbac-architecture` (`labId: k8s-lab-11-rbac-and-serviceaccounts`)
- **Learning Objectives:**
  - Create a dedicated `ServiceAccount`, least-privilege `Role`, and `RoleBinding` scoped to a single namespace.
  - Test effective permissions without guessing using `kubectl auth can-i --as=system:serviceaccount:...`.
  - Verify API authorization denials (`403 Forbidden`) when a Pod attempts out-of-scope operations.
- **Prerequisites:** Lab 4; lessons `kubernetes-authorization`, `rbac-architecture`, `role-and-clusterrole`, `rolebinding-and-clusterrolebinding`, `serviceaccounts`.
- **Required Tools:** `kubectl`, running `atlas-lab` cluster.
- **Main Practical Tasks:**
  1. Create namespace `atlas-lab-11` and a `pod-reader` ServiceAccount.
  2. Verify `kubectl auth can-i get pods` returns `no` for that ServiceAccount before binding any Role.
  3. Apply a `Role` granting only `get`, `list`, `watch` on `pods` (not `secrets` or `delete`) and bind it via `RoleBinding`.
  4. Verify `get pods` returns `yes`, `delete pods` and `get secrets` return `no`, and run an in-cluster check confirming least-privilege enforcement.
- **Paired Browser Practice (YAML / CLI):** YAML drill authoring a minimal `Role` + `RoleBinding` (avoiding `verbs: ["*"]` / `resources: ["*"]`); CLI drill constructing `kubectl auth can-i --as=... -n ...`.
- **Expected Outcomes:** Impersonation checks accurately reflect granted verbs/resources; disallowed actions return `no` / `403 Forbidden`.
- **Verification Approach:** Run the 4 `kubectl auth can-i` assertions and confirm exact `yes`/`no` table matches expected outcomes.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-11`.

#### Lab 12: Ingress and Traffic Routing
- **Attached Concept:** `kubernetes-fundamentals / ingress-and-traffic / ingress-rules-and-path-routing` (`labId: k8s-lab-12-ingress-and-routing`)
- **Learning Objectives:**
  - Deploy an Ingress Controller (e.g., NGINX Ingress Controller configured for `kind`) and understand why an `Ingress` resource alone does nothing without a controller.
  - Route HTTP requests to two distinct backend Services based on host and URL path (`/api` vs. `/web`).
  - Inspect controller logs and Ingress events to troubleshoot `404` and `503` responses.
- **Prerequisites:** Lab 6; lessons `ingress-architecture`, `ingress-controller`, `ingress-rules-and-path-routing`.
- **Required Tools:** `kubectl`, `curl`, `atlas-lab` `kind` cluster (with host ports `80`/`443` mapped in Lab 1).
- **Main Practical Tasks:**
  1. Install the `kind`-compatible NGINX Ingress Controller and wait until its controller Pod is `Ready`.
  2. Deploy two distinct backend Services (`web-svc` and `api-svc`) in `atlas-lab-12`.
  3. Apply an `Ingress` with `ingressClassName: nginx` routing `/web` and `/api` (and optional `Host: atlas.local`) to the two Services.
  4. Test routing with `curl -H "Host: atlas.local" http://localhost/web` and `/api`, then simulate a missing backend Service to observe `503 Service Temporarily Unavailable`.
- **Paired Browser Practice (YAML / CLI):** YAML drill completing `spec.ingressClassName`, `rules[].http.paths[]`, `pathType: Prefix`, and `backend.service`; debugging drill distinguishing `404` (unmatched host/path) vs. `503` (missing endpoints).
- **Expected Outcomes:** Requests to `/web` and `/api` return distinct backend responses via `localhost`; misconfigured backend returns `503` and logs clearly in the Ingress controller.
- **Verification Approach:** Run both `curl` verification commands and inspect `kubectl describe ingress -n atlas-lab-12`.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-12` (with optional command to remove `ingress-nginx` namespace if no longer needed).

---

### Module 5 — Operations, Troubleshooting & Packaging *(Planned — Slice F3)*

#### Lab 13: Troubleshooting and Observability
- **Attached Concept:** `kubernetes-fundamentals / storage-operations / storage-observability-and-diagnostics` *(or a dedicated cross-cutting troubleshooting concept if added; attaches cleanly to existing `pod-lifecycle-phases` or `network-troubleshooting-fundamentals` without adding new concepts)* (`labId: k8s-lab-13-troubleshooting-observability`)
- **Learning Objectives:**
  - Apply a repeatable top-down diagnostic workflow (`get` → `describe` → `events` → `logs --previous` → `exec` / ephemeral `kubectl debug`).
  - Diagnose and repair 4 classic Kubernetes failure modes injected by a single broken starter bundle: `ImagePullBackOff`, `CrashLoopBackOff`, `CreateContainerConfigError`, and a broken Service/DNS path.
- **Prerequisites:** Labs 3–9; lessons `pod-lifecycle-phases`, `network-troubleshooting-fundamentals`, `pvc-pending-troubleshooting`.
- **Required Tools:** `kubectl`, running `atlas-lab` cluster.
- **Main Practical Tasks:**
  1. Apply a starter "broken application stack" manifest into `atlas-lab-13` containing 4 independent faults.
  2. Systematically collect evidence using `kubectl get events`, `kubectl describe pod`, and `kubectl logs --previous` before changing any YAML.
  3. Patch each fault one by one (typo in image name, invalid startup command, missing ConfigMap key, mismatched Service selector) and verify recovery.
- **Paired Browser Practice (YAML / CLI):** Multi-fault debugging exercises (`debugging` type) matching realistic `describe`/`logs` snippets to root causes + corrective YAML edits.
- **Expected Outcomes:** All 4 broken workloads transition to `Running` / `Ready`, and end-to-end HTTP checks through the Service succeed.
- **Verification Approach:** Confirm `kubectl get pods -n atlas-lab-13` shows zero failing Pods and `curl` from a temporary test Pod returns `200 OK`.
- **Cleanup Requirements:** `kubectl delete namespace atlas-lab-13`.

#### Lab 14: Helm and Practical Deployment Workflows
- **Attached Concept:** `kubernetes-fundamentals / deployment-strategies / rolling-updates` (`labId: k8s-lab-14-helm-workflows`)
- **Learning Objectives:**
  - Inspect, template, install, upgrade, and roll back a Helm chart against a local cluster.
  - Separate environment-specific configuration into `values-dev.yaml` vs. `values-prod.yaml` overrides and inspect rendered manifests via `helm template` before touching the cluster.
  - Understand how Helm stores release history and differs from raw `kubectl apply`.
- **Prerequisites:** Labs 4, 5, 7; lessons `yaml-manifests`, `deployment-revision-history`, `rolling-updates`, `rollback`.
- **Required Tools:** `kubectl`, `helm` (`3.14+`), running `atlas-lab` cluster.
- **Main Practical Tasks:**
  1. Download a small local starter chart (`atlas-demo-chart/`) with `Chart.yaml`, `values.yaml`, and Deployment/Service/ConfigMap templates (avoids fragile third-party registry dependencies).
  2. Render manifests locally with `helm template` and install release `atlas-demo` into `atlas-lab-14` using `helm upgrade --install`.
  3. Override replica count and config values via a second values file (`-f values-override.yaml`), inspect `helm history`, and perform `helm rollback atlas-demo 1`.
- **Paired Browser Practice (YAML / CLI):** CLI drills for `helm template`, `helm upgrade --install -f ... -n ...`, and `helm rollback`; YAML override precedence exercise.
- **Expected Outcomes:** `helm template` renders valid Kubernetes YAML; `helm upgrade` updates live Deployment replicas/config; `helm rollback` restores Revision 1 cleanly.
- **Verification Approach:** Run `helm list -n atlas-lab-14`, `helm history atlas-demo -n atlas-lab-14`, and verify live Deployment replica count matches rolled-back values.
- **Cleanup Requirements:** `helm uninstall atlas-demo -n atlas-lab-14` followed by `kubectl delete namespace atlas-lab-14` (and optional full cluster cleanup `kind delete cluster --name atlas-lab`).

---

## 5. Multi-Domain Reusability Proof

This same `LearningPath` + `HandsOnLab` + `PracticeSet` structure scales without engine changes to future tracks:

- **Docker Local Lab Track:** Images & Layers → Multi-Stage Dockerfiles → Networks & DNS → Volumes & Persistence → Docker Compose → Container Debugging.
- **Cloud CLI Tracks (Azure / AWS / GCP):** Auth & Context Safety → Networking/VNet/VPC Inspection → IAM Policy Simulation → Compute & Managed Identity → Storage & Lifecycle Rules (with mandatory cost/teardown warnings).
- **Networking & Database Tracks:** DNS & TLS Handshake Inspection, Reverse Proxy/Load Balancing, PostgreSQL Indexing & `EXPLAIN ANALYZE`, Connection Pooling & Lock Contention.

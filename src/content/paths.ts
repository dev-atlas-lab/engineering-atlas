// Curated LearningPath definitions and lookup/validation helpers (ADR-011).
// Metadata-only — never imports concept bodies or simulations (ADR-007).

import type {
  ConceptMeta,
  LabMeta,
  LearningPath,
  LearningPathStep,
  LessonMeta,
  PathPlannedActivity,
} from './types';
import { defaultRegistry, type ConceptLocation, type ContentRegistry } from './registry';

export interface PathValidationIssue {
  readonly code:
    | 'duplicate-path-id'
    | 'unknown-domain-id'
    | 'duplicate-module-id'
    | 'duplicate-step-id'
    | 'unknown-concept-id'
    | 'unknown-lesson-id'
    | 'unknown-lab-id'
    | 'duplicate-planned-activity-id';
  readonly pathId: string;
  readonly id: string;
  readonly message: string;
}

export interface ResolvedPathStep {
  readonly step: LearningPathStep;
  readonly conceptLocation?: ConceptLocation;
  readonly lesson?: LessonMeta;
  readonly lessonPath?: string;
  readonly lab?: LabMeta;
  readonly labPath?: string;
  readonly available: boolean;
  readonly plannedActivities: readonly PathPlannedActivity[];
}

export interface LearningPathRegistry {
  readonly paths: readonly LearningPath[];
  findLearningPath(pathId: string): LearningPath | undefined;
  findLearningPathsForDomain(domainId: string): readonly LearningPath[];
}

export function createLearningPathRegistry(pathList: readonly LearningPath[]): LearningPathRegistry {
  const byId = new Map<string, LearningPath>();
  for (const path of pathList) {
    if (!byId.has(path.id)) {
      byId.set(path.id, path);
    }
  }

  return {
    paths: pathList,
    findLearningPath(pathId: string) {
      return byId.get(pathId);
    },
    findLearningPathsForDomain(domainId: string) {
      return pathList.filter((p) => p.domainId === domainId);
    },
  };
}

/** Resolves a path step safely against the content registry so invalid
 *  concept, lesson, or lab references never produce broken URLs. */
export function resolvePathStep(
  step: LearningPathStep,
  registry: ContentRegistry = defaultRegistry,
): ResolvedPathStep {
  const conceptLocation = registry.findConceptLocation(step.conceptId);
  if (!conceptLocation) {
    return {
      step,
      available: false,
      plannedActivities: step.plannedActivities ?? [],
    };
  }

  const concept: ConceptMeta = conceptLocation.concept;
  const lesson = step.lessonId ? registry.findLessonMeta(concept, step.lessonId) : undefined;
  const lab = step.labId ? registry.findLabMeta(concept, step.labId) : undefined;

  return {
    step,
    conceptLocation,
    lesson,
    lessonPath: lesson ? `${conceptLocation.path}/${lesson.id}` : undefined,
    lab,
    labPath: lab ? `${conceptLocation.path}/labs/${lab.id}` : undefined,
    available: concept.status === 'available' && (concept.lessons?.length ?? 0) > 0,
    plannedActivities: step.plannedActivities ?? [],
  };
}

export function validateLearningPaths(
  pathList: readonly LearningPath[],
  registry: ContentRegistry = defaultRegistry,
): PathValidationIssue[] {
  const issues: PathValidationIssue[] = [];
  const pathIds = new Set<string>();

  for (const path of pathList) {
    if (pathIds.has(path.id)) {
      issues.push({
        code: 'duplicate-path-id',
        pathId: path.id,
        id: path.id,
        message: `Duplicate learning path id "${path.id}".`,
      });
    }
    pathIds.add(path.id);

    if (!registry.findDomain(path.domainId)) {
      issues.push({
        code: 'unknown-domain-id',
        pathId: path.id,
        id: path.domainId,
        message: `Learning path "${path.id}" references unknown domain "${path.domainId}".`,
      });
    }

    const moduleIds = new Set<string>();
    const stepIds = new Set<string>();
    const plannedIds = new Set<string>();

    for (const mod of path.modules) {
      if (moduleIds.has(mod.id)) {
        issues.push({
          code: 'duplicate-module-id',
          pathId: path.id,
          id: mod.id,
          message: `Duplicate module id "${mod.id}" in learning path "${path.id}".`,
        });
      }
      moduleIds.add(mod.id);

      for (const step of mod.steps) {
        if (stepIds.has(step.id)) {
          issues.push({
            code: 'duplicate-step-id',
            pathId: path.id,
            id: step.id,
            message: `Duplicate step id "${step.id}" in learning path "${path.id}".`,
          });
        }
        stepIds.add(step.id);

        const conceptLocation = registry.findConceptLocation(step.conceptId);
        if (!conceptLocation) {
          issues.push({
            code: 'unknown-concept-id',
            pathId: path.id,
            id: step.conceptId,
            message: `Step "${step.id}" in path "${path.id}" references unknown concept "${step.conceptId}".`,
          });
        } else {
          if (step.lessonId && !registry.findLessonMeta(conceptLocation.concept, step.lessonId)) {
            issues.push({
              code: 'unknown-lesson-id',
              pathId: path.id,
              id: step.lessonId,
              message: `Step "${step.id}" in path "${path.id}" references unknown lesson "${step.lessonId}" on concept "${step.conceptId}".`,
            });
          }
          if (step.labId && !registry.findLabMeta(conceptLocation.concept, step.labId)) {
            issues.push({
              code: 'unknown-lab-id',
              pathId: path.id,
              id: step.labId,
              message: `Step "${step.id}" in path "${path.id}" references unknown lab "${step.labId}" on concept "${step.conceptId}".`,
            });
          }
        }

        for (const planned of step.plannedActivities ?? []) {
          if (plannedIds.has(planned.id)) {
            issues.push({
              code: 'duplicate-planned-activity-id',
              pathId: path.id,
              id: planned.id,
              message: `Duplicate planned activity id "${planned.id}" in learning path "${path.id}".`,
            });
          }
          plannedIds.add(planned.id);
        }
      }
    }
  }

  return issues;
}

// --- Pilot LearningPath: Kubernetes Local Lab Track ---------------------
// Maps the 5-module, 14-step progression from docs/architecture/kubernetes-local-lab-track.md
// onto existing kubernetes-fundamentals concepts. Only already-implemented concepts
// and simulation labs are linked as executable; the 14 local hands-on labs are
// marked honestly as `planned` until authored in Slices D and F.

export const kubernetesLocalLabTrack: LearningPath = {
  id: 'kubernetes-local-lab-track',
  title: 'Kubernetes Local Lab Track',
  description:
    'A progressive 5-module hands-on journey across Kubernetes fundamentals — linking existing conceptual lessons and simulations today while staging the 14 planned local cluster labs (kind / Minikube, kubectl, YAML, workloads, networking, storage, security, troubleshooting, and Helm).',
  domainId: 'kubernetes-fundamentals',
  difficulty: 'beginner',
  estimatedDuration: '10–14 hours',
  prerequisites: ['containers', 'Basic terminal and Linux CLI familiarity'],
  learningObjectives: [
    'Provision and safely inspect a local multi-node Kubernetes cluster with kind or Minikube',
    'Author, diff, apply, and debug declarative YAML manifests across workloads, networking, configuration, and storage',
    'Diagnose real Pod, Service, Probe, Scheduling, RBAC, and Ingress failure modes systematically',
    'Package and roll back application releases using Helm workflows',
  ],
  modules: [
    {
      id: 'module-1-environment-and-cli',
      title: 'Module 1: Environment & CLI Foundations',
      description: 'Establish a safe local Kubernetes cluster and core kubectl inspection habits.',
      steps: [
        {
          id: 'step-01-local-env-setup',
          title: 'Local Kubernetes Environment Setup',
          conceptId: 'what-is-kubernetes',
          summary: 'Understand the Kubernetes control loop and prepare a local kind (or Minikube) cluster.',
          plannedActivities: [
            {
              id: 'k8s-lab-01-local-env-setup',
              kind: 'local-lab',
              title: 'Lab 1: Local Kubernetes Environment Setup (kind / Minikube)',
              summary: 'Verify Docker, kubectl, and kind; create a local multi-node cluster and inspect kubeconfig context.',
              status: 'planned',
            },
          ],
        },
        {
          id: 'step-02-kubectl-fundamentals',
          title: 'kubectl Fundamentals',
          conceptId: 'kubernetes-api-server',
          summary: 'Explore the Kubernetes API surface, resource schemas, dry-run output, and event inspection.',
          plannedActivities: [
            {
              id: 'k8s-lab-02-kubectl-fundamentals',
              kind: 'local-lab',
              title: 'Lab 2: kubectl Fundamentals',
              summary: 'Navigate api-resources, explain schemas, jsonpath queries, and client-side dry-run manifests.',
              status: 'planned',
            },
          ],
        },
      ],
    },
    {
      id: 'module-2-core-workloads-yaml-services',
      title: 'Module 2: Core Workloads, YAML & Services',
      description: 'Run isolated Pods, author declarative manifests, manage Deployments, and route Service traffic.',
      steps: [
        {
          id: 'step-03-namespaces-and-pods',
          title: 'Namespaces and Pods',
          conceptId: 'pod',
          summary: 'Isolate workloads in Namespaces, inspect single and multi-container Pods, and forward ports.',
          plannedActivities: [
            {
              id: 'k8s-lab-03-namespaces-and-pods',
              kind: 'local-lab',
              title: 'Lab 3: Namespaces and Pods',
              summary: 'Create isolated namespaces, run single and sidecar Pods, stream logs, exec, and port-forward.',
              status: 'planned',
            },
          ],
        },
        {
          id: 'step-04-yaml-manifests',
          title: 'YAML Manifests',
          conceptId: 'yaml-manifests',
          summary: 'Write declarative Kubernetes YAML, validate with dry-run, diff updates, and query label selectors.',
          plannedActivities: [
            {
              id: 'k8s-lab-04-yaml-manifests',
              kind: 'local-lab',
              title: 'Lab 4: YAML Manifests',
              summary: 'Fix broken manifests, inspect kubectl diff output, and query workloads by label selectors.',
              status: 'planned',
            },
          ],
        },
        {
          id: 'step-05-deployments-and-replicasets',
          title: 'Deployments and ReplicaSets',
          conceptId: 'deployment',
          labId: 'deployment-scaling-simulator',
          summary: 'Observe self-healing ReplicaSets, rolling updates, faulty rollout recovery, and rollbacks.',
          plannedActivities: [
            {
              id: 'k8s-lab-05-deployments-and-replicasets',
              kind: 'local-lab',
              title: 'Lab 5: Deployments and ReplicaSets',
              summary: 'Scale replicas, watch self-healing, trigger an intentional bad rollout, and execute rollout undo.',
              status: 'planned',
            },
          ],
        },
        {
          id: 'step-06-services-and-networking',
          title: 'Services and Cluster Networking',
          conceptId: 'service',
          summary: 'Expose Pods via ClusterIP/NodePort Services, verify CoreDNS resolution, and debug EndpointSlices.',
          plannedActivities: [
            {
              id: 'k8s-lab-06-services-and-networking',
              kind: 'local-lab',
              title: 'Lab 6: Services and Cluster Networking',
              summary: 'Verify internal DNS and load balancing across Pods, then repair a selector/targetPort mismatch.',
              status: 'planned',
            },
          ],
        },
      ],
    },
    {
      id: 'module-3-config-storage-reliability',
      title: 'Module 3: Configuration, Storage & Runtime Reliability',
      description: 'Externalize configuration, persist state across Pod restarts, and control health and placement.',
      steps: [
        {
          id: 'step-07-configmaps-and-secrets',
          title: 'ConfigMaps and Secrets',
          conceptId: 'configmaps',
          summary: 'Compare env var injection vs. mounted ConfigMap volumes and understand Secret handling.',
          plannedActivities: [
            {
              id: 'k8s-lab-07-configmaps-and-secrets',
              kind: 'local-lab',
              title: 'Lab 7: ConfigMaps and Secrets',
              summary: 'Inject ConfigMaps and Secrets into Pods and observe live volume projection vs. static env vars.',
              status: 'planned',
            },
          ],
        },
        {
          id: 'step-08-storage-pv-pvc-sc',
          title: 'PersistentVolumes, PVCs, and StorageClasses',
          conceptId: 'persistent-volume-claims',
          summary: 'Provision dynamic persistent storage, observe WaitForFirstConsumer binding, and debug Pending PVCs.',
          plannedActivities: [
            {
              id: 'k8s-lab-08-storage-pv-pvc-sc',
              kind: 'local-lab',
              title: 'Lab 8: PersistentVolumes, PVCs, and StorageClasses',
              summary: 'Bind a PVC, verify data survives Pod recreation, and diagnose a broken StorageClass claim.',
              status: 'planned',
            },
          ],
        },
        {
          id: 'step-09-probes-and-resources',
          title: 'Probes and Resource Management',
          conceptId: 'readiness-probes',
          summary: 'Distinguish readiness from liveness probes, inspect QoS classes, and observe OOMKilled exits.',
          plannedActivities: [
            {
              id: 'k8s-lab-09-probes-and-resources',
              kind: 'local-lab',
              title: 'Lab 9: Probes and Resource Management',
              summary: 'Toggle readiness vs. liveness failures and trigger a controlled OOMKilled (Exit Code 137) event.',
              status: 'planned',
            },
          ],
        },
        {
          id: 'step-10-scheduling-and-nodes',
          title: 'Scheduling and Node Behavior',
          conceptId: 'taints-and-tolerations',
          summary: 'Steer Pod placement across worker nodes with selectors, affinity, taints, tolerations, and cordon.',
          plannedActivities: [
            {
              id: 'k8s-lab-10-scheduling-and-nodes',
              kind: 'local-lab',
              title: 'Lab 10: Scheduling and Node Behavior',
              summary: 'Label and taint worker nodes, inspect FailedScheduling events, and schedule tolerated Pods.',
              status: 'planned',
            },
          ],
        },
      ],
    },
    {
      id: 'module-4-security-and-traffic',
      title: 'Module 4: Security & North-South Traffic',
      description: 'Enforce least-privilege API authorization and route external HTTP traffic cleanly.',
      steps: [
        {
          id: 'step-11-rbac-and-serviceaccounts',
          title: 'RBAC and ServiceAccounts',
          conceptId: 'rbac-architecture',
          summary: 'Scope workload permissions with ServiceAccounts, Roles, and RoleBindings.',
          plannedActivities: [
            {
              id: 'k8s-lab-11-rbac-and-serviceaccounts',
              kind: 'local-lab',
              title: 'Lab 11: RBAC and ServiceAccounts',
              summary: 'Bind a least-privilege Role and verify allowed/denied verbs with kubectl auth can-i.',
              status: 'planned',
            },
          ],
        },
        {
          id: 'step-12-ingress-and-routing',
          title: 'Ingress and Traffic Routing',
          conceptId: 'ingress-rules-and-path-routing',
          summary: 'Route external HTTP traffic by host and path through an Ingress controller.',
          plannedActivities: [
            {
              id: 'k8s-lab-12-ingress-and-routing',
              kind: 'local-lab',
              title: 'Lab 12: Ingress and Traffic Routing',
              summary: 'Deploy an Ingress controller, route /web and /api backends, and diagnose 404 vs. 503 errors.',
              status: 'planned',
            },
          ],
        },
      ],
    },
    {
      id: 'module-5-operations-and-packaging',
      title: 'Module 5: Operations, Troubleshooting & Packaging',
      description: 'Apply systematic multi-fault debugging and manage releases cleanly with Helm.',
      steps: [
        {
          id: 'step-13-troubleshooting-observability',
          title: 'Troubleshooting and Observability',
          conceptId: 'network-troubleshooting-fundamentals',
          summary: 'Follow an evidence-first debugging loop across events, describe output, logs, and networking.',
          plannedActivities: [
            {
              id: 'k8s-lab-13-troubleshooting-observability',
              kind: 'local-lab',
              title: 'Lab 13: Troubleshooting and Observability',
              summary: 'Diagnose and repair a 4-fault stack (ImagePullBackOff, CrashLoopBackOff, config, and DNS).',
              status: 'planned',
            },
          ],
        },
        {
          id: 'step-14-helm-workflows',
          title: 'Helm and Practical Deployment Workflows',
          conceptId: 'rolling-updates',
          labId: 'deployment-rollout-simulator',
          summary: 'Template, install, upgrade with environment overrides, and roll back application releases.',
          plannedActivities: [
            {
              id: 'k8s-lab-14-helm-workflows',
              kind: 'local-lab',
              title: 'Lab 14: Helm and Practical Deployment Workflows',
              summary: 'Render manifests via helm template, upgrade with override values, and roll back a release.',
              status: 'planned',
            },
          ],
        },
      ],
    },
  ],
};

export const learningPaths: readonly LearningPath[] = [kubernetesLocalLabTrack];

export const defaultLearningPathRegistry = createLearningPathRegistry(learningPaths);

export const { findLearningPath, findLearningPathsForDomain } = defaultLearningPathRegistry;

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
    | 'duplicate-planned-activity-id'
    | 'unknown-prerequisite-id'
    | 'self-prerequisite'
    | 'cyclic-prerequisite';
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
    available:
      concept.status === 'available' &&
      ((concept.lessons?.length ?? 0) > 0 || (concept.labs?.length ?? 0) > 0),
    plannedActivities: step.plannedActivities ?? [],
  };
}

/**
 * Determines if a prerequisite string is an explicit advisory note.
 * Advisory prerequisites must be explicitly prefixed with `advisory:` (or `advisory-` / `advisory_`).
 * Plain strings containing whitespace without the prefix are NOT treated as advisory,
 * ensuring malformed prerequisite IDs are never silently converted into non-blocking dependencies.
 */
export function isAdvisoryPrerequisite(prerequisite: string): boolean {
  return /^advisory[:\-_]/i.test(prerequisite.trim());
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

    const allStepIdsInPath = new Set(path.modules.flatMap((m) => m.steps.map((s) => s.id)));
    const stepPrereqGraph = new Map<string, string[]>();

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

        if (step.prerequisites) {
          stepPrereqGraph.set(step.id, []);
          for (const prereq of step.prerequisites) {
            if (prereq === step.id) {
              issues.push({
                code: 'self-prerequisite',
                pathId: path.id,
                id: step.id,
                message: `Step "${step.id}" in path "${path.id}" cannot have itself as a prerequisite.`,
              });
            } else if (
              !allStepIdsInPath.has(prereq) &&
              !registry.findConceptById(prereq) &&
              !registry.findConceptLocation(prereq) &&
              !isAdvisoryPrerequisite(prereq)
            ) {
              issues.push({
                code: 'unknown-prerequisite-id',
                pathId: path.id,
                id: prereq,
                message: `Step "${step.id}" in path "${path.id}" references unknown prerequisite "${prereq}".`,
              });
            } else if (allStepIdsInPath.has(prereq)) {
              stepPrereqGraph.get(step.id)!.push(prereq);
            }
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

    // Cycle detection on stepPrereqGraph
    const visited = new Set<string>();
    const inStack = new Set<string>();

    function detectCycle(node: string): boolean {
      visited.add(node);
      inStack.add(node);

      const neighbors = stepPrereqGraph.get(node) ?? [];
      for (const next of neighbors) {
        if (!visited.has(next)) {
          if (detectCycle(next)) return true;
        } else if (inStack.has(next)) {
          return true;
        }
      }

      inStack.delete(node);
      return false;
    }

    for (const stepId of stepPrereqGraph.keys()) {
      if (!visited.has(stepId)) {
        if (detectCycle(stepId)) {
          issues.push({
            code: 'cyclic-prerequisite',
            pathId: path.id,
            id: stepId,
            message: `Cyclic prerequisite dependency detected involving step "${stepId}" in path "${path.id}".`,
          });
        }
      }
    }
  }

  return issues;
}

// --- Pilot LearningPath: Kubernetes Local Lab Track ---------------------
// Maps the 5-module, 14-step progression from docs/architecture/kubernetes-local-lab-track.md
// onto existing kubernetes-fundamentals concepts. All 14 steps across Modules 1–5
// are fully authored, live, and executable local hands-on labs with 0 planned activities.

export const kubernetesLocalLabTrack: LearningPath = {
  id: 'kubernetes-local-lab-track',
  title: 'Kubernetes Local Lab Track',
  description:
    'A progressive 5-module, 14-lab hands-on journey across Kubernetes fundamentals — combining 14 fully executable local cluster labs for environment setup, kubectl, YAML, Pods, Deployments, Services, ConfigMaps/Secrets, Storage, Probes, Scheduling, RBAC, Ingress, Troubleshooting, and Helm with paired interactive simulations.',
  domainId: 'kubernetes-fundamentals',
  difficulty: 'beginner',
  estimatedDuration: '10–14 hours',
  prerequisites: ['containers', 'advisory:Basic terminal and Linux CLI familiarity'],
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
          labId: 'k8s-lab-01-local-env-setup',
          summary: 'Understand the Kubernetes control loop and prepare a local kind (or Minikube) cluster.',
          prerequisites: [],
        },
        {
          id: 'step-02-kubectl-fundamentals',
          title: 'kubectl Fundamentals',
          conceptId: 'kubernetes-api-server',
          labId: 'k8s-lab-02-kubectl-fundamentals',
          summary: 'Explore the Kubernetes API surface, resource schemas, dry-run output, and event inspection.',
          prerequisites: ['step-01-local-env-setup'],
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
          labId: 'k8s-lab-03-namespaces-and-pods',
          summary: 'Isolate workloads in Namespaces, inspect single and multi-container Pods, and forward ports.',
          prerequisites: ['step-02-kubectl-fundamentals'],
        },
        {
          id: 'step-04-yaml-manifests',
          title: 'YAML Manifests',
          conceptId: 'yaml-manifests',
          labId: 'k8s-lab-04-yaml-manifests',
          summary: 'Write declarative Kubernetes YAML, validate with dry-run, diff updates, and query label selectors.',
          prerequisites: ['step-03-namespaces-and-pods'],
        },
        {
          id: 'step-05-deployments-and-replicasets',
          title: 'Deployments and ReplicaSets',
          conceptId: 'deployment',
          labId: 'k8s-lab-05-deployments-and-replicasets',
          summary: 'Observe self-healing ReplicaSets, rolling updates, faulty rollout recovery, and rollbacks.',
          prerequisites: ['step-04-yaml-manifests'],
          activityRefs: [
            {
              kind: 'lab',
              id: 'deployment-scaling-simulator',
              title: 'Deployment Scaling Simulator',
              conceptId: 'deployment',
            },
          ],
        },
        {
          id: 'step-06-services-and-networking',
          title: 'Services and Cluster Networking',
          conceptId: 'service',
          labId: 'k8s-lab-06-services-and-networking',
          summary: 'Expose Pods via ClusterIP/NodePort Services, verify CoreDNS resolution, and debug EndpointSlices.',
          prerequisites: ['step-05-deployments-and-replicasets'],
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
          labId: 'k8s-lab-07-configmaps-and-secrets',
          summary: 'Compare env var injection vs. mounted ConfigMap volumes and understand Secret handling.',
          prerequisites: ['step-06-services-and-networking'],
        },
        {
          id: 'step-08-storage-pv-pvc-sc',
          title: 'PersistentVolumes, PVCs, and StorageClasses',
          conceptId: 'persistent-volume-claims',
          labId: 'k8s-lab-08-storage-pv-pvc-sc',
          summary: 'Provision dynamic persistent storage, observe WaitForFirstConsumer binding, and debug Pending PVCs.',
          prerequisites: ['step-06-services-and-networking'],
          activityRefs: [
            {
              kind: 'lab',
              id: 'pv-pvc-binder-simulator',
              title: 'PV / PVC Binding Simulator',
              conceptId: 'persistent-volume-claims',
            },
          ],
        },
        {
          id: 'step-09-probes-and-resources',
          title: 'Probes and Resource Management',
          conceptId: 'readiness-probes',
          labId: 'k8s-lab-09-probes-and-resources',
          summary: 'Distinguish readiness from liveness probes, inspect QoS classes, and observe OOMKilled exits.',
          prerequisites: ['step-05-deployments-and-replicasets'],
        },
        {
          id: 'step-10-scheduling-and-nodes',
          title: 'Scheduling and Node Behavior',
          conceptId: 'taints-and-tolerations',
          labId: 'k8s-lab-10-scheduling-and-nodes',
          summary: 'Steer Pod placement across worker nodes with selectors, affinity, taints, tolerations, and cordon.',
          prerequisites: ['step-05-deployments-and-replicasets'],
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
          labId: 'k8s-lab-11-rbac-and-serviceaccounts',
          summary: 'Scope workload permissions with ServiceAccounts, Roles, and RoleBindings.',
          prerequisites: ['step-02-kubectl-fundamentals'],
          activityRefs: [
            {
              kind: 'lab',
              id: 'rbac-permission-simulator',
              title: 'RBAC Permission Simulator',
              conceptId: 'rbac-architecture',
            },
          ],
        },
        {
          id: 'step-12-ingress-and-routing',
          title: 'Ingress and Traffic Routing',
          conceptId: 'ingress-rules-and-path-routing',
          labId: 'k8s-lab-12-ingress-and-routing',
          summary: 'Route external HTTP traffic by host and path through an Ingress controller.',
          prerequisites: ['step-06-services-and-networking'],
          activityRefs: [
            {
              kind: 'lab',
              id: 'ingress-routing-simulator',
              title: 'Ingress Traffic Routing Simulator',
              conceptId: 'ingress-rules-and-path-routing',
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
          labId: 'k8s-lab-13-troubleshooting-observability',
          summary: 'Follow an evidence-first debugging loop across events, describe output, logs, and networking.',
          prerequisites: ['step-06-services-and-networking'],
        },
        {
          id: 'step-14-helm-workflows',
          title: 'Helm and Practical Deployment Workflows',
          conceptId: 'rolling-updates',
          labId: 'k8s-lab-14-helm-workflows',
          summary: 'Template, install, upgrade with environment overrides, and roll back application releases.',
          prerequisites: ['step-05-deployments-and-replicasets'],
          activityRefs: [
            {
              kind: 'lab',
              id: 'deployment-rollout-simulator',
              title: 'Deployment Rollout Simulator',
              conceptId: 'rolling-updates',
            },
          ],
        },
      ],
    },
  ],
};

export const cloudFundamentalsTrack: LearningPath = {
  id: 'cloud-fundamentals-track',
  title: 'Cloud Architecture Practitioner Track',
  domainId: 'cloud-fundamentals',
  description:
    'A comprehensive, hands-on learning path through the core principles, global infrastructure, compute, networking, security, reliability, and observability of public cloud architecture.',
  difficulty: 'intermediate',
  estimatedDuration: '28 hours',
  modules: [
    {
      id: 'cloud-module-01-computing-models',
      title: 'Module 1: Cloud Computing Models & Economics',
      description: 'The shift to on-demand computing, Capex vs. Opex economics, shared responsibility, and delivery models.',
      steps: [
        {
          id: 'step-c01-what-is-cloud-computing',
          title: 'What Is Cloud Computing?',
          conceptId: 'what-is-cloud-computing',
          labId: 'shared-responsibility-matrix-lab',
          summary: 'Explore NIST cloud characteristics, Capex vs. Opex, and interactive shared responsibility matrices.',
          prerequisites: [],
        },
        {
          id: 'step-c02-cloud-service-models',
          title: 'Cloud Service Models (IaaS, PaaS, SaaS)',
          conceptId: 'cloud-service-models',
          lessonId: 'iaas-infrastructure-as-a-service',
          summary: 'Understand the abstraction spectrum from raw VMs to turnkey software applications.',
          prerequisites: ['step-c01-what-is-cloud-computing'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-matching-service-models',
              title: 'Classify Azure and AWS Services by Abstraction Model',
            },
          ],
        },
        {
          id: 'step-c03-cloud-deployment-models',
          title: 'Cloud Deployment Models',
          conceptId: 'cloud-deployment-models',
          lessonId: 'public-cloud-architecture',
          summary: 'Examine public, private, hybrid, and multi-cloud strategies and dedicated interconnects.',
          prerequisites: ['step-c02-cloud-service-models'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-scenario-deployment-model',
              title: 'Select a Hybrid Governance and Edge Deployment Architecture',
            },
          ],
        },
      ],
    },
    {
      id: 'cloud-module-02-global-infrastructure',
      title: 'Module 2: Global Infrastructure & Resilience Foundations',
      description: 'Physical datacenter architecture, regional and zonal fault isolation, and global data residency.',
      steps: [
        {
          id: 'step-c04-regions-and-availability-zones',
          title: 'Regions and Availability Zones',
          conceptId: 'regions-and-availability-zones',
          labId: 'zone-failure-simulation-lab',
          summary: 'Simulate zone failures and classify zonal vs. regional cloud resources.',
          prerequisites: ['step-c03-cloud-deployment-models'],
        },
        {
          id: 'step-c05-data-centers-and-edge-locations',
          title: 'Data Centers and Edge Locations',
          conceptId: 'data-centers-and-edge-locations',
          lessonId: 'inside-a-cloud-datacenter',
          summary: 'Tour physical hyper-scale datacenter design and CDN edge points of presence.',
          prerequisites: ['step-c04-regions-and-availability-zones'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-choice-edge-vs-az',
              title: 'Separate Edge Locations (PoPs) from Availability Zones',
            },
          ],
        },
        {
          id: 'step-c06-geographic-redundancy-and-data-residency',
          title: 'Geographic Redundancy and Data Residency',
          conceptId: 'geographic-redundancy-and-data-residency',
          labId: 'choose-a-deployment-geography',
          summary: 'Balance cross-region disaster recovery replication against legal data residency mandates.',
          prerequisites: ['step-c04-regions-and-availability-zones'],
        },
      ],
    },
    {
      id: 'cloud-module-03-compute',
      title: 'Module 3: Compute & Modern Runtimes',
      description: 'Virtual machines, container runtimes, and event-driven serverless architectures.',
      steps: [
        {
          id: 'step-c07-virtual-machines',
          title: 'Virtual Machines',
          conceptId: 'virtual-machines',
          labId: 'vm-resource-allocation-lab',
          summary: 'Configure CPU, memory, and disk IOPS allocations for virtual machine workloads.',
          prerequisites: ['step-c04-regions-and-availability-zones'],
        },
        {
          id: 'step-c08-containers',
          title: 'Containers',
          conceptId: 'containers',
          labId: 'run-and-inspect-a-container-locally',
          summary: 'Run and inspect container namespaces, cgroups, and resource constraints locally.',
          prerequisites: ['step-c07-virtual-machines'],
        },
        {
          id: 'step-c09-serverless-functions',
          title: 'Serverless Functions',
          conceptId: 'serverless-functions',
          lessonId: 'introduction-to-serverless',
          summary: 'Build event-driven serverless architectures and analyze cold-start characteristics.',
          prerequisites: ['step-c08-containers'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-debugging-serverless-timeout',
              title: 'Debug AWS Lambda + Amazon SQS Timeout Storms and Duplicate Orders',
            },
          ],
        },
      ],
    },
    {
      id: 'cloud-module-04-storage',
      title: 'Module 4: Storage Services & Durability',
      description: 'Block disks, scalable object stores, and distributed network file shares.',
      steps: [
        {
          id: 'step-c10-block-storage',
          title: 'Block Storage',
          conceptId: 'block-storage',
          lessonId: 'storage-models-block-file-object',
          summary: 'Evaluate SSD/HDD block storage performance, IOPS throughput, and snapshot lifecycles.',
          prerequisites: ['step-c07-virtual-machines'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-fill-blank-block-iops',
              title: 'Calculate Cloud Block Storage Throughput and Provisioning Limits',
            },
          ],
        },
        {
          id: 'step-c11-object-storage',
          title: 'Object Storage',
          conceptId: 'object-storage',
          labId: 'replication-and-durability-lab',
          summary: 'Configure bucket lifecycle tiers and inspect 11 nines of durability replication.',
          prerequisites: ['step-c10-block-storage'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-json-storage-lifecycle-policy',
              title: 'Harden Object Storage Public Access Guardrails and Lifecycle Rules',
            },
          ],
        },
        {
          id: 'step-c12-file-storage',
          title: 'File Storage',
          conceptId: 'file-storage',
          labId: 'storage-selection-challenge',
          summary: 'Compare SMB and NFS shared filesystems across multi-instance compute fleets.',
          prerequisites: ['step-c10-block-storage'],
        },
      ],
    },
    {
      id: 'cloud-module-05-networking',
      title: 'Module 5: Virtual Networking & Traffic Routing',
      description: 'Software-defined VNets, CIDR subnets, routing tables, and global content delivery.',
      steps: [
        {
          id: 'step-c13-virtual-networks',
          title: 'Virtual Networks',
          conceptId: 'virtual-networks',
          labId: 'cidr-and-subnet-lab',
          summary: 'Design private IP address spaces and calculate non-overlapping CIDR blocks.',
          prerequisites: ['step-c04-regions-and-availability-zones'],
        },
        {
          id: 'step-c14-subnets-and-routing',
          title: 'Subnets and Routing',
          conceptId: 'subnets-and-routing',
          labId: 'packet-routing-lab',
          summary: 'Trace hop-by-hop packet routing across route tables and internet gateways.',
          prerequisites: ['step-c13-virtual-networks'],
        },
        {
          id: 'step-c15-connecting-networks',
          title: 'Connecting Networks',
          conceptId: 'connecting-networks',
          labId: 'connect-three-networks',
          summary: 'Connect virtual networks with private peering, transitive routing, and hub-spoke topologies.',
          prerequisites: ['step-c14-subnets-and-routing'],
        },
        {
          id: 'step-c16-dns-and-content-delivery',
          title: 'DNS and Content Delivery',
          conceptId: 'dns-and-content-delivery',
          labId: 'trace-dns-resolution-locally',
          summary: 'Trace recursive DNS resolution and optimize edge CDN cache hit ratios.',
          prerequisites: ['step-c15-connecting-networks'],
        },
      ],
    },
    {
      id: 'cloud-module-06-iam',
      title: 'Module 6: Identity & Access Management',
      description: 'Authentication tokens, role-based authorization, and workload identity federation.',
      steps: [
        {
          id: 'step-c17-identity-and-authentication',
          title: 'Identity and Authentication',
          conceptId: 'identity-and-authentication',
          labId: 'inspect-a-token-lab',
          summary: 'Inspect JSON Web Tokens (JWT), OAuth 2.0 flows, and multi-factor authentication.',
          prerequisites: ['step-c01-what-is-cloud-computing'],
        },
        {
          id: 'step-c18-authorization-and-policies',
          title: 'Authorization and Policies',
          conceptId: 'authorization-and-policies',
          labId: 'iam-policy-evaluation-lab',
          summary: 'Evaluate granular IAM policies, explicit denies, and role-based access control.',
          prerequisites: ['step-c17-identity-and-authentication'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-json-iam-least-privilege',
              title: 'Harden an Overly Permissive AWS IAM S3 Policy to Least Privilege',
            },
          ],
        },
        {
          id: 'step-c19-workload-and-federated-identity',
          title: 'Workload and Federated Identity',
          conceptId: 'workload-and-federated-identity',
          labId: 'workload-credential-lab',
          summary: 'Eliminate long-lived secrets using OpenID Connect (OIDC) workload federation.',
          prerequisites: ['step-c18-authorization-and-policies'],
        },
      ],
    },
    {
      id: 'cloud-module-07-security',
      title: 'Module 7: Cloud Security & Governance',
      description: 'Defense-in-depth, envelope encryption, network firewalls, and automated compliance.',
      steps: [
        {
          id: 'step-c20-security-fundamentals',
          title: 'Security Fundamentals',
          conceptId: 'security-fundamentals',
          labId: 'defense-in-depth-challenge',
          summary: 'Apply defense-in-depth principles across identity, network, host, and data layers.',
          prerequisites: ['step-c18-authorization-and-policies'],
        },
        {
          id: 'step-c21-encryption-and-key-management',
          title: 'Encryption and Key Management',
          conceptId: 'encryption-and-key-management',
          labId: 'envelope-encryption-lab',
          summary: 'Practice envelope encryption with KMS master keys and data encryption keys.',
          prerequisites: ['step-c20-security-fundamentals'],
        },
        {
          id: 'step-c22-network-security',
          title: 'Network Security',
          conceptId: 'network-security',
          labId: 'waf-ddos-lab',
          summary: 'Mitigate layer 7 and volumetric DDoS attacks using Web Application Firewalls (WAF).',
          prerequisites: ['step-c13-virtual-networks', 'step-c20-security-fundamentals'],
        },
        {
          id: 'step-c23-security-monitoring-and-compliance',
          title: 'Security Monitoring and Compliance',
          conceptId: 'security-monitoring-and-compliance',
          labId: 'misconfiguration-response-lab',
          summary: 'Detect security posture drift and remediate exposed storage buckets automatically.',
          prerequisites: ['step-c20-security-fundamentals'],
        },
      ],
    },
    {
      id: 'cloud-module-08-load-balancing',
      title: 'Module 8: Load Balancing & High Traffic Distribution',
      description: 'Layer 4/7 traffic distribution, health probes, and global DNS/Anycast routing.',
      steps: [
        {
          id: 'step-c24-load-balancing-fundamentals',
          title: 'Load Balancing Fundamentals',
          conceptId: 'load-balancing-fundamentals',
          labId: 'configure-traffic-distribution-lab',
          summary: 'Test round-robin and least-connections algorithms and configure active health probes.',
          prerequisites: ['step-c07-virtual-machines', 'step-c14-subnets-and-routing'],
        },
        {
          id: 'step-c25-application-load-balancing',
          title: 'Application Load Balancing (Layer 7)',
          conceptId: 'application-load-balancing',
          lessonId: 'how-layer-7-routing-works',
          summary: 'Route HTTP traffic based on URL path, host header, and HTTP method rules.',
          prerequisites: ['step-c24-load-balancing-fundamentals'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-json-alb-routing-rules',
              title: 'Fix Layer 7 Application Load Balancer Listener Rule Shadowing',
            },
          ],
        },
        {
          id: 'step-c26-network-load-balancing',
          title: 'Network Load Balancing (Layer 4)',
          conceptId: 'network-load-balancing',
          lessonId: 'how-layer-4-load-balancing-works',
          summary: 'Deliver ultra-high throughput regional Layer 4 TCP/UDP flow distribution with static regional/zonal IPs and source-IP preservation.',
          prerequisites: ['step-c24-load-balancing-fundamentals'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-scenario-l4-load-balancing',
              title: 'Choose a Regional Layer 4 Load Balancer for Binary TCP Telemetry',
            },
          ],
        },
        {
          id: 'step-c27-global-traffic-distribution',
          title: 'Global Traffic Distribution',
          conceptId: 'global-traffic-distribution',
          labId: 'route-around-a-regional-outage-lab',
          summary: 'Steer global client requests to the nearest healthy region during outages.',
          prerequisites: ['step-c25-application-load-balancing', 'step-c16-dns-and-content-delivery'],
        },
      ],
    },
    {
      id: 'cloud-module-09-scalability-reliability',
      title: 'Module 9: Scalability & Disaster Recovery',
      description: 'Horizontal auto-scaling loops, multi-zone high availability, and multi-region disaster recovery.',
      steps: [
        {
          id: 'step-c28-auto-scaling',
          title: 'Auto-Scaling',
          conceptId: 'auto-scaling',
          labId: 'design-an-auto-scaling-policy-lab',
          summary: 'Simulate scaling lag, cooldown periods, and scheduled vs. metric-based scaling.',
          prerequisites: ['step-c24-load-balancing-fundamentals'],
        },
        {
          id: 'step-c29-high-availability',
          title: 'High Availability',
          conceptId: 'high-availability',
          labId: 'design-a-highly-available-application-lab',
          summary: 'Eliminate single points of failure across compute, data, and network layers.',
          prerequisites: ['step-c28-auto-scaling', 'step-c04-regions-and-availability-zones'],
        },
        {
          id: 'step-c30-disaster-recovery',
          title: 'Disaster Recovery',
          conceptId: 'disaster-recovery',
          labId: 'design-a-disaster-recovery-strategy-lab',
          summary: 'Design cross-region disaster recovery strategies balancing RTO, RPO, and budget.',
          prerequisites: ['step-c29-high-availability', 'step-c06-geographic-redundancy-and-data-residency'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'cloud-practice-ordering-dr-failover',
              title: 'Sequence a Split-Brain-Safe Cross-Region Disaster Recovery Failover',
            },
          ],
        },
      ],
    },
    {
      id: 'cloud-module-10-observability',
      title: 'Module 10: Observability, Metrics & Distributed Tracing',
      description: 'Telemetry collection, metric threshold alerting, structured logging, and distributed request tracing.',
      steps: [
        {
          id: 'step-c31-observability-fundamentals',
          title: 'Observability Fundamentals',
          conceptId: 'observability-fundamentals',
          labId: 'end-to-end-incident-investigation-lab',
          summary: 'Investigate production incidents across metrics, logs, and distributed traces.',
          prerequisites: ['step-c28-auto-scaling'],
        },
        {
          id: 'step-c32-metrics-and-alerting',
          title: 'Metrics and Alerting',
          conceptId: 'metrics-and-alerting',
          labId: 'diagnose-a-latency-spike-lab',
          summary: 'Calculate percentiles (p50, p95, p99) and configure actionable alerting thresholds.',
          prerequisites: ['step-c31-observability-fundamentals'],
        },
        {
          id: 'step-c33-logging',
          title: 'Logging',
          conceptId: 'logging',
          labId: 'find-a-failed-request-using-structured-logs-lab',
          summary: 'Query structured JSON log streams and correlate request transaction IDs.',
          prerequisites: ['step-c31-observability-fundamentals'],
        },
        {
          id: 'step-c34-distributed-tracing',
          title: 'Distributed Tracing',
          conceptId: 'distributed-tracing',
          labId: 'investigate-a-slow-distributed-request-lab',
          summary: 'Trace asynchronous microservice spans and identify distributed database bottlenecks.',
          prerequisites: ['step-c32-metrics-and-alerting', 'step-c33-logging'],
        },
      ],
    },
  ],
};

export const networkingFoundationsPath: LearningPath = {
  id: 'networking-foundations-for-software-engineers',
  title: 'Networking Foundations for Software Engineers',
  domainId: 'networking-fundamentals',
  description:
    'A progressive 10-module, 24-step engineering journey from physical links, MAC/IP/CIDR addressing, ARP, and packet routing through the OSI & TCP/IP stack, TCP/UDP sockets, DNS, HTTP/TLS, firewalls, CLI troubleshooting, cloud VNets/VPCs, and Docker/Kubernetes networking.',
  difficulty: 'beginner',
  estimatedDuration: '24 hours',
  prerequisites: ['advisory:Basic command-line familiarity (Bash or PowerShell)'],
  learningObjectives: [
    'Trace packets end-to-end across Layer 2 switching, ARP, CIDR subnets, longest-prefix-match routing, and OSI/TCP-IP encapsulation',
    'Inspect and debug TCP 3-way handshakes, retransmissions, UDP datagrams, recursive DNS resolution, TLS 1.3 certificates, and HTTP proxies',
    'Evaluate stateful firewalls, stateless NACLs, SNAT/DNAT translation tables, and systematic CLI packet diagnostics without guesswork',
    'Bridge core networking mechanics directly into Azure VNets, AWS VPCs, Docker Linux bridges/namespaces, and Kubernetes Pod/Service/Ingress networking',
  ],
  modules: [
    {
      id: 'net-path-mod-01',
      title: 'Module 1: Understanding Computer Networks',
      description:
        'How hosts, NICs, switches, and routers connect across LANs, WANs, and leaf-spine fabrics under bandwidth, latency, loss, and jitter constraints.',
      steps: [
        {
          id: 'net-path-step-01',
          title: 'Network Foundations and Models',
          conceptId: 'network-foundations-and-models',
          lessonId: 'net-network-foundations-and-models',
          summary:
            'Understand packet switching, NICs, switches, routers, client-server vs. P2P models, LANs, WANs, and autonomous systems.',
          prerequisites: [],
        },
        {
          id: 'net-path-step-02',
          title: 'Network Topologies and Performance',
          conceptId: 'network-topologies-and-performance',
          labId: 'net-sim-topology-explorer',
          summary:
            'Compare star, mesh, and leaf-spine datacenter topologies, single points of failure, bandwidth vs. throughput, latency, loss, and jitter.',
          prerequisites: ['net-path-step-01'],
        },
      ],
    },
    {
      id: 'net-path-mod-02',
      title: 'Module 2: Network Addressing Fundamentals',
      description:
        'Link-local MAC addresses, IPv4 and IPv6 scopes, binary CIDR subnetting, default gateways, and cloud IP reservations.',
      steps: [
        {
          id: 'net-path-step-03',
          title: 'MAC, IPv4, and IPv6 Addressing',
          conceptId: 'mac-ipv4-and-ipv6-addressing',
          labId: 'net-lab-local-ip-config',
          summary:
            'Inspect local NICs, 48-bit MACs, RFC 1918 private IPv4 ranges, loopback/wildcard addresses, and 128-bit IPv6 scopes.',
          prerequisites: ['net-path-step-02'],
        },
        {
          id: 'net-path-step-04',
          title: 'Subnets, CIDR, and Default Gateways',
          conceptId: 'subnets-cidr-and-gateways',
          labId: 'net-sim-cidr-subnet-calculator',
          summary:
            'Calculate CIDR bit boundaries, usable host ranges, bitwise AND local-vs-gateway checks, /31–/32 prefixes, and cloud subnet reservations.',
          prerequisites: ['net-path-step-03'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-fill-blank-cidr-subnet',
              title: 'Calculate IPv4 CIDR Subnet Boundaries (/26)',
            },
          ],
        },
      ],
    },
    {
      id: 'net-path-mod-03',
      title: 'Module 3: How Devices Communicate',
      description:
        'Ethernet II frame switching, MAC table learning, ARP/NDP neighbor resolution, and hop-by-hop Layer 3 router forwarding.',
      steps: [
        {
          id: 'net-path-step-05',
          title: 'Ethernet, Switches, and ARP',
          conceptId: 'ethernet-switches-and-arp',
          lessonId: 'net-ethernet-switches-and-arp',
          summary:
            'Trace Ethernet II frames, collision vs. broadcast domains, L2 switch MAC learning, IPv4 ARP, and IPv6 Neighbor Discovery.',
          prerequisites: ['net-path-step-04'],
        },
        {
          id: 'net-path-step-06',
          title: 'Routers, Forwarding, and Hop-by-Hop Delivery',
          conceptId: 'routers-forwarding-and-hop-by-hop-delivery',
          labId: 'net-sim-arp-packet-forwarding',
          summary:
            'Step through longest-prefix-match routing, TTL decrement, and Layer 2 header rewrites across same-subnet and cross-subnet hops.',
          prerequisites: ['net-path-step-05'],
        },
      ],
    },
    {
      id: 'net-path-mod-04',
      title: 'Module 4: OSI Model and TCP/IP Model',
      description:
        'Layered protocol design, OSI L1–L7 vs. TCP/IP, header encapsulation/decapsulation, an end-to-end HTTPS wire journey, and layer triage.',
      steps: [
        {
          id: 'net-path-step-07',
          title: 'Why Layered Network Models Exist & OSI vs. TCP/IP',
          conceptId: 'why-layered-network-models-exist',
          lessonId: 'net-why-layered-network-models-exist',
          summary:
            'Compare the 7-layer OSI reference model with the 4-layer TCP/IP stack implemented in modern OS kernels.',
          prerequisites: ['net-path-step-06'],
        },
        {
          id: 'net-path-step-08',
          title: 'The Seven OSI Layers: Deep Dive',
          conceptId: 'osi-seven-layers-deep-dive',
          lessonId: 'net-osi-seven-layers-deep-dive',
          summary:
            'Examine Layers 1 through 7 across PDUs, protocols, devices, role in an HTTPS request, failure modes, and diagnostics.',
          prerequisites: ['net-path-step-07'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-matching-osi-layers',
              title: 'Map Real Network Mechanisms to OSI Layers',
            },
          ],
        },
        {
          id: 'net-path-step-09',
          title: 'Encapsulation, Decapsulation, and Addressing Layers',
          conceptId: 'encapsulation-and-decapsulation',
          labId: 'net-sim-encapsulation-inspector',
          summary:
            'Inspect how application payloads gain L4, L3, and L2 headers/trailers, why MAC, IP, and port all exist, and how MTU limits payloads.',
          prerequisites: ['net-path-step-08'],
        },
        {
          id: 'net-path-step-10',
          title: 'End-to-End HTTP/HTTPS Request Packet Journey',
          conceptId: 'http-https-request-packet-journey',
          labId: 'net-sim-http-request-lifecycle',
          summary:
            'Follow a chronological cold-cache HTTPS GET request across DNS, gateway ARP, TCP 3-way handshake, TLS 1.3, and router hops.',
          prerequisites: ['net-path-step-09'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-ordering-packet-journey',
              title: 'Order a Cold-Cache HTTPS Request Across the Wire',
            },
          ],
        },
        {
          id: 'net-path-step-11',
          title: 'OSI Layer Troubleshooting Mental Model',
          conceptId: 'osi-troubleshooting-mental-model',
          lessonId: 'net-osi-troubleshooting-mental-model',
          summary:
            'Apply bottom-up, top-down, and divide-and-conquer layer isolation to separate link, routing, transport, TLS, and HTTP faults.',
          prerequisites: ['net-path-step-10'],
        },
      ],
    },
    {
      id: 'net-path-mod-05',
      title: 'Module 5: Transport Layer — TCP and UDP',
      description:
        '16-bit ports, 5-tuple sockets, stateless UDP datagrams, stateful TCP handshakes, retransmission, flow/congestion control, and RST vs. timeout.',
      steps: [
        {
          id: 'net-path-step-12',
          title: 'Ports, Sockets, and UDP Fundamentals',
          conceptId: 'ports-sockets-and-udp',
          labId: 'net-lab-ports-and-tcp',
          summary:
            'Inspect listening vs. established 5-tuple sockets, ephemeral port ranges, and low-latency 8-byte UDP datagrams.',
          prerequisites: ['net-path-step-11'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-choice-tcp-vs-udp',
              title: 'Evaluate TCP Reliability Boundaries and UDP Trade-Offs',
            },
          ],
        },
        {
          id: 'net-path-step-13',
          title: 'TCP Connections, Reliability, and Transport Failure Modes',
          conceptId: 'tcp-connections-and-reliability',
          labId: 'net-sim-tcp-handshake',
          summary:
            'Simulate TCP SYN/SYN-ACK/ACK, sequence tracking, retransmission, FIN/RST teardown, and Connection Refused vs. Timeout.',
          prerequisites: ['net-path-step-12'],
        },
      ],
    },
    {
      id: 'net-path-mod-06',
      title: 'Module 6: Application Networking',
      description:
        'Recursive DNS resolution and DHCP DORA, HTTP/1.1–HTTP/3 and TLS 1.3 PKI, WebSockets, proxies, L4/L7 load balancers, and CDNs.',
      steps: [
        {
          id: 'net-path-step-14',
          title: 'DNS and DHCP Fundamentals',
          conceptId: 'dns-and-dhcp-fundamentals',
          labId: 'net-sim-dns-resolution',
          summary:
            'Trace stub-to-authoritative DNS queries, TTL caching, UDP/53 vs. TCP/53 truncation, and DHCP DORA host configuration.',
          prerequisites: ['net-path-step-13'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-cli-dns-lookup',
              title: 'Query an IPv4 A Record Tersely with dig',
            },
          ],
        },
        {
          id: 'net-path-step-15',
          title: 'HTTP, HTTPS, TLS 1.3, and WebSockets',
          conceptId: 'http-https-tls-and-websockets',
          labId: 'net-lab-dns-and-curl-tls',
          summary:
            'Inspect HTTP semantics, TLS 1.3 handshakes, SNI, X.509 certificate chains, SAN validation, and WebSocket upgrades with curl.',
          prerequisites: ['net-path-step-14'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-cli-curl-tls-headers',
              title: 'Inspect HTTPS Response Headers and TLS Handshake with curl',
            },
          ],
        },
        {
          id: 'net-path-step-16',
          title: 'Proxies, Load Balancers, CDNs, and End-to-End Web Architecture',
          conceptId: 'proxies-load-balancers-and-cdns',
          lessonId: 'net-proxies-load-balancers-and-cdns',
          summary:
            'Compare forward vs. reverse proxies, L4 vs. L7 load balancers, Anycast CDNs, and synthesize the full browser URL lifecycle.',
          prerequisites: ['net-path-step-15'],
        },
      ],
    },
    {
      id: 'net-path-mod-07',
      title: 'Module 7: Network Security Fundamentals',
      description:
        'Stateful conntrack firewalls vs. stateless NACLs, least-privilege rule ordering, SNAT/PAT/DNAT, VPN tunnels, DMZs, and Zero Trust.',
      steps: [
        {
          id: 'net-path-step-17',
          title: 'Firewalls, Stateful Filtering, and Network ACLs',
          conceptId: 'firewalls-stateful-filtering-and-nacls',
          labId: 'net-sim-firewall-rule-evaluator',
          summary:
            'Evaluate 5-tuple packets across stateful Security Groups and stateless subnet NACLs, ephemeral return ports, and implicit denies.',
          prerequisites: ['net-path-step-16'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-json-firewall-rules',
              title: 'Harden an Overly Permissive Cloud Security Group Policy',
            },
          ],
        },
        {
          id: 'net-path-step-18',
          title: 'NAT, PAT, VPNs, Segmentation, and Zero Trust',
          conceptId: 'nat-pat-and-network-segmentation',
          lessonId: 'net-nat-pat-and-network-segmentation',
          summary:
            'Understand SNAT/PAT and DNAT header rewrites, why NAT is not a firewall, IPsec/WireGuard VPNs, VLAN/subnet DMZs, and Zero Trust.',
          prerequisites: ['net-path-step-17'],
        },
      ],
    },
    {
      id: 'net-path-mod-08',
      title: 'Module 8: Network Troubleshooting for Engineers',
      description:
        'Hands-on CLI diagnostics across Linux, macOS, and Windows plus evidence-driven incident playbooks and a multi-fault production capstone.',
      steps: [
        {
          id: 'net-path-step-19',
          title: 'The Network Diagnostic Toolkit',
          conceptId: 'network-diagnostic-toolkit',
          labId: 'net-lab-traceroute-and-diagnostics',
          summary:
            'Master ip/ipconfig, dig/nslookup, ping, traceroute, ss/netstat, curl, tcpdump, and Wireshark — and what each tool cannot prove.',
          prerequisites: ['net-path-step-18'],
          activityRefs: [
            {
              kind: 'lab',
              id: 'net-lab-safe-packet-capture',
              title: 'Lab 5: Safe Loopback Packet Capture with tcpdump and Wireshark',
              conceptId: 'network-diagnostic-toolkit',
            },
          ],
        },
        {
          id: 'net-path-step-20',
          title: 'Diagnosing Real-World Network Failures',
          conceptId: 'diagnosing-real-world-network-failures',
          labId: 'net-lab-capstone-failed-api-request',
          summary:
            'Triage DNS, routing, SG/NACL, RST/timeout, TLS, 502/504 proxy, loopback bind, and container failures in a production capstone.',
          prerequisites: ['net-path-step-19'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-debugging-broken-route',
              title: 'Debug Outbound Timeouts in a Private Cloud Subnet',
            },
          ],
        },
      ],
    },
    {
      id: 'net-path-mod-09',
      title: 'Module 9: Cloud Networking Fundamentals',
      description:
        'Azure Virtual Networks and AWS VPCs — AZ subnet scoping, route tables, IGW vs. NAT Gateway, PrivateLink, peering, and 5 reference topologies.',
      steps: [
        {
          id: 'net-path-step-21',
          title: 'VNets, VPCs, Subnets, and Cloud Routing',
          conceptId: 'cloud-vnets-vpcs-subnets-and-routing',
          lessonId: 'net-cloud-vnets-vpcs-subnets-and-routing',
          summary:
            'Compare Azure regional subnets with AWS zonal subnets, reserved subnet IPs, route tables, Internet Gateways, and NAT Gateways.',
          prerequisites: ['net-path-step-20'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-scenario-cloud-egress',
              title: 'Design Outbound Internet Egress for Private-Subnet Workloads',
            },
          ],
        },
        {
          id: 'net-path-step-22',
          title: 'Cloud Connectivity, Security Controls, and Reference Architectures',
          conceptId: 'cloud-connectivity-security-and-reference-architectures',
          labId: 'net-sim-cloud-network-topology',
          summary:
            'Audit NSGs, Security Groups, NACLs, Private Endpoints / PrivateLink, non-transitive peering, and five production cloud topologies.',
          prerequisites: ['net-path-step-21'],
        },
      ],
    },
    {
      id: 'net-path-mod-10',
      title: 'Module 10: Networking for Containers and Kubernetes',
      description:
        'Linux network namespaces, veth pairs, Docker bridges and embedded DNS, flat CNI Pod networks, Services, CoreDNS, Ingress, and NetworkPolicy.',
      steps: [
        {
          id: 'net-path-step-23',
          title: 'Docker and Container Networking',
          conceptId: 'docker-and-container-networking',
          lessonId: 'net-docker-and-container-networking',
          summary:
            'Trace Linux netns isolation, veth pairs, docker0 vs. user-defined bridges, -p DNAT port publishing, and 127.0.0.11 container DNS.',
          prerequisites: ['net-path-step-22'],
        },
        {
          id: 'net-path-step-24',
          title: 'Kubernetes Networking: Pods, Services, CoreDNS, Ingress, and NetworkPolicy',
          conceptId: 'kubernetes-networking-bridge',
          lessonId: 'net-kubernetes-networking-bridge',
          summary:
            'Connect flat CNI Pod IPs, ClusterIP/NodePort/LoadBalancer DNAT, CoreDNS service discovery, L7 Ingress, and zero-trust NetworkPolicies.',
          prerequisites: ['net-path-step-23'],
          activityRefs: [
            {
              kind: 'practice',
              id: 'net-practice-yaml-k8s-service-selector',
              title: 'Fix a Broken Kubernetes Service Selector and TargetPort',
            },
          ],
        },
      ],
    },
  ],
};

export const learningPaths: readonly LearningPath[] = [
  kubernetesLocalLabTrack,
  cloudFundamentalsTrack,
  networkingFoundationsPath,
];

export const defaultLearningPathRegistry = createLearningPathRegistry(learningPaths);

export const { findLearningPath, findLearningPathsForDomain } = defaultLearningPathRegistry;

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
        },
        {
          id: 'step-c03-cloud-deployment-models',
          title: 'Cloud Deployment Models',
          conceptId: 'cloud-deployment-models',
          lessonId: 'public-cloud-architecture',
          summary: 'Examine public, private, hybrid, and multi-cloud strategies and dedicated interconnects.',
          prerequisites: ['step-c02-cloud-service-models'],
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
        },
        {
          id: 'step-c11-object-storage',
          title: 'Object Storage',
          conceptId: 'object-storage',
          labId: 'replication-and-durability-lab',
          summary: 'Configure bucket lifecycle tiers and inspect 11 nines of durability replication.',
          prerequisites: ['step-c10-block-storage'],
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
        },
        {
          id: 'step-c26-network-load-balancing',
          title: 'Network Load Balancing (Layer 4)',
          conceptId: 'network-load-balancing',
          lessonId: 'how-layer-4-load-balancing-works',
          summary: 'Deliver ultra-high throughput TCP/UDP packet switching with static Anycast IPs.',
          prerequisites: ['step-c24-load-balancing-fundamentals'],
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
          summary: 'Investigate production incidents across metrics, logs, and distributed trace traces.',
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

export const learningPaths: readonly LearningPath[] = [kubernetesLocalLabTrack, cloudFundamentalsTrack];

export const defaultLearningPathRegistry = createLearningPathRegistry(learningPaths);

export const { findLearningPath, findLearningPathsForDomain } = defaultLearningPathRegistry;

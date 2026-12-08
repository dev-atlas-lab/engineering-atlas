import { describe, it, expect } from 'vitest';
import {
  cloudFundamentalsTrack,
  createLearningPathRegistry,
  findLearningPath,
  findLearningPathsForDomain,
  kubernetesLocalLabTrack,
  learningPaths,
  networkingFoundationsPath,
  resolvePathStep,
  validateLearningPaths,
} from './paths';
import { defaultRegistry, validateActivityRefs } from './registry';
import { practiceRegistry } from './practice-loaders';
import { computeIsStepExecutable } from './path-progress';
import type { LearningPath } from './types';

describe('LearningPath registry and pilot track', () => {
  it('registers the Kubernetes Local Lab Track cleanly with zero validation issues', () => {
    expect(learningPaths.map((p) => p.id)).toContain('kubernetes-local-lab-track');
    expect(findLearningPath('kubernetes-local-lab-track')).toBe(kubernetesLocalLabTrack);
    expect(findLearningPath('nonexistent-path')).toBeUndefined();
    expect(findLearningPathsForDomain('kubernetes-fundamentals')).toContain(kubernetesLocalLabTrack);
    expect(findLearningPathsForDomain('nonexistent')).toEqual([]);
    expect(validateLearningPaths(learningPaths, defaultRegistry)).toEqual([]);
  });

  it('registers the Cloud Architecture Practitioner Track with 10 modules, 34 available steps, 10 Cloud Practice refs, and zero validation issues', () => {
    expect(learningPaths.map((p) => p.id)).toContain('cloud-fundamentals-track');
    expect(findLearningPath('cloud-fundamentals-track')).toBe(cloudFundamentalsTrack);
    expect(findLearningPathsForDomain('cloud-fundamentals')).toContain(cloudFundamentalsTrack);

    expect(cloudFundamentalsTrack.modules).toHaveLength(10);
    const allSteps = cloudFundamentalsTrack.modules.flatMap((m) => m.steps);
    expect(allSteps).toHaveLength(34);

    for (const step of allSteps) {
      const resolved = resolvePathStep(step, defaultRegistry);
      expect(resolved.conceptLocation, step.id).toBeDefined();
      expect(resolved.available, step.id).toBe(true);
      expect(resolved.plannedActivities).toEqual([]);
      if (step.activityRefs) {
        expect(validateActivityRefs(step.activityRefs, defaultRegistry), step.id).toEqual([]);
      }
    }

    const practiceIdsInPath = allSteps.flatMap((s) =>
      (s.activityRefs ?? []).filter((r) => r.kind === 'practice').map((r) => r.id),
    );
    expect(practiceIdsInPath).toHaveLength(10);
    for (const pid of practiceIdsInPath) {
      expect(practiceRegistry.has(pid), pid).toBe(true);
    }
  });

  it('registers Networking Foundations for Software Engineers with 10 modules, 24 executable steps, 0 planned activities, and zero validation issues', () => {
    expect(learningPaths.map((p) => p.id)).toContain('networking-foundations-for-software-engineers');
    expect(findLearningPath('networking-foundations-for-software-engineers')).toBe(
      networkingFoundationsPath,
    );
    expect(findLearningPathsForDomain('networking-fundamentals')).toEqual([networkingFoundationsPath]);
    expect(validateLearningPaths(learningPaths, defaultRegistry)).toEqual([]);

    expect(networkingFoundationsPath.modules).toHaveLength(10);
    expect(networkingFoundationsPath.modules.map((m) => m.id)).toEqual([
      'net-path-mod-01',
      'net-path-mod-02',
      'net-path-mod-03',
      'net-path-mod-04',
      'net-path-mod-05',
      'net-path-mod-06',
      'net-path-mod-07',
      'net-path-mod-08',
      'net-path-mod-09',
      'net-path-mod-10',
    ]);

    const allSteps = networkingFoundationsPath.modules.flatMap((m) => m.steps);
    expect(allSteps).toHaveLength(24);

    allSteps.forEach((step, idx) => {
      const expectedStepId = `net-path-step-${String(idx + 1).padStart(2, '0')}`;
      expect(step.id).toBe(expectedStepId);

      const expectedPrereqs =
        idx === 0 ? [] : [`net-path-step-${String(idx).padStart(2, '0')}`];
      expect(step.prerequisites).toEqual(expectedPrereqs);

      const resolved = resolvePathStep(step, defaultRegistry);
      expect(resolved.conceptLocation?.domain.id, step.id).toBe('networking-fundamentals');
      expect(resolved.available, step.id).toBe(true);
      expect(computeIsStepExecutable(step, resolved), step.id).toBe(true);
      expect(resolved.plannedActivities, step.id).toEqual([]);
      expect(Boolean(resolved.lab || resolved.lesson), step.id).toBe(true);

      if (step.activityRefs) {
        expect(validateActivityRefs(step.activityRefs, defaultRegistry), step.id).toEqual([]);
      }
    });

    const practiceIdsInPath = allSteps.flatMap((s) =>
      (s.activityRefs ?? []).filter((r) => r.kind === 'practice').map((r) => r.id),
    );
    expect(practiceIdsInPath).toHaveLength(10);
  });

  it('organizes the pilot track into 5 ordered modules with live local labs on all 14 steps and zero planned activities', () => {
    expect(kubernetesLocalLabTrack.modules).toHaveLength(5);
    const allSteps = kubernetesLocalLabTrack.modules.flatMap((m) => m.steps);
    expect(allSteps).toHaveLength(14);

    for (const step of allSteps) {
      const resolved = resolvePathStep(step, defaultRegistry);
      expect(resolved.conceptLocation, step.id).toBeDefined();
      expect(resolved.available, step.id).toBe(true);
    }

    const expectedLiveLabs = [
      {
        stepId: 'step-01-local-env-setup',
        labId: 'k8s-lab-01-local-env-setup',
        labPath: '/kubernetes-fundamentals/foundations/what-is-kubernetes/labs/k8s-lab-01-local-env-setup',
      },
      {
        stepId: 'step-02-kubectl-fundamentals',
        labId: 'k8s-lab-02-kubectl-fundamentals',
        labPath: '/kubernetes-fundamentals/architecture/kubernetes-api-server/labs/k8s-lab-02-kubectl-fundamentals',
      },
      {
        stepId: 'step-03-namespaces-and-pods',
        labId: 'k8s-lab-03-namespaces-and-pods',
        labPath: '/kubernetes-fundamentals/workloads/pod/labs/k8s-lab-03-namespaces-and-pods',
      },
      {
        stepId: 'step-04-yaml-manifests',
        labId: 'k8s-lab-04-yaml-manifests',
        labPath: '/kubernetes-fundamentals/configuration/yaml-manifests/labs/k8s-lab-04-yaml-manifests',
      },
      {
        stepId: 'step-05-deployments-and-replicasets',
        labId: 'k8s-lab-05-deployments-and-replicasets',
        labPath: '/kubernetes-fundamentals/workloads/deployment/labs/k8s-lab-05-deployments-and-replicasets',
      },
      {
        stepId: 'step-06-services-and-networking',
        labId: 'k8s-lab-06-services-and-networking',
        labPath: '/kubernetes-fundamentals/networking/service/labs/k8s-lab-06-services-and-networking',
      },
      {
        stepId: 'step-07-configmaps-and-secrets',
        labId: 'k8s-lab-07-configmaps-and-secrets',
        labPath: '/kubernetes-fundamentals/configuration/configmaps/labs/k8s-lab-07-configmaps-and-secrets',
      },
      {
        stepId: 'step-08-storage-pv-pvc-sc',
        labId: 'k8s-lab-08-storage-pv-pvc-sc',
        labPath: '/kubernetes-fundamentals/storage-fundamentals/persistent-volume-claims/labs/k8s-lab-08-storage-pv-pvc-sc',
      },
      {
        stepId: 'step-09-probes-and-resources',
        labId: 'k8s-lab-09-probes-and-resources',
        labPath: '/kubernetes-fundamentals/pod-lifecycle/readiness-probes/labs/k8s-lab-09-probes-and-resources',
      },
      {
        stepId: 'step-10-scheduling-and-nodes',
        labId: 'k8s-lab-10-scheduling-and-nodes',
        labPath: '/kubernetes-fundamentals/scheduling/taints-and-tolerations/labs/k8s-lab-10-scheduling-and-nodes',
      },
      {
        stepId: 'step-11-rbac-and-serviceaccounts',
        labId: 'k8s-lab-11-rbac-and-serviceaccounts',
        labPath: '/kubernetes-fundamentals/identity-and-access/rbac-architecture/labs/k8s-lab-11-rbac-and-serviceaccounts',
      },
      {
        stepId: 'step-12-ingress-and-routing',
        labId: 'k8s-lab-12-ingress-and-routing',
        labPath: '/kubernetes-fundamentals/ingress-and-traffic/ingress-rules-and-path-routing/labs/k8s-lab-12-ingress-and-routing',
      },
      {
        stepId: 'step-13-troubleshooting-observability',
        labId: 'k8s-lab-13-troubleshooting-observability',
        labPath:
          '/kubernetes-fundamentals/networking-internals/network-troubleshooting-fundamentals/labs/k8s-lab-13-troubleshooting-observability',
      },
      {
        stepId: 'step-14-helm-workflows',
        labId: 'k8s-lab-14-helm-workflows',
        labPath:
          '/kubernetes-fundamentals/deployment-strategies/rolling-updates/labs/k8s-lab-14-helm-workflows',
      },
    ];

    for (let i = 0; i < 14; i++) {
      const step = allSteps[i]!;
      const expected = expectedLiveLabs[i]!;
      const resolved = resolvePathStep(step, defaultRegistry);
      expect(step.id).toBe(expected.stepId);
      expect(resolved.lab?.id).toBe(expected.labId);
      expect(resolved.lab?.type).toBe('hands-on');
      expect(resolved.labPath).toBe(expected.labPath);
      expect(resolved.plannedActivities).toEqual([]);
    }

    // Step 5 preserves Deployment Scaling Simulator via step.activityRefs alongside Lab 5
    const step5 = allSteps[4]!;
    expect(step5.activityRefs).toEqual([
      {
        kind: 'lab',
        id: 'deployment-scaling-simulator',
        title: 'Deployment Scaling Simulator',
        conceptId: 'deployment',
      },
    ]);

    // Step 8 preserves PV / PVC Binding Simulator via step.activityRefs alongside Lab 8
    const step8 = allSteps[7]!;
    expect(step8.activityRefs).toEqual([
      {
        kind: 'lab',
        id: 'pv-pvc-binder-simulator',
        title: 'PV / PVC Binding Simulator',
        conceptId: 'persistent-volume-claims',
      },
    ]);

    // Step 11 preserves RBAC Permission Simulator via step.activityRefs alongside Lab 11
    const step11 = allSteps[10]!;
    expect(step11.activityRefs).toEqual([
      {
        kind: 'lab',
        id: 'rbac-permission-simulator',
        title: 'RBAC Permission Simulator',
        conceptId: 'rbac-architecture',
      },
    ]);

    // Step 12 preserves Ingress Traffic Routing Simulator via step.activityRefs alongside Lab 12
    const step12 = allSteps[11]!;
    expect(step12.activityRefs).toEqual([
      {
        kind: 'lab',
        id: 'ingress-routing-simulator',
        title: 'Ingress Traffic Routing Simulator',
        conceptId: 'ingress-rules-and-path-routing',
      },
    ]);

    // Step 14 preserves Deployment Rollout Simulator via step.activityRefs alongside Lab 14
    const step14 = allSteps[13]!;
    expect(step14.activityRefs).toEqual([
      {
        kind: 'lab',
        id: 'deployment-rollout-simulator',
        title: 'Deployment Rollout Simulator',
        conceptId: 'rolling-updates',
      },
    ]);

    // All 14 steps have 0 planned activities across the entire track
    const totalPlanned = allSteps.reduce(
      (sum, s) => sum + resolvePathStep(s, defaultRegistry).plannedActivities.length,
      0,
    );
    expect(totalPlanned).toBe(0);
  });

  it('wires explicit step prerequisites across all 14 steps matching architectural specification', () => {
    const allSteps = kubernetesLocalLabTrack.modules.flatMap((m) => m.steps);
    const stepPrereqMap = new Map(allSteps.map((s) => [s.id, s.prerequisites ?? []]));

    expect(stepPrereqMap.get('step-01-local-env-setup')).toEqual([]);
    expect(stepPrereqMap.get('step-02-kubectl-fundamentals')).toEqual(['step-01-local-env-setup']);
    expect(stepPrereqMap.get('step-03-namespaces-and-pods')).toEqual(['step-02-kubectl-fundamentals']);
    expect(stepPrereqMap.get('step-04-yaml-manifests')).toEqual(['step-03-namespaces-and-pods']);
    expect(stepPrereqMap.get('step-05-deployments-and-replicasets')).toEqual(['step-04-yaml-manifests']);
    expect(stepPrereqMap.get('step-06-services-and-networking')).toEqual(['step-05-deployments-and-replicasets']);
    expect(stepPrereqMap.get('step-07-configmaps-and-secrets')).toEqual(['step-06-services-and-networking']);
    expect(stepPrereqMap.get('step-08-storage-pv-pvc-sc')).toEqual(['step-06-services-and-networking']);
    expect(stepPrereqMap.get('step-09-probes-and-resources')).toEqual(['step-05-deployments-and-replicasets']);
    expect(stepPrereqMap.get('step-10-scheduling-and-nodes')).toEqual(['step-05-deployments-and-replicasets']);
    expect(stepPrereqMap.get('step-11-rbac-and-serviceaccounts')).toEqual(['step-02-kubectl-fundamentals']);
    expect(stepPrereqMap.get('step-12-ingress-and-routing')).toEqual(['step-06-services-and-networking']);
    expect(stepPrereqMap.get('step-13-troubleshooting-observability')).toEqual(['step-06-services-and-networking']);
    expect(stepPrereqMap.get('step-14-helm-workflows')).toEqual(['step-05-deployments-and-replicasets']);
  });

  it('safely resolves unknown concept, lesson, and lab references without throwing', () => {
    const unknownConcept = resolvePathStep(
      { id: 'bad-1', title: 'Unknown', conceptId: 'does-not-exist' },
      defaultRegistry,
    );
    expect(unknownConcept.available).toBe(false);
    expect(unknownConcept.conceptLocation).toBeUndefined();
    expect(unknownConcept.labPath).toBeUndefined();

    const badLessonAndLab = resolvePathStep(
      {
        id: 'bad-2',
        title: 'Pod with bad refs',
        conceptId: 'pod',
        lessonId: 'nonexistent-lesson',
        labId: 'nonexistent-lab',
      },
      defaultRegistry,
    );
    expect(badLessonAndLab.conceptLocation?.path).toBe('/kubernetes-fundamentals/workloads/pod');
    expect(badLessonAndLab.lesson).toBeUndefined();
    expect(badLessonAndLab.lessonPath).toBeUndefined();
    expect(badLessonAndLab.lab).toBeUndefined();
    expect(badLessonAndLab.labPath).toBeUndefined();
  });

  it('detects duplicate path/module/step/planned IDs, unknown references, self-prerequisites, and cyclic prerequisites', () => {
    const brokenPath: LearningPath = {
      id: 'dup-path',
      title: 'Broken',
      description: 'Broken path',
      domainId: 'missing-domain',
      modules: [
        {
          id: 'mod-1',
          title: 'Mod 1',
          description: 'd',
          steps: [
            {
              id: 's1',
              title: 'Step 1',
              conceptId: 'unknown-concept',
              prerequisites: ['s1'], // self-prerequisite
              plannedActivities: [
                { id: 'p1', kind: 'local-lab', title: 'P1', summary: 's', status: 'planned' },
                { id: 'p1', kind: 'practice', title: 'P1 dup', summary: 's', status: 'planned' },
              ],
            },
            {
              id: 's1',
              title: 'Step 1 dup',
              conceptId: 'pod',
              lessonId: 'no-lesson',
              labId: 'no-lab',
              prerequisites: ['unknown-prereq-id'],
            },
            {
              id: 's2',
              title: 'Step 2',
              conceptId: 'pod',
              prerequisites: ['s3'],
            },
            {
              id: 's3',
              title: 'Step 3',
              conceptId: 'pod',
              prerequisites: ['s2'], // cyclic prerequisite
            },
          ],
        },
        { id: 'mod-1', title: 'Mod 1 dup', description: 'd', steps: [] },
      ],
    };

    const issues = validateLearningPaths([brokenPath, brokenPath], defaultRegistry);
    const codes = new Set(issues.map((i) => i.code));
    expect(codes).toContain('duplicate-path-id');
    expect(codes).toContain('unknown-domain-id');
    expect(codes).toContain('duplicate-module-id');
    expect(codes).toContain('duplicate-step-id');
    expect(codes).toContain('unknown-concept-id');
    expect(codes).toContain('unknown-lesson-id');
    expect(codes).toContain('unknown-lab-id');
    expect(codes).toContain('duplicate-planned-activity-id');
    expect(codes).toContain('self-prerequisite');
    expect(codes).toContain('unknown-prerequisite-id');
    expect(codes).toContain('cyclic-prerequisite');
  });

  it('supports isolated custom path registries', () => {
    const registry = createLearningPathRegistry([kubernetesLocalLabTrack]);
    expect(registry.findLearningPath('kubernetes-local-lab-track')).toBe(kubernetesLocalLabTrack);
    expect(registry.findLearningPath('other')).toBeUndefined();
  });

  it('validates advisory prerequisites and rejects malformed prerequisite IDs with whitespace', () => {
    const pathWithMalformedPrereq: LearningPath = {
      id: 'malformed-prereq-path',
      title: 'Malformed Prereq Path',
      description: 'd',
      domainId: 'kubernetes-fundamentals',
      prerequisites: ['advisory:Valid advisory note'],
      modules: [
        {
          id: 'mod-1',
          title: 'Mod 1',
          description: 'd',
          steps: [
            {
              id: 's1',
              title: 'Step 1',
              conceptId: 'pod',
              prerequisites: ['step-01-local-env-setup '], // Malformed trailing whitespace
            },
          ],
        },
      ],
    };

    const issues = validateLearningPaths([pathWithMalformedPrereq], defaultRegistry);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.code).toBe('unknown-prerequisite-id');
    expect(issues[0]?.id).toBe('step-01-local-env-setup ');
  });
});

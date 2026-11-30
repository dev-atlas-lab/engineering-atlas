import { describe, it, expect } from 'vitest';
import {
  createLearningPathRegistry,
  findLearningPath,
  findLearningPathsForDomain,
  kubernetesLocalLabTrack,
  learningPaths,
  resolvePathStep,
  validateLearningPaths,
} from './paths';
import { defaultRegistry } from './registry';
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

  it('organizes the pilot track into 5 ordered modules with live local labs on Steps 1–6 and planned activities on Steps 7–14', () => {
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
    ];

    for (let i = 0; i < 6; i++) {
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

    // Steps 7–14 (Modules 3–5) retain 1 planned activity each (8 total)
    let totalPlanned = 0;
    for (let i = 6; i < 14; i++) {
      const step = allSteps[i]!;
      const resolved = resolvePathStep(step, defaultRegistry);
      expect(resolved.plannedActivities, step.id).toHaveLength(1);
      for (const planned of resolved.plannedActivities) {
        expect(planned.status).toBe('planned');
      }
      totalPlanned += resolved.plannedActivities.length;
    }
    expect(totalPlanned).toBe(8);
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

  it('detects duplicate path/module/step/planned IDs and unknown domain/concept/lesson/lab references', () => {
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
  });

  it('supports isolated custom path registries', () => {
    const registry = createLearningPathRegistry([kubernetesLocalLabTrack]);
    expect(registry.findLearningPath('kubernetes-local-lab-track')).toBe(kubernetesLocalLabTrack);
    expect(registry.findLearningPath('other')).toBeUndefined();
  });
});

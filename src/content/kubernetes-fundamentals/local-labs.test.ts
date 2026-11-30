import { createElement } from 'react';
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { domains, findLabLocation, validateRegistry } from '../registry';
import { createConceptContentLoader, type LoadedConcept } from '../loaders';
import { kubernetesFundamentalsLoaders } from './domain-loaders';
import { HandsOnLabView } from '../../engines/lab/hands-on-lab-view';
import { useProgressStore } from '../../stores/progress-store';
import type { HandsOnLab, LabDefinition } from '../types';

const SLICE_D_LAB_SPECS = [
  {
    labId: 'k8s-lab-01-local-env-setup',
    conceptId: 'what-is-kubernetes',
    categoryId: 'foundations',
    labPath: '/kubernetes-fundamentals/foundations/what-is-kubernetes/labs/k8s-lab-01-local-env-setup',
  },
  {
    labId: 'k8s-lab-02-kubectl-fundamentals',
    conceptId: 'kubernetes-api-server',
    categoryId: 'architecture',
    labPath: '/kubernetes-fundamentals/architecture/kubernetes-api-server/labs/k8s-lab-02-kubectl-fundamentals',
  },
  {
    labId: 'k8s-lab-03-namespaces-and-pods',
    conceptId: 'pod',
    categoryId: 'workloads',
    namespace: 'atlas-lab-03',
    labPath: '/kubernetes-fundamentals/workloads/pod/labs/k8s-lab-03-namespaces-and-pods',
  },
  {
    labId: 'k8s-lab-04-yaml-manifests',
    conceptId: 'yaml-manifests',
    categoryId: 'configuration',
    namespace: 'atlas-lab-04',
    labPath: '/kubernetes-fundamentals/configuration/yaml-manifests/labs/k8s-lab-04-yaml-manifests',
  },
  {
    labId: 'k8s-lab-05-deployments-and-replicasets',
    conceptId: 'deployment',
    categoryId: 'workloads',
    namespace: 'atlas-lab-05',
    labPath: '/kubernetes-fundamentals/workloads/deployment/labs/k8s-lab-05-deployments-and-replicasets',
  },
  {
    labId: 'k8s-lab-06-services-and-networking',
    conceptId: 'service',
    categoryId: 'networking',
    namespace: 'atlas-lab-06',
    labPath: '/kubernetes-fundamentals/networking/service/labs/k8s-lab-06-services-and-networking',
  },
] as const;

const SLICE_F1_LAB_SPECS = [
  {
    labId: 'k8s-lab-07-configmaps-and-secrets',
    conceptId: 'configmaps',
    categoryId: 'configuration',
    namespace: 'atlas-lab-07',
    labPath: '/kubernetes-fundamentals/configuration/configmaps/labs/k8s-lab-07-configmaps-and-secrets',
  },
  {
    labId: 'k8s-lab-08-storage-pv-pvc-sc',
    conceptId: 'persistent-volume-claims',
    categoryId: 'storage-fundamentals',
    namespace: 'atlas-lab-08',
    labPath: '/kubernetes-fundamentals/storage-fundamentals/persistent-volume-claims/labs/k8s-lab-08-storage-pv-pvc-sc',
  },
  {
    labId: 'k8s-lab-09-probes-and-resources',
    conceptId: 'readiness-probes',
    categoryId: 'pod-lifecycle',
    namespace: 'atlas-lab-09',
    labPath: '/kubernetes-fundamentals/pod-lifecycle/readiness-probes/labs/k8s-lab-09-probes-and-resources',
  },
  {
    labId: 'k8s-lab-10-scheduling-and-nodes',
    conceptId: 'taints-and-tolerations',
    categoryId: 'scheduling',
    namespace: 'atlas-lab-10',
    labPath: '/kubernetes-fundamentals/scheduling/taints-and-tolerations/labs/k8s-lab-10-scheduling-and-nodes',
  },
] as const;

const SLICE_F2_LAB_SPECS = [
  {
    labId: 'k8s-lab-11-rbac-and-serviceaccounts',
    conceptId: 'rbac-architecture',
    categoryId: 'identity-and-access',
    namespace: 'atlas-lab-11',
    labPath: '/kubernetes-fundamentals/identity-and-access/rbac-architecture/labs/k8s-lab-11-rbac-and-serviceaccounts',
  },
  {
    labId: 'k8s-lab-12-ingress-and-routing',
    conceptId: 'ingress-rules-and-path-routing',
    categoryId: 'ingress-and-traffic',
    namespace: 'atlas-lab-12',
    labPath: '/kubernetes-fundamentals/ingress-and-traffic/ingress-rules-and-path-routing/labs/k8s-lab-12-ingress-and-routing',
  },
] as const;

const SLICE_F3_LAB_SPECS = [
  {
    labId: 'k8s-lab-13-troubleshooting-observability',
    conceptId: 'network-troubleshooting-fundamentals',
    categoryId: 'networking-internals',
    namespace: 'atlas-lab-13',
    labPath: '/kubernetes-fundamentals/networking-internals/network-troubleshooting-fundamentals/labs/k8s-lab-13-troubleshooting-observability',
  },
  {
    labId: 'k8s-lab-14-helm-workflows',
    conceptId: 'rolling-updates',
    categoryId: 'deployment-strategies',
    namespace: 'atlas-lab-14',
    labPath: '/kubernetes-fundamentals/deployment-strategies/rolling-updates/labs/k8s-lab-14-helm-workflows',
  },
] as const;

const ALL_LOCAL_LAB_SPECS = [
  ...SLICE_D_LAB_SPECS,
  ...SLICE_F1_LAB_SPECS,
  ...SLICE_F2_LAB_SPECS,
  ...SLICE_F3_LAB_SPECS,
];

function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap((v) => collectStrings(v));
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap((v) => collectStrings(v));
  }
  return [];
}

describe('Kubernetes Local Labs 1–14 (Slices D, F1, F2 & F3 — Modules 1–5)', () => {
  const loadedByConceptId = new Map<string, LoadedConcept>();
  const labDefById = new Map<string, LabDefinition>();
  const handsOnById = new Map<string, HandsOnLab>();

  beforeAll(async () => {
    const loader = createConceptContentLoader(kubernetesFundamentalsLoaders);
    for (const spec of ALL_LOCAL_LAB_SPECS) {
      const loaded = await loader.load(spec.conceptId);
      loadedByConceptId.set(spec.conceptId, loaded);
      const labDef = loaded.labs.find((l) => l.id === spec.labId);
      expect(labDef, `Missing loaded lab ${spec.labId} on ${spec.conceptId}`).toBeDefined();
      labDefById.set(spec.labId, labDef!);
      handsOnById.set(spec.labId, labDef!.content as HandsOnLab);
    }
  });

  beforeEach(() => {
    useProgressStore.setState({
      loaded: true,
      completedLessons: {},
      knowledgeCheckResults: {},
      labs: {},
    });
  });

  it('AC-1: resolves all 14 local lab IDs via findLabLocation with type hands-on and zero registry validation issues', () => {
    expect(validateRegistry(domains)).toEqual([]);

    for (const spec of ALL_LOCAL_LAB_SPECS) {
      const loc = findLabLocation(spec.labId);
      expect(loc, `findLabLocation(${spec.labId})`).toBeDefined();
      expect(loc?.domain.id).toBe('kubernetes-fundamentals');
      expect(loc?.category.id).toBe(spec.categoryId);
      expect(loc?.concept.id).toBe(spec.conceptId);
      expect(loc?.lab.type).toBe('hands-on');
      expect(loc?.labPath).toBe(spec.labPath);
    }
  });

  it('AC-2: loads the 14 concepts via kubernetesFundamentalsLoaders and assembles labs in metadata order', () => {
    expect(loadedByConceptId.size).toBe(14);

    const deploymentConcept = loadedByConceptId.get('deployment')!;
    expect(deploymentConcept.labs.map((l) => l.id)).toEqual([
      'deployment-scaling-simulator',
      'k8s-lab-05-deployments-and-replicasets',
    ]);
    expect(deploymentConcept.simulations['deployment-scaling-simulator']).toBeDefined();

    const pvcConcept = loadedByConceptId.get('persistent-volume-claims')!;
    expect(pvcConcept.labs.map((l) => l.id)).toEqual([
      'pv-pvc-binder-simulator',
      'k8s-lab-08-storage-pv-pvc-sc',
    ]);
    expect(pvcConcept.simulations['pv-pvc-binder-simulator']).toBeDefined();

    const rbacConcept = loadedByConceptId.get('rbac-architecture')!;
    expect(rbacConcept.labs.map((l) => l.id)).toEqual([
      'rbac-permission-simulator',
      'k8s-lab-11-rbac-and-serviceaccounts',
    ]);
    expect(rbacConcept.simulations['rbac-permission-simulator']).toBeDefined();

    const ingressConcept = loadedByConceptId.get('ingress-rules-and-path-routing')!;
    expect(ingressConcept.labs.map((l) => l.id)).toEqual([
      'ingress-routing-simulator',
      'k8s-lab-12-ingress-and-routing',
    ]);
    expect(ingressConcept.simulations['ingress-routing-simulator']).toBeDefined();

    const troubleshootingConcept = loadedByConceptId.get('network-troubleshooting-fundamentals')!;
    expect(troubleshootingConcept.labs.map((l) => l.id)).toEqual([
      'k8s-lab-13-troubleshooting-observability',
    ]);

    const rollingUpdatesConcept = loadedByConceptId.get('rolling-updates')!;
    expect(rollingUpdatesConcept.labs.map((l) => l.id)).toEqual([
      'deployment-rollout-simulator',
      'k8s-lab-14-helm-workflows',
    ]);
    expect(rollingUpdatesConcept.simulations['deployment-rollout-simulator']).toBeDefined();
  });

  it('AC-3: every lab satisfies structural completeness (tasks, commands, outputs, hints, checklists, verification, troubleshooting, cleanup, environment)', () => {
    for (const spec of ALL_LOCAL_LAB_SPECS) {
      const lab = labDefById.get(spec.labId)!;
      const content = handsOnById.get(spec.labId)!;

      expect(lab.learningObjectives.length, `${spec.labId} learningObjectives`).toBeGreaterThan(0);
      expect(lab.prerequisites.length, `${spec.labId} prerequisites`).toBeGreaterThan(0);
      expect(content.environment.length, `${spec.labId} environment`).toBeGreaterThan(0);

      for (const env of content.environment) {
        expect(env.verifyCommand.trim().length, `${spec.labId}:${env.tool} verifyCommand`).toBeGreaterThan(0);
        expect(env.installUrl.startsWith('https://'), `${spec.labId}:${env.tool} installUrl`).toBe(true);
      }

      expect(content.tasks.length, `${spec.labId} tasks.length`).toBeGreaterThanOrEqual(3);

      let totalVerificationCommands = 0;
      for (const task of content.tasks) {
        expect(task.instructions.trim().length, `${spec.labId}:${task.id} instructions`).toBeGreaterThan(0);
        expect((task.commands ?? []).length, `${spec.labId}:${task.id} commands`).toBeGreaterThanOrEqual(1);

        let hasExpectedOutput = Boolean(task.expectedOutput && task.expectedOutput.trim().length > 0);
        for (const cmd of task.commands ?? []) {
          expect(cmd.description.trim().length, `${spec.labId}:${task.id} cmd.description`).toBeGreaterThan(0);
          expect(cmd.command.trim().length, `${spec.labId}:${task.id} cmd.command`).toBeGreaterThan(0);
          if (cmd.expectedOutput && cmd.expectedOutput.trim().length > 0) {
            hasExpectedOutput = true;
          }
        }
        expect(hasExpectedOutput, `${spec.labId}:${task.id} expectedOutput`).toBe(true);
        expect(task.hints.length, `${spec.labId}:${task.id} hints`).toBeGreaterThanOrEqual(1);
        expect(
          task.validationChecklist.length,
          `${spec.labId}:${task.id} validationChecklist`,
        ).toBeGreaterThanOrEqual(1);

        totalVerificationCommands += (task.verificationCommands ?? []).length;
      }

      expect(totalVerificationCommands, `${spec.labId} verificationCommands`).toBeGreaterThanOrEqual(1);
      expect(
        (content.troubleshooting ?? []).length,
        `${spec.labId} troubleshooting`,
      ).toBeGreaterThanOrEqual(2);
      expect((content.cleanupSteps ?? []).length, `${spec.labId} cleanupSteps`).toBeGreaterThan(0);
    }
  });

  it('AC-4: Labs 3–14 cleanup deletes their dedicated namespace with destructive: true, Lab 1 deletes the kind cluster, and Lab 10 cleans up node taints, labels, and cordon state', () => {
    const lab1 = handsOnById.get('k8s-lab-01-local-env-setup')!;
    const lab1DestructiveDelete = (lab1.cleanupSteps ?? []).find(
      (step) => step.command.includes('kind delete cluster --name atlas-lab') && step.destructive === true,
    );
    expect(lab1DestructiveDelete, 'Lab 1 destructive kind delete cluster').toBeDefined();

    for (const spec of ALL_LOCAL_LAB_SPECS) {
      if (!('namespace' in spec)) continue;
      const content = handsOnById.get(spec.labId)!;
      const nsDelete = (content.cleanupSteps ?? []).find(
        (step) =>
          step.command.includes(`kubectl delete namespace ${spec.namespace}`) && step.destructive === true,
      );
      expect(nsDelete, `${spec.labId} destructive delete namespace ${spec.namespace}`).toBeDefined();
    }

    // Lab 10 explicit node cleanup verification
    const lab10 = handsOnById.get('k8s-lab-10-scheduling-and-nodes')!;
    const untaintStep = (lab10.cleanupSteps ?? []).find((s) => s.command.includes('taint nodes atlas-lab-worker2 maintenance-'));
    const unlabelStep = (lab10.cleanupSteps ?? []).find((s) => s.command.includes('label nodes atlas-lab-worker workload-'));
    const uncordonStep = (lab10.cleanupSteps ?? []).find((s) => s.command.includes('uncordon atlas-lab-worker'));
    expect(untaintStep, 'Lab 10 untaint node cleanup').toBeDefined();
    expect(unlabelStep, 'Lab 10 unlabel node cleanup').toBeDefined();
    expect(uncordonStep, 'Lab 10 uncordon node cleanup').toBeDefined();
  });

  it('AC-5: every image reference in starterFiles and codeBlocks has an explicit version tag (no :latest) and Labs 3–14 starter manifests use their dedicated atlas-lab-0N/10..14 namespace', () => {
    for (const spec of ALL_LOCAL_LAB_SPECS) {
      const content = handsOnById.get(spec.labId)!;
      const allStarterFiles = [
        ...(content.starterFiles ?? []),
        ...content.tasks.flatMap((t) => t.starterFiles ?? []),
      ];
      const allCodeSnippets = [
        ...allStarterFiles.map((f) => ({ label: f.filename, text: f.content })),
        ...content.tasks.flatMap((t) =>
          (t.codeBlocks ?? []).map((cb, idx) => ({ label: `${t.id}:codeBlock[${idx}]`, text: cb.code })),
        ),
      ];

      for (const snippet of allCodeSnippets) {
        const imageLines = snippet.text
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => /^-\s*image:\s*|^\s*image:\s*/.test(line));

        for (const line of imageLines) {
          const match = line.match(/image:\s*['"]?([^\s'"]+)['"]?/);
          expect(match, `${spec.labId}:${snippet.label} image line "${line}"`).not.toBeNull();
          const imageRef = match![1]!;
          expect(imageRef.includes(':'), `${spec.labId}:${snippet.label} image "${imageRef}" must have a tag`).toBe(
            true,
          );
          expect(
            imageRef.endsWith(':latest'),
            `${spec.labId}:${snippet.label} image "${imageRef}" must not use :latest`,
          ).toBe(false);
        }
      }

      if ('namespace' in spec) {
        expect(allStarterFiles.length, `${spec.labId} should have starterFiles`).toBeGreaterThan(0);
        for (const file of allStarterFiles) {
          expect(
            file.content.includes(`namespace: ${spec.namespace}`) ||
              file.content.includes(`name: ${spec.namespace}`),
            `${spec.labId}:${file.filename} must target namespace ${spec.namespace}`,
          ).toBe(true);
        }
      }
    }
  });

  it('AC-6: Labs 2–14 verify kubectl config current-context and Lab 1 kind-cluster.yaml defines 1 control-plane, 2 workers, and extraPortMappings for 80, 443, and 30080', () => {
    const lab1 = handsOnById.get('k8s-lab-01-local-env-setup')!;
    const kindConfig = (lab1.starterFiles ?? []).find((f) => f.filename === 'kind-cluster.yaml');
    expect(kindConfig, 'Lab 1 kind-cluster.yaml').toBeDefined();
    const yaml = kindConfig!.content;

    const controlPlaneMatches = yaml.match(/role:\s*control-plane/g) ?? [];
    const workerMatches = yaml.match(/role:\s*worker/g) ?? [];
    expect(controlPlaneMatches).toHaveLength(1);
    expect(workerMatches).toHaveLength(2);
    expect(yaml).toMatch(/containerPort:\s*80\b/);
    expect(yaml).toMatch(/containerPort:\s*443\b/);
    expect(yaml).toMatch(/containerPort:\s*30080\b/);

    for (const spec of ALL_LOCAL_LAB_SPECS.slice(1)) {
      const content = handsOnById.get(spec.labId)!;
      const allCommands = [
        ...content.environment.map((e) => e.verifyCommand),
        ...content.tasks.flatMap((t) => [
          ...(t.commands ?? []).map((c) => c.command),
          ...(t.verificationCommands ?? []).map((c) => c.command),
        ]),
      ];
      expect(
        allCommands.some((cmd) => cmd.includes('kubectl config current-context')),
        `${spec.labId} must include kubectl config current-context`,
      ).toBe(true);
    }
  });

  it('AC-7: every command using bash-specific syntax (grep, $(, <<, export , rm ) sets platform: bash and provides a PowerShell variant', () => {
    const bashSpecificPattern = /\bgrep\b|\$\(|<<|\bexport\s+|(?:^|[;&|]\s*)rm\s+/;

    for (const spec of ALL_LOCAL_LAB_SPECS) {
      const content = handsOnById.get(spec.labId)!;
      const allCommandBlocks = content.tasks.flatMap((t) => [
        ...(t.commands ?? []),
        ...(t.verificationCommands ?? []),
      ]);

      for (const cmd of allCommandBlocks) {
        if (bashSpecificPattern.test(cmd.command)) {
          expect(cmd.platform, `${spec.labId} "${cmd.description}" platform`).toBe('bash');
          expect(
            cmd.platformVariants?.powershell?.trim().length ?? 0,
            `${spec.labId} "${cmd.description}" platformVariants.powershell`,
          ).toBeGreaterThan(0);
        }
      }
    }
  });

  it('AC-8 (NFR-6): enforces unique React list keys within each lab', () => {
    for (const spec of ALL_LOCAL_LAB_SPECS) {
      const lab = labDefById.get(spec.labId)!;
      const content = handsOnById.get(spec.labId)!;

      const prereqLabels = lab.prerequisites.map((p) => p.label);
      expect(new Set(prereqLabels).size, `${spec.labId} prereq.label`).toBe(prereqLabels.length);

      const envTools = content.environment.map((e) => e.tool);
      expect(new Set(envTools).size, `${spec.labId} env.tool`).toBe(envTools.length);

      const starterFilenames = (content.starterFiles ?? []).map((f) => f.filename);
      expect(new Set(starterFilenames).size, `${spec.labId} file.filename`).toBe(starterFilenames.length);

      const taskIds = content.tasks.map((t) => t.id);
      expect(new Set(taskIds).size, `${spec.labId} task.id`).toBe(taskIds.length);

      const troubleshootingIds = (content.troubleshooting ?? []).map((tr) => tr.id);
      expect(new Set(troubleshootingIds).size, `${spec.labId} troubleshooting.id`).toBe(
        troubleshootingIds.length,
      );

      for (const task of content.tasks) {
        expect(
          new Set(task.validationChecklist).size,
          `${spec.labId}:${task.id} validationChecklist`,
        ).toBe(task.validationChecklist.length);

        const cmdKeys = (task.commands ?? []).map((c) => `${c.description}::${c.command}`);
        expect(new Set(cmdKeys).size, `${spec.labId}:${task.id} cmd keys`).toBe(cmdKeys.length);

        const verifyKeys = (task.verificationCommands ?? []).map((c) => `${c.description}::${c.command}`);
        expect(new Set(verifyKeys).size, `${spec.labId}:${task.id} verify cmd keys`).toBe(verifyKeys.length);
      }
    }
  });

  it('AC-9 (NFR-1 honesty): no authored string in the 14 lab bodies claims automatic verification or grading', () => {
    const forbiddenPattern = /\bverified\b|automatically (checked|verified)|\bpassed\b/i;
    const allowedNegationPattern = /not automatically (checked|verified)/i;

    for (const spec of ALL_LOCAL_LAB_SPECS) {
      const lab = labDefById.get(spec.labId)!;
      const allStrings = collectStrings(lab);

      for (const str of allStrings) {
        const sanitized = str.replace(allowedNegationPattern, '');
        expect(
          forbiddenPattern.test(sanitized),
          `${spec.labId} contains forbidden verification claim in: "${str}"`,
        ).toBe(false);
      }
    }
  });

  it('AC-11: renders Lab 3 (k8s-lab-03-namespaces-and-pods) with HandsOnLabView and transitions not-started -> in-progress -> self-completed', async () => {
    const user = userEvent.setup();
    const lab3 = labDefById.get('k8s-lab-03-namespaces-and-pods')!;
    const content3 = handsOnById.get('k8s-lab-03-namespaces-and-pods')!;

    const { container } = render(createElement(HandsOnLabView, { lab: lab3, content: content3 }));

    expect(screen.getByText(/Self-reported — not automatically verified/)).toBeInTheDocument();

    const starterSection = screen.getByRole('region', { name: 'Starter files' });
    expect(within(starterSection).getByText('nginx-pod.yaml')).toBeInTheDocument();
    expect(within(starterSection).getByText('sidecar-pod.yaml')).toBeInTheDocument();

    const statusBadge = () => container.querySelector('[data-lab-status]');
    expect(statusBadge()).toHaveAttribute('data-lab-status', 'not-started');

    const completeCheckboxes = screen.getAllByLabelText('Mark task complete (self-reported)');
    expect(completeCheckboxes.length).toBe(content3.tasks.length);

    // Completing 1 task transitions to in-progress
    await user.click(completeCheckboxes[0]!);
    expect(statusBadge()).toHaveAttribute('data-lab-status', 'in-progress');
    expect(useProgressStore.getState().labs[lab3.id]?.status).toBe('in-progress');

    // Completing all remaining tasks transitions to self-completed
    for (let i = 1; i < completeCheckboxes.length; i++) {
      await user.click(completeCheckboxes[i]!);
    }
    expect(statusBadge()).toHaveAttribute('data-lab-status', 'self-completed');
    expect(useProgressStore.getState().labs[lab3.id]?.status).toBe('self-completed');
  });

  it('AC-13: satisfies S-1..S-5 and S-7..S-14 content invariants across Labs 1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, and 14', () => {
    // S-1: Lab 5 uses kubernetes.io/change-cause annotation instead of deprecated --record flag in commands
    const lab5 = handsOnById.get('k8s-lab-05-deployments-and-replicasets')!;
    const lab5Strings = collectStrings(labDefById.get('k8s-lab-05-deployments-and-replicasets')).join('\n');
    expect(lab5Strings).toContain('kubernetes.io/change-cause');
    const lab5Commands = lab5.tasks.flatMap((t) => [
      ...(t.commands ?? []).map((c) => c.command),
      ...(t.verificationCommands ?? []).map((c) => c.command),
    ]);
    for (const cmd of lab5Commands) {
      expect(cmd).not.toContain('--record');
    }

    // S-2: Lab 4 fixed-app.yaml uses a Deployment
    const lab4 = handsOnById.get('k8s-lab-04-yaml-manifests')!;
    const fixedApp = (lab4.starterFiles ?? []).find((f) => f.filename === 'fixed-app.yaml');
    expect(fixedApp, 'Lab 4 fixed-app.yaml').toBeDefined();
    expect(fixedApp!.content).toMatch(/kind:\s*Deployment\b/);

    // S-3 & S-4: Lab 6 includes NodePort 30080 and mentions probabilistic load balancing
    const lab6Strings = collectStrings(labDefById.get('k8s-lab-06-services-and-networking')).join('\n');
    expect(lab6Strings).toContain('30080');
    expect(lab6Strings).toMatch(/probabilistic/i);

    // S-5: Lab 1 mentions version skew
    const lab1Strings = collectStrings(labDefById.get('k8s-lab-01-local-env-setup')).join('\n');
    expect(lab1Strings).toMatch(/version skew|\+-1|±1/i);

    // S-7: Lab 7 tests live volume update vs static env vars, and uses dedicated atlas-lab-07
    const lab7Strings = collectStrings(labDefById.get('k8s-lab-07-configmaps-and-secrets')).join('\n');
    expect(lab7Strings).toContain('atlas-lab-07');
    expect(lab7Strings).toMatch(/volume/i);
    expect(lab7Strings).toMatch(/env/i);

    // S-8: Lab 8 tests WaitForFirstConsumer, verifies data survives pod recreation, and preserves pv-pvc-binder-simulator
    const lab8Strings = collectStrings(labDefById.get('k8s-lab-08-storage-pv-pvc-sc')).join('\n');
    expect(lab8Strings).toContain('WaitForFirstConsumer');
    expect(lab8Strings).toContain('atlas-lab-08');

    // S-9: Lab 9 tests readiness vs liveness decoupling, QoS classes, and OOMKilled exit code 137
    const lab9Strings = collectStrings(labDefById.get('k8s-lab-09-probes-and-resources')).join('\n');
    expect(lab9Strings).toContain('137');
    expect(lab9Strings).toContain('OOMKilled');
    expect(lab9Strings).toContain('Guaranteed');
    expect(lab9Strings).toContain('Burstable');
    expect(lab9Strings).toContain('BestEffort');

    // S-10: Lab 10 tests node placement, taints/tolerations, cordon, and complete node cleanup
    const lab10Strings = collectStrings(labDefById.get('k8s-lab-10-scheduling-and-nodes')).join('\n');
    expect(lab10Strings).toContain('NoSchedule');
    expect(lab10Strings).toContain('cordon');
    expect(lab10Strings).toContain('uncordon');

    // S-11: Lab 11 tests least-privilege RBAC, kubectl auth can-i, in-cluster token inspection, and 403 Forbidden
    const lab11Strings = collectStrings(labDefById.get('k8s-lab-11-rbac-and-serviceaccounts')).join('\n');
    expect(lab11Strings).toContain('auth can-i');
    expect(lab11Strings).toContain('pod-reader');
    expect(lab11Strings).toContain('403');
    expect(lab11Strings).toContain('atlas-lab-11');

    // S-12: Lab 12 tests Ingress controller, host and path routing, and diagnoses 404 vs 503
    const lab12Strings = collectStrings(labDefById.get('k8s-lab-12-ingress-and-routing')).join('\n');
    expect(lab12Strings).toContain('ingress-nginx');
    expect(lab12Strings).toContain('atlas.local');
    expect(lab12Strings).toContain('/web');
    expect(lab12Strings).toContain('/api');
    expect(lab12Strings).toContain('404');
    expect(lab12Strings).toContain('503');
    expect(lab12Strings).toContain('atlas-lab-12');

    // S-13: Lab 13 tests 4 distinct faults (ImagePullBackOff, CrashLoopBackOff, CreateContainerConfigError, broken-svc), --previous logs, and atlas-lab-13
    const lab13Strings = collectStrings(labDefById.get('k8s-lab-13-troubleshooting-observability')).join('\n');
    expect(lab13Strings).toContain('ImagePullBackOff');
    expect(lab13Strings).toContain('CrashLoopBackOff');
    expect(lab13Strings).toContain('CreateContainerConfigError');
    expect(lab13Strings).toContain('broken-svc');
    expect(lab13Strings).toContain('--previous');
    expect(lab13Strings).toContain('atlas-lab-13');

    // S-14: Lab 14 tests local chart, helm template, helm upgrade --install, helm history, helm rollback, and atlas-lab-14
    const lab14Strings = collectStrings(labDefById.get('k8s-lab-14-helm-workflows')).join('\n');
    expect(lab14Strings).toContain('atlas-demo');
    expect(lab14Strings).toContain('helm template');
    expect(lab14Strings).toContain('upgrade --install');
    expect(lab14Strings).toContain('helm history');
    expect(lab14Strings).toContain('helm rollback');
    expect(lab14Strings).toContain('atlas-lab-14');
  });
});

import { describe, it, expect, beforeAll } from 'vitest';
import { networkingFundamentals } from './index';
import {
  defaultRegistry,
  domains,
  findCategory,
  findConcept,
  findConceptById,
  findDomain,
  findLabLocation,
  findLessonMeta,
  validateActivityRefs,
  validateRegistry,
} from '../registry';
import { conceptLoaders, createConceptContentLoader, type LoadedConcept } from '../loaders';
import { practiceLoaders, practiceRegistry } from '../practice-loaders';
import { providers } from '../providers';
import type {
  ChallengeLab,
  ConceptMeta,
  HandsOnLab,
  LabDefinition,
  Lesson,
  SimulationLab,
} from '../types';
import { validateSceneVisuals } from '../../engines/visualization/visual-resolver';

const validStatuses = ['available', 'in-development', 'coming-soon'];

const EXPECTED_CATEGORY_IDS = [
  'understanding-computer-networks',
  'network-addressing',
  'how-devices-communicate',
  'osi-and-tcp-ip-models',
  'transport-layer-tcp-udp',
  'application-networking',
  'network-security-fundamentals',
  'network-troubleshooting',
  'cloud-networking-fundamentals',
  'container-and-kubernetes-networking',
];

const EXPECTED_CONCEPT_IDS = [
  'network-foundations-and-models',
  'network-topologies-and-performance',
  'mac-ipv4-and-ipv6-addressing',
  'subnets-cidr-and-gateways',
  'ethernet-switches-and-arp',
  'routers-forwarding-and-hop-by-hop-delivery',
  'why-layered-network-models-exist',
  'osi-seven-layers-deep-dive',
  'encapsulation-and-decapsulation',
  'http-https-request-packet-journey',
  'osi-troubleshooting-mental-model',
  'ports-sockets-and-udp',
  'tcp-connections-and-reliability',
  'dns-and-dhcp-fundamentals',
  'http-https-tls-and-websockets',
  'proxies-load-balancers-and-cdns',
  'firewalls-stateful-filtering-and-nacls',
  'nat-pat-and-network-segmentation',
  'network-diagnostic-toolkit',
  'diagnosing-real-world-network-failures',
  'cloud-vnets-vpcs-subnets-and-routing',
  'cloud-connectivity-security-and-reference-architectures',
  'docker-and-container-networking',
  'kubernetes-networking-bridge',
];

const ACTIVE_CONCEPTS = [...EXPECTED_CONCEPT_IDS];

const allConcepts: ConceptMeta[] = networkingFundamentals.categories.flatMap((c) => c.concepts);
const authoredConcepts = allConcepts.filter((c) => (c.lessons?.length ?? 0) > 0);

describe('Networking Fundamentals metadata index — structure & invariants', () => {
  it('has exactly 10 categories in progressive curriculum order', () => {
    expect(networkingFundamentals.categories).toHaveLength(10);
    expect(networkingFundamentals.categories.map((c) => c.id)).toEqual(EXPECTED_CATEGORY_IDS);
  });

  it('keeps all 24 concept IDs unchanged and in exact progressive order', () => {
    expect(allConcepts).toHaveLength(24);
    expect(allConcepts.map((c) => c.id)).toEqual(EXPECTED_CONCEPT_IDS);
  });

  it('every category has at least one concept and non-empty metadata', () => {
    for (const category of networkingFundamentals.categories) {
      expect(category.title.length, category.id).toBeGreaterThan(0);
      expect(category.description.length, category.id).toBeGreaterThan(0);
      expect(category.concepts.length, category.id).toBeGreaterThan(0);
    }
  });

  it('every concept has a valid status, non-empty description, learning objectives, and lessons', () => {
    for (const concept of allConcepts) {
      expect(validStatuses).toContain(concept.status);
      expect({ id: concept.id, status: concept.status }).toEqual({
        id: concept.id,
        status: ACTIVE_CONCEPTS.includes(concept.id) ? 'available' : 'coming-soon',
      });
      expect(concept.description.length, concept.id).toBeGreaterThan(0);
      expect(concept.learningObjectives?.length, concept.id).toBeGreaterThan(0);
      expect(concept.lessons?.length, concept.id).toBeGreaterThan(0);
    }
  });

  it('category, concept, lesson, and lab IDs are unique within the domain and across all domains', () => {
    const categoryIds = networkingFundamentals.categories.map((c) => c.id);
    expect(new Set(categoryIds).size).toBe(categoryIds.length);

    const conceptIds = allConcepts.map((c) => c.id);
    expect(new Set(conceptIds).size).toBe(conceptIds.length);

    const lessonIds = authoredConcepts.flatMap((c) => (c.lessons ?? []).map((l) => l.id));
    const labIds = authoredConcepts.flatMap((c) => (c.labs ?? []).map((l) => l.id));
    expect(lessonIds.filter((id, i) => lessonIds.indexOf(id) !== i)).toEqual([]);
    expect(labIds.filter((id, i) => labIds.indexOf(id) !== i)).toEqual([]);
    expect(labIds.filter((id) => lessonIds.includes(id))).toEqual([]);

    expect(validateRegistry(domains)).toEqual([]);
  });

  it('every provider lesson in the outline names a registered provider', () => {
    const providerIds = new Set(providers.map((p) => p.id));
    for (const lesson of authoredConcepts
      .flatMap((c) => c.lessons ?? [])
      .filter((l) => l.kind === 'provider')) {
      expect(providerIds.has(lesson.providerId!), lesson.id).toBe(true);
    }
  });

  it('intra-domain prerequisites resolve within Networking Fundamentals and form a strict DAG (acyclic)', () => {
    const domainIds = new Set(allConcepts.map((c) => c.id));
    const prereqMap = new Map<string, string[]>();

    for (const concept of allConcepts) {
      const prereqs = concept.prerequisites ?? [];
      for (const prereqId of prereqs) {
        expect(domainIds.has(prereqId), `${concept.id} -> ${prereqId}`).toBe(true);
        expect(prereqId, `self-prerequisite on ${concept.id}`).not.toBe(concept.id);
      }
      prereqMap.set(concept.id, [...prereqs]);
    }

    const visited = new Set<string>();
    const inStack = new Set<string>();

    function hasCycle(nodeId: string): boolean {
      visited.add(nodeId);
      inStack.add(nodeId);
      for (const next of prereqMap.get(nodeId) ?? []) {
        if (!visited.has(next)) {
          if (hasCycle(next)) return true;
        } else if (inStack.has(next)) {
          return true;
        }
      }
      inStack.delete(nodeId);
      return false;
    }

    for (const concept of allConcepts) {
      if (!visited.has(concept.id)) {
        expect(hasCycle(concept.id), `cycle involving ${concept.id}`).toBe(false);
      }
    }
  });

  it('every relatedConcepts ID resolves globally across the content registry (including Cloud & Kubernetes cross-links)', () => {
    for (const concept of allConcepts) {
      for (const relatedId of concept.relatedConcepts ?? []) {
        expect(findConceptById(relatedId), `${concept.id} -> ${relatedId}`).toBeDefined();
      }
    }
  });
});

describe('Networking Fundamentals metadata/content boundary (ADR-007)', () => {
  const eagerSources = import.meta.glob<string>(
    ['./domain.ts', './index.ts', './*/index.ts', './*/meta.ts'],
    {
      query: '?raw',
      import: 'default',
      eager: true,
    },
  );

  it('domain.ts, index.ts, ./<category>/index.ts, and ./<category>/meta.ts never import concept bodies or simulations', () => {
    expect(Object.keys(eagerSources)).toHaveLength(22);
    const allowed =
      /^(\.\.\/types|\.\.\/\.\.\/types|\.\/domain|\.\/meta|\.\/(understanding-computer-networks|network-addressing|how-devices-communicate|osi-and-tcp-ip-models|transport-layer-tcp-udp|application-networking|network-security-fundamentals|network-troubleshooting|cloud-networking-fundamentals|container-and-kubernetes-networking))$/;
    const offenders: string[] = [];
    for (const [file, source] of Object.entries(eagerSources)) {
      for (const [, specifier] of source.matchAll(/from '([^']+)'/g)) {
        if (!allowed.test(specifier!)) {
          offenders.push(`${file} -> ${specifier}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('registers a lazy loader for every Networking Fundamentals concept', () => {
    for (const concept of authoredConcepts) {
      expect(conceptLoaders[concept.id], `missing loader for ${concept.id}`).toBeDefined();
    }
  });
});

describe('Networking Fundamentals registry lookup resolution', () => {
  it('resolves domain, categories, concepts, lessons, and labs via shared registry', () => {
    expect(findDomain('networking-fundamentals')).toBe(networkingFundamentals);
    expect(
      findCategory('networking-fundamentals', 'osi-and-tcp-ip-models')?.title,
    ).toBe('OSI Model and TCP/IP Model');
    const capstoneConcept = findConcept(
      'networking-fundamentals',
      'network-troubleshooting',
      'diagnosing-real-world-network-failures',
    );
    expect(capstoneConcept?.title).toBe('Diagnosing Real-World Network Failures');
    expect(
      findLessonMeta(capstoneConcept!, 'net-diagnosing-real-world-network-failures')?.title,
    ).toBe('Diagnosing DNS, Routing, Firewall, and Transport Failures');
    expect(findLabLocation('net-lab-capstone-failed-api-request')?.labPath).toBe(
      '/networking-fundamentals/network-troubleshooting/diagnosing-real-world-network-failures/labs/net-lab-capstone-failed-api-request',
    );
  });
});

describe('Networking Fundamentals loaded content schema validation', () => {
  let loaded: LoadedConcept[] = [];
  let allLessons: Lesson[] = [];
  let allLabs: LabDefinition[] = [];

  beforeAll(async () => {
    const loader = createConceptContentLoader(conceptLoaders);
    loaded = await Promise.all(authoredConcepts.map((c) => loader.load(c.id)));
    allLessons = loaded.flatMap((c) => c.lessons);
    allLabs = loaded.flatMap((c) => c.labs);
  });

  it('every concept loads with lessons and labs matching metadata order and identity', () => {
    expect(loaded).toHaveLength(24);
    for (const concept of loaded) {
      const meta = findConceptById(concept.conceptId)!;
      expect(concept.lessons.map((l) => l.id)).toEqual((meta.lessons ?? []).map((l) => l.id));
      expect(concept.labs.map((l) => l.id)).toEqual((meta.labs ?? []).map((l) => l.id));
      concept.lessons.forEach((lesson, i) => {
        expect({ id: lesson.id, title: lesson.title, kind: lesson.kind }).toEqual({
          id: meta.lessons![i]!.id,
          title: meta.lessons![i]!.title,
          kind: meta.lessons![i]!.kind,
        });
      });
    }
  });

  it('delivers 9 simulation labs, 5 local hands-on labs, and 1 capstone challenge lab', () => {
    expect(allLabs.filter((l) => l.type === 'simulation')).toHaveLength(9);
    expect(allLabs.filter((l) => l.type === 'hands-on')).toHaveLength(5);
    expect(allLabs.filter((l) => l.type === 'challenge')).toHaveLength(1);
    expect(allLabs.find((l) => l.type === 'challenge')?.id).toBe(
      'net-lab-capstone-failed-api-request',
    );
  });

  it('every lesson has non-empty learningObjectives, sections, blocks, and valid activityRefs', async () => {
    for (const lesson of allLessons) {
      expect(lesson.learningObjectives.length, lesson.id).toBeGreaterThan(0);
      expect(lesson.sections.length, lesson.id).toBeGreaterThan(0);
      for (const section of lesson.sections) {
        expect(section.blocks.length, `${lesson.id}:${section.heading}`).toBeGreaterThan(0);
      }
      if (lesson.activityRefs) {
        expect(validateActivityRefs(lesson.activityRefs, defaultRegistry), lesson.id).toEqual([]);
        for (const ref of lesson.activityRefs) {
          if (ref.kind === 'practice') {
            expect(practiceLoaders[ref.id], `${lesson.id} -> ${ref.id}`).toBeDefined();
            const exercise = await practiceRegistry.load(ref.id);
            expect(exercise, `${lesson.id} -> ${ref.id}`).toBeDefined();
            expect(exercise?.id).toBe(ref.id);
          }
        }
      }
    }
  });

  it('every knowledge check question has valid correct-option counts and non-empty explanations', () => {
    for (const lesson of allLessons) {
      for (const question of lesson.knowledgeCheck ?? []) {
        const correctCount = question.options.filter((o) => o.correct).length;
        if (question.type === 'multi-select') {
          expect(correctCount, question.id).toBeGreaterThan(0);
        } else {
          expect(correctCount, question.id).toBe(1);
        }
        for (const option of question.options) {
          expect(option.explanation.length, `${question.id}:${option.id}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('knowledge checks balance option positions, unique option IDs, and answer-length distribution', () => {
    const positionCounts = new Map<number, number>([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ]);
    let singleCorrectTotal = 0;
    let correctIsLongest = 0;

    for (const lesson of allLessons) {
      for (const question of lesson.knowledgeCheck ?? []) {
        const optionIds = question.options.map((o) => o.id);
        expect(new Set(optionIds).size, `${question.id}: duplicate option IDs`).toBe(
          optionIds.length,
        );

        if (question.type === 'multi-select') continue;

        singleCorrectTotal += 1;
        const correctIdx = question.options.findIndex((o) => o.correct);
        expect(correctIdx, question.id).toBeGreaterThanOrEqual(0);
        positionCounts.set(correctIdx, (positionCounts.get(correctIdx) ?? 0) + 1);

        const correctLen = question.options[correctIdx]!.label.length;
        const maxDistractorLen = Math.max(
          ...question.options.filter((_, idx) => idx !== correctIdx).map((o) => o.label.length),
        );
        if (correctLen > maxDistractorLen) {
          correctIsLongest += 1;
        }
      }
    }

    expect(singleCorrectTotal).toBe(114);
    for (const [idx, count] of positionCounts.entries()) {
      expect(count, `correct position ${idx} count`).toBeGreaterThan(0);
      expect(count / singleCorrectTotal, `correct position ${idx} share`).toBeLessThanOrEqual(0.35);
    }
    expect(correctIsLongest / singleCorrectTotal).toBeLessThanOrEqual(0.35);
  });

  it('every SVG visualization has a description, valid node/boundary refs, sequence arity, and passes validateSceneVisuals', () => {
    let sceneCount = 0;
    for (const lesson of allLessons) {
      const scene = lesson.visualization;
      if (!scene) continue;
      sceneCount += 1;
      expect((scene.description ?? '').trim().length, scene.id).toBeGreaterThan(0);
      expect(scene.states.length, scene.id).toBeGreaterThan(0);
      if (scene.type === 'sequence') {
        expect(scene.states.length, scene.id).toBe(scene.edges.length + 1);
      }
      const nodeIds = new Set(scene.nodes.map((n) => n.id));
      const edgeIds = new Set(scene.edges.map((e) => e.id));
      for (const edge of scene.edges) {
        expect(nodeIds.has(edge.source) && nodeIds.has(edge.target), `${scene.id}:${edge.id}`).toBe(
          true,
        );
      }
      const stateIds = scene.states.map((s) => s.id);
      expect(new Set(stateIds).size, `${scene.id}: duplicate state IDs`).toBe(stateIds.length);
      for (const state of scene.states) {
        for (const nodeId of Object.keys(state.nodeOverrides ?? {})) {
          expect(nodeIds.has(nodeId), `${scene.id}:${state.id}:nodeOverride:${nodeId}`).toBe(true);
        }
        for (const edgeId of Object.keys(state.edgeOverrides ?? {})) {
          expect(edgeIds.has(edgeId), `${scene.id}:${state.id}:edgeOverride:${edgeId}`).toBe(true);
        }
      }
      for (const boundary of scene.boundaries ?? []) {
        expect(boundary.nodeIds.length, `${scene.id}:${boundary.id}`).toBeGreaterThan(0);
        for (const id of boundary.nodeIds) {
          expect(nodeIds.has(id), `${scene.id}:${boundary.id}:${id}`).toBe(true);
        }
      }
      const visualResult = validateSceneVisuals(scene);
      expect(visualResult.issues, scene.id).toEqual([]);
      expect(visualResult.valid, scene.id).toBe(true);
    }
    expect(sceneCount).toBeGreaterThanOrEqual(24);
  });

  it('every simulation lab binds to its concept simulations map with matching simulationId', () => {
    for (const concept of loaded) {
      for (const lab of concept.labs.filter((l) => l.type === 'simulation')) {
        const simLab = lab.content as SimulationLab;
        const entry = concept.simulations[lab.id];
        expect(entry, `missing simulation binding for ${lab.id}`).toBeDefined();
        expect(entry?.simulationId).toBe(simLab.simulationId);
        expect(simLab.instructions.length, lab.id).toBeGreaterThan(0);
        expect(simLab.validationRules.length, lab.id).toBeGreaterThan(0);
      }
      const simLabIds = new Set(
        concept.labs.filter((l) => l.type === 'simulation').map((l) => l.id),
      );
      for (const id of Object.keys(concept.simulations)) {
        expect(simLabIds.has(id), `extra unbound simulation ${id}`).toBe(true);
      }
    }
  });

  it('every hands-on lab defines environment requirements, tasks, and self-marked validation checklists', () => {
    for (const lab of allLabs.filter((l) => l.type === 'hands-on')) {
      const content = lab.content as HandsOnLab;
      expect(content.environment.length, lab.id).toBeGreaterThan(0);
      expect(content.tasks.length, lab.id).toBeGreaterThan(0);
      for (const task of content.tasks) {
        expect(task.instructions.length, `${lab.id}:${task.id}`).toBeGreaterThan(0);
        expect(task.validationChecklist.length, `${lab.id}:${task.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('every challenge lab solution references valid decision IDs and option IDs', () => {
    for (const lab of allLabs.filter((l) => l.type === 'challenge')) {
      const content = lab.content as ChallengeLab;
      expect(content.decisions.length, lab.id).toBeGreaterThan(0);
      expect(content.solutions.length, lab.id).toBeGreaterThan(0);
      for (const solution of content.solutions) {
        for (const [decisionId, value] of Object.entries(solution.decisionValues)) {
          const decision = content.decisions.find((d) => d.id === decisionId);
          expect(decision, `${lab.id}:${solution.id}:${decisionId}`).toBeDefined();
          for (const optionId of Array.isArray(value) ? value : [value]) {
            expect(
              decision!.options.some((o) => o.id === optionId),
              `${lab.id}:${solution.id}:${optionId}`,
            ).toBe(true);
          }
        }
      }
    }
  });
});

describe('Networking Fundamentals simulation determinism & safety guard', () => {
  const simulationSources = import.meta.glob<string>(
    ['./*/*-simulation.ts', './*/cidr-math.ts'],
    {
      query: '?raw',
      import: 'default',
      eager: true,
    },
  );

  it('all 9 simulations and cidr-math.ts remain pure and free of non-deterministic or unsafe APIs', () => {
    const entries = Object.entries(simulationSources);
    expect(entries).toHaveLength(10);
    const forbidden =
      /\b(?:Math\.random|Date\.now|new\s+Date|performance\.now|crypto\.(?:randomUUID|getRandomValues)|window\.|document\.|localStorage|sessionStorage|dangerouslySetInnerHTML|new\s+Function)\b|\b(?:fetch|eval)\s*\(/;
    for (const [filePath, source] of entries) {
      expect(forbidden.test(source), `forbidden non-deterministic/unsafe API in ${filePath}`).toBe(
        false,
      );
    }
  });
});

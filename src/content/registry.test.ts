import { describe, it, expect, vi } from 'vitest';
import {
  createContentRegistry,
  defaultRegistry,
  domains,
  findCategory,
  findConcept,
  findConceptById,
  findConceptLocation,
  findDomain,
  findLabLocation,
  validateActivityRefs,
  validateRegistry,
} from './registry';
import {
  conceptContentLoader,
  conceptLoaders,
  createConceptContentLoader,
  mergeConceptLoaders,
  type ConceptModuleLoader,
} from './loaders';
import * as cloudCompatIndex from './cloud-fundamentals/index';
import * as cloudCompatLoaders from './cloud-fundamentals/concept-loaders';
import type { ActivityRef, ConceptContentModule, Domain } from './types';

function makeDomain(id: string, conceptId: string, lessonId: string, labId?: string): Domain {
  return {
    id,
    title: `Domain ${id}`,
    description: `Description for ${id}`,
    categories: [
      {
        id: `${id}-cat`,
        title: `Category ${id}`,
        description: 'Category desc',
        concepts: [
          {
            id: conceptId,
            title: `Concept ${conceptId}`,
            description: 'Concept desc',
            status: 'available',
            lessons: [{ id: lessonId, title: `Lesson ${lessonId}`, kind: 'concept' }],
            labs: labId ? [{ id: labId, title: `Lab ${labId}`, type: 'simulation' }] : undefined,
          },
        ],
      },
    ],
  };
}

describe('domain-neutral content registry', () => {
  it('registers Cloud Fundamentals, Kubernetes Fundamentals, and Networking Fundamentals', () => {
    expect(domains.map((d) => d.id)).toEqual([
      'cloud-fundamentals',
      'kubernetes-fundamentals',
      'networking-fundamentals',
    ]);
  });

  it('resolves domains, categories, concepts, and cross-domain locations', () => {
    expect(findDomain('cloud-fundamentals')?.title).toBe('Cloud Fundamentals');
    expect(findDomain('kubernetes-fundamentals')?.title).toBe('Kubernetes Fundamentals');
    expect(findDomain('networking-fundamentals')?.title).toBe(
      'Networking Fundamentals — From Zero to Cloud',
    );
    expect(findDomain('nonexistent')).toBeUndefined();

    expect(findCategory('cloud-fundamentals', 'compute')?.title).toBe('Compute');
    expect(findCategory('kubernetes-fundamentals', 'workloads')?.title).toBe('Kubernetes Workloads');
    expect(findCategory('networking-fundamentals', 'transport-layer-tcp-udp')?.title).toBe(
      'Transport Layer: TCP and UDP',
    );
    expect(findCategory('kubernetes-fundamentals', 'nonexistent')).toBeUndefined();
    expect(findCategory('nonexistent', 'workloads')).toBeUndefined();

    expect(findConcept('cloud-fundamentals', 'compute', 'virtual-machines')?.title).toBe('Virtual Machines');
    expect(findConcept('kubernetes-fundamentals', 'workloads', 'pod')?.title).toBe('Pod');
    expect(
      findConcept(
        'networking-fundamentals',
        'transport-layer-tcp-udp',
        'tcp-connections-and-reliability',
      )?.title,
    ).toBe('TCP Connections, Reliability, and Transport Failure Modes');
    expect(findConcept('kubernetes-fundamentals', 'workloads', 'nonexistent')).toBeUndefined();

    expect(findConceptById('pod')?.title).toBe('Pod');
    expect(findConceptById('virtual-machines')?.title).toBe('Virtual Machines');
    expect(findConceptById('subnets-cidr-and-gateways')?.title).toBe(
      'Subnets, CIDR, and Default Gateways',
    );
    expect(findConceptById('unknown-concept')).toBeUndefined();

    const k8sLoc = findConceptLocation('pod');
    expect(k8sLoc?.path).toBe('/kubernetes-fundamentals/workloads/pod');
    expect(k8sLoc?.domain.id).toBe('kubernetes-fundamentals');

    const netLoc = findConceptLocation('tcp-connections-and-reliability');
    expect(netLoc?.path).toBe(
      '/networking-fundamentals/transport-layer-tcp-udp/tcp-connections-and-reliability',
    );
    expect(netLoc?.domain.id).toBe('networking-fundamentals');

    const labLoc = findLabLocation('deployment-scaling-simulator');
    expect(labLoc?.labPath).toBe('/kubernetes-fundamentals/workloads/deployment/labs/deployment-scaling-simulator');
    const netLabLoc = findLabLocation('net-sim-tcp-handshake');
    expect(netLabLoc?.labPath).toBe(
      '/networking-fundamentals/transport-layer-tcp-udp/tcp-connections-and-reliability/labs/net-sim-tcp-handshake',
    );
    expect(findLabLocation('unknown-lab')).toBeUndefined();
  });

  it('passes cross-domain uniqueness validation with zero issues on real domains', () => {
    expect(validateRegistry(domains)).toEqual([]);
  });

  it('detects duplicate domain, category, concept, lesson, lab, and lesson/lab collision IDs', () => {
    const d1 = makeDomain('alpha', 'shared-concept', 'shared-lesson', 'shared-lab');
    const d2 = makeDomain('alpha', 'shared-concept', 'shared-lesson', 'shared-lab');
    const issues = validateRegistry([d1, d2]);
    const codes = new Set(issues.map((i) => i.code));
    expect(codes).toContain('duplicate-domain-id');
    expect(codes).toContain('duplicate-concept-id');
    expect(codes).toContain('duplicate-lesson-id');
    expect(codes).toContain('duplicate-lab-id');

    const collisionDomain: Domain = {
      id: 'gamma',
      title: 'Gamma',
      description: 'desc',
      categories: [
        {
          id: 'dup-cat',
          title: 'Cat 1',
          description: 'd',
          concepts: [
            {
              id: 'c1',
              title: 'C1',
              description: 'd',
              status: 'available',
              lessons: [{ id: 'collide-id', title: 'L', kind: 'concept' }],
              labs: [{ id: 'collide-id', title: 'Lab', type: 'hands-on' }],
            },
          ],
        },
        { id: 'dup-cat', title: 'Cat 2', description: 'd', concepts: [] },
      ],
    };
    const collisionIssues = validateRegistry([collisionDomain]);
    expect(collisionIssues.map((i) => i.code)).toEqual(
      expect.arrayContaining(['duplicate-category-id', 'lesson-lab-id-collision']),
    );
  });

  it('supports isolated custom registries without Cloud Fundamentals dependency', () => {
    const custom = createContentRegistry([makeDomain('docker-fundamentals', 'images', 'image-layers', 'build-image')]);
    expect(custom.findDomain('docker-fundamentals')?.title).toBe('Domain docker-fundamentals');
    expect(custom.findDomain('cloud-fundamentals')).toBeUndefined();
    expect(custom.findConceptLocation('images')?.path).toBe('/docker-fundamentals/docker-fundamentals-cat/images');
    expect(custom.findLabLocation('build-image')?.labPath).toBe(
      '/docker-fundamentals/docker-fundamentals-cat/images/labs/build-image',
    );
  });
});

describe('reusable activity reference validation', () => {
  it('accepts valid lab refs and unimplemented practice/visualization/knowledge-check refs', () => {
    const refs: ActivityRef[] = [
      { kind: 'practice', id: 'k8s-yaml-pod-drill', title: 'Pod YAML Drill', placement: 'inline', required: true },
      { kind: 'lab', id: 'deployment-scaling-simulator', title: 'Deployment Scaling Simulator', conceptId: 'deployment' },
      { kind: 'visualization', id: 'pod-lifecycle-scene', title: 'Pod Lifecycle Scene' },
      { kind: 'knowledge-check', id: 'pod-kc-set', title: 'Pod Check' },
    ];
    expect(validateActivityRefs(refs, defaultRegistry)).toEqual([]);
  });

  it('flags duplicate ref IDs and unknown or mis-owned lab refs', () => {
    const refs: ActivityRef[] = [
      { kind: 'practice', id: 'dup-drill', title: 'Drill 1' },
      { kind: 'practice', id: 'dup-drill', title: 'Drill 2' },
      { kind: 'lab', id: 'nonexistent-lab', title: 'Missing Lab' },
      { kind: 'lab', id: 'deployment-scaling-simulator', title: 'Wrong owner', conceptId: 'pod' },
    ];
    const issues = validateActivityRefs(refs, defaultRegistry);
    expect(issues.map((i) => i.code)).toEqual([
      'duplicate-activity-ref-id',
      'unknown-activity-lab-ref',
      'unknown-activity-lab-ref',
    ]);
  });
});

describe('domain-neutral loaders and backward-compatible shims', () => {
  it('rejects duplicate concept loader keys when merging domain loader maps', () => {
    const stub: ConceptModuleLoader = async () => ({
      content: { lessons: {}, labs: {}, simulations: {} } satisfies ConceptContentModule,
    });
    expect(() => mergeConceptLoaders({ pod: stub }, { pod: stub })).toThrow(/Duplicate concept loader/);
  });

  it('loads only the requested concept without eagerly invoking unrelated loaders', async () => {
    const alphaLoader = vi.fn<ConceptModuleLoader>(async () => ({
      content: {
        lessons: { l1: { learningObjectives: ['o'], sections: [{ heading: 'h', blocks: [{ type: 'paragraph', text: 't' }] }] } },
        labs: {},
        simulations: {},
      },
    }));
    const betaLoader = vi.fn<ConceptModuleLoader>(async () => ({
      content: { lessons: {}, labs: {}, simulations: {} },
    }));

    const registry = createContentRegistry([
      makeDomain('d1', 'alpha', 'l1'),
      makeDomain('d2', 'beta', 'l2'),
    ]);
    const loader = createConceptContentLoader({ alpha: alphaLoader, beta: betaLoader }, registry.findConceptById);

    const loaded = await loader.load('alpha');
    expect(loaded.conceptId).toBe('alpha');
    expect(alphaLoader).toHaveBeenCalledTimes(1);
    expect(betaLoader).not.toHaveBeenCalled();
  });

  it('compatibility exports preserve reference identity and lazy thunks', () => {
    expect(cloudCompatIndex.domains).toBe(domains);
    expect(cloudCompatIndex.findDomain).toBe(findDomain);
    expect(cloudCompatIndex.findConceptById).toBe(findConceptById);
    expect(cloudCompatLoaders.conceptLoaders).toBe(conceptLoaders);
    expect(cloudCompatLoaders.conceptContentLoader).toBe(conceptContentLoader);
    expect(typeof cloudCompatLoaders.conceptLoaders['pod']).toBe('function');
    expect(typeof cloudCompatLoaders.conceptLoaders['virtual-machines']).toBe('function');
  });

  it('registry.ts and paths.ts never import loaders or concept bodies', () => {
    const sources = import.meta.glob<string>(['./registry.ts', './paths.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const allowed = /^(\.\/types|\.\/registry|\.\/cloud-fundamentals\/domain|\.\/kubernetes-fundamentals|\.\/networking-fundamentals\/domain)$/;
    const offenders: string[] = [];
    for (const [file, source] of Object.entries(sources)) {
      for (const [, specifier] of source.matchAll(/from '([^']+)'/g)) {
        if (!allowed.test(specifier!)) offenders.push(`${file} -> ${specifier}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

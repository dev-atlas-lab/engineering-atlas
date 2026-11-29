import { describe, it, expect } from 'vitest';
import type { QualifiedAssetId, SceneNode, SceneState, VisualContext } from './types';
import { ASSET_REGISTRY, type VisualAssetRegistry } from './assets/asset-registry';
import { resolveNodeVisual, validateSceneVisuals, type ValidatableScene } from './visual-resolver';

const TEST_REGISTRY: VisualAssetRegistry = {
  'kubernetes:pod': { url: '/fixtures/k8s-pod.svg', opticalInset: 1 },
  'kubernetes:persistent-volume-claim': { url: '/fixtures/k8s-pvc.svg' },
  'aws:s3': { url: '/fixtures/aws-s3.svg', opticalInset: 2, darkBackdrop: 'none' },
  'azure:blob-storage': { url: '/fixtures/azure-blob.svg' },
};

type TestNode = Omit<SceneNode, 'asset'> & { asset?: QualifiedAssetId };

function makeNode(overrides: Partial<TestNode> = {}): TestNode {
  return {
    id: 'n1',
    type: 'server',
    label: 'Node 1',
    position: { x: 0, y: 0 },
    data: {},
    ...overrides,
  };
}

function makeScene(overrides: Partial<ValidatableScene> = {}): ValidatableScene {
  return {
    id: 'test-scene',
    nodes: [makeNode()],
    ...overrides,
  };
}

describe('VisualContext & SceneNode type invariants', () => {
  it('enforces strict discriminated VisualContext and excludes asset from nodeOverrides', () => {
    const generic: VisualContext = { system: 'generic' };
    const single: VisualContext = { system: 'kubernetes' };
    const mixed: VisualContext = { system: 'mixed', systems: ['aws', 'azure'] };

    // @ts-expect-error mixed context requires a systems tuple
    const missingSystems: VisualContext = { system: 'mixed' };
    // @ts-expect-error mixed context requires at least two provider systems
    const oneSystem: VisualContext = { system: 'mixed', systems: ['aws'] };
    // @ts-expect-error single-provider context cannot carry systems
    const conflictingSingle: VisualContext = { system: 'aws', systems: ['azure'] };
    // @ts-expect-error generic cannot be placed in mixed systems
    const genericInMixed: VisualContext = { system: 'mixed', systems: ['generic', 'aws'] };

    const stateOverride: SceneState = {
      id: 's0',
      label: 'Step',
      description: 'Step',
      nodeOverrides: {
        // @ts-expect-error asset is excluded from SceneState.nodeOverrides
        n1: { status: 'active', asset: 'kubernetes:pod' },
      },
    };

    expect([generic, single, mixed, missingSystems, oneSystem, conflictingSingle, genericInMixed, stateOverride]).toBeDefined();
  });
});

describe('resolveNodeVisual', () => {
  it('resolves omitted or generic visualContext to the generic primitive even if an asset is present', () => {
    const node = makeNode({ type: 'storage', asset: 'aws:s3' });

    expect(resolveNodeVisual(node, undefined, TEST_REGISTRY)).toEqual({
      kind: 'generic',
      primitive: 'storage',
      fallbackReason: 'generic-context',
    });

    expect(resolveNodeVisual(node, { system: 'generic' }, TEST_REGISTRY)).toEqual({
      kind: 'generic',
      primitive: 'storage',
      fallbackReason: 'generic-context',
    });
  });

  it('does not auto-assign a provider icon from visualContext alone when node.asset is omitted', () => {
    const actor = makeNode({ type: 'gateway', label: 'IMDS' });

    expect(resolveNodeVisual(actor, { system: 'azure' }, TEST_REGISTRY)).toEqual({
      kind: 'generic',
      primitive: 'gateway',
      fallbackReason: 'no-asset-specified',
    });
  });

  it('resolves a registered matching asset for a single-provider visualContext', () => {
    const pod = makeNode({ type: 'function', asset: 'kubernetes:pod' });

    expect(resolveNodeVisual(pod, { system: 'kubernetes' }, TEST_REGISTRY)).toEqual({
      kind: 'asset',
      primitive: 'function',
      assetId: 'kubernetes:pod',
      provider: 'kubernetes',
      asset: { url: '/fixtures/k8s-pod.svg', opticalInset: 1 },
    });
  });

  it('resolves curated Kubernetes assets from the default production ASSET_REGISTRY', () => {
    const pod = makeNode({ type: 'function', asset: 'kubernetes:pod' });
    const resolved = resolveNodeVisual(pod, { system: 'kubernetes' });

    expect(resolved).toEqual({
      kind: 'asset',
      primitive: 'function',
      assetId: 'kubernetes:pod',
      provider: 'kubernetes',
      asset: ASSET_REGISTRY['kubernetes:pod'],
    });
  });

  it('resolves registered assets from declared providers in a mixed visualContext', () => {
    const mixed: VisualContext = { system: 'mixed', systems: ['aws', 'azure'] };

    expect(resolveNodeVisual(makeNode({ type: 'storage', asset: 'aws:s3' }), mixed, TEST_REGISTRY)).toEqual({
      kind: 'asset',
      primitive: 'storage',
      assetId: 'aws:s3',
      provider: 'aws',
      asset: { url: '/fixtures/aws-s3.svg', opticalInset: 2, darkBackdrop: 'none' },
    });

    expect(resolveNodeVisual(makeNode({ type: 'storage', asset: 'azure:blob-storage' }), mixed, TEST_REGISTRY)).toEqual({
      kind: 'asset',
      primitive: 'storage',
      assetId: 'azure:blob-storage',
      provider: 'azure',
      asset: { url: '/fixtures/azure-blob.svg' },
    });
  });

  it('falls back to generic when asset provider is incompatible with visualContext', () => {
    const s3 = makeNode({ type: 'storage', asset: 'aws:s3' });

    expect(resolveNodeVisual(s3, { system: 'azure' }, TEST_REGISTRY)).toEqual({
      kind: 'generic',
      primitive: 'storage',
      fallbackReason: 'context-mismatch',
    });

    expect(
      resolveNodeVisual(
        makeNode({ type: 'function', asset: 'kubernetes:pod' }),
        { system: 'mixed', systems: ['aws', 'azure'] },
        TEST_REGISTRY,
      ),
    ).toEqual({
      kind: 'generic',
      primitive: 'function',
      fallbackReason: 'context-mismatch',
    });
  });

  it('falls back to generic when an asset is missing from the registry (production or injected)', () => {
    const unregisteredK8s = makeNode({ type: 'function', asset: 'kubernetes:unregistered-widget' });

    expect(resolveNodeVisual(unregisteredK8s, { system: 'kubernetes' })).toEqual({
      kind: 'generic',
      primitive: 'function',
      fallbackReason: 'asset-not-registered',
    });

    // Deferred AWS assets remain unregistered in production ASSET_REGISTRY.
    const deferredAws = makeNode({ type: 'storage', asset: 'aws:s3' });
    expect(resolveNodeVisual(deferredAws, { system: 'aws' })).toEqual({
      kind: 'generic',
      primitive: 'storage',
      fallbackReason: 'asset-not-registered',
    });

    const missing = makeNode({ type: 'database', asset: 'aws:dynamodb' });
    expect(resolveNodeVisual(missing, { system: 'aws' }, TEST_REGISTRY)).toEqual({
      kind: 'generic',
      primitive: 'database',
      fallbackReason: 'asset-not-registered',
    });
  });

  it('falls back to generic for malformed asset IDs without throwing', () => {
    const malformed = { type: 'server' as const, asset: 'invalid-id' as SceneNode['asset'] };
    expect(resolveNodeVisual(malformed, { system: 'aws' }, TEST_REGISTRY)).toEqual({
      kind: 'generic',
      primitive: 'server',
      fallbackReason: 'invalid-asset-id',
    });
  });

  it('is deterministic and does not mutate input node or visualContext', () => {
    const node = Object.freeze(makeNode({ type: 'function', asset: 'kubernetes:pod' }));
    const context = Object.freeze({ system: 'kubernetes' as const });

    const first = resolveNodeVisual(node, context, TEST_REGISTRY);
    const second = resolveNodeVisual(node, context, TEST_REGISTRY);
    expect(first).toEqual(second);
  });
});

describe('validateSceneVisuals', () => {
  it('accepts existing generic scenes (omitted or explicit generic visualContext)', () => {
    expect(validateSceneVisuals(makeScene())).toEqual({ valid: true, issues: [] });
    expect(validateSceneVisuals(makeScene({ visualContext: { system: 'generic' } }))).toEqual({
      valid: true,
      issues: [],
    });
  });

  it('accepts valid single-provider scenes including generic actors omitting asset', () => {
    const scene = makeScene({
      visualContext: { system: 'kubernetes' },
      nodes: [
        makeNode({ id: 'pod', type: 'function', asset: 'kubernetes:pod' }),
        makeNode({ id: 'pvc', type: 'policy', asset: 'kubernetes:persistent-volume-claim' }),
        makeNode({ id: 'backing', type: 'storage' }),
      ],
    });

    expect(validateSceneVisuals(scene, TEST_REGISTRY)).toEqual({ valid: true, issues: [] });
    expect(validateSceneVisuals(scene)).toEqual({ valid: true, issues: [] });
  });

  it('accepts valid mixed scenes with two distinct providers and generic actors', () => {
    const scene = makeScene({
      visualContext: { system: 'mixed', systems: ['aws', 'azure'] },
      nodes: [
        makeNode({ id: 'user', type: 'user' }),
        makeNode({ id: 's3', type: 'storage', asset: 'aws:s3' }),
        makeNode({ id: 'blob', type: 'storage', asset: 'azure:blob-storage' }),
      ],
    });

    expect(validateSceneVisuals(scene, TEST_REGISTRY)).toEqual({ valid: true, issues: [] });
  });

  it('rejects provider assets referenced inside generic scenes', () => {
    const scene = makeScene({
      nodes: [makeNode({ id: 's3', type: 'storage', asset: 'aws:s3' })],
    });

    const result = validateSceneVisuals(scene, TEST_REGISTRY);
    expect(result.valid).toBe(false);
    expect(result.issues.map((i) => i.code)).toEqual(['asset-in-generic-context']);
    expect(result.issues[0]?.nodeId).toBe('s3');
  });

  it('rejects provider mismatch in single-provider and mixed contexts', () => {
    const singleMismatch = makeScene({
      visualContext: { system: 'azure' },
      nodes: [makeNode({ id: 's3', type: 'storage', asset: 'aws:s3' })],
    });
    expect(validateSceneVisuals(singleMismatch, TEST_REGISTRY).issues.map((i) => i.code)).toEqual([
      'asset-context-mismatch',
    ]);

    const mixedMismatch = makeScene({
      visualContext: { system: 'mixed', systems: ['aws', 'azure'] },
      nodes: [makeNode({ id: 'pod', type: 'function', asset: 'kubernetes:pod' })],
    });
    expect(validateSceneVisuals(mixedMismatch, TEST_REGISTRY).issues.map((i) => i.code)).toEqual([
      'asset-context-mismatch',
    ]);
  });

  it('rejects duplicate or insufficient provider systems in mixed contexts', () => {
    const duplicate = makeScene({
      visualContext: { system: 'mixed', systems: ['aws', 'aws'] },
      nodes: [makeNode({ id: 's3', type: 'storage', asset: 'aws:s3' })],
    });
    const result = validateSceneVisuals(duplicate, TEST_REGISTRY);
    expect(result.valid).toBe(false);
    expect(result.issues.map((i) => i.code)).toEqual([
      'duplicate-mixed-system',
      'insufficient-mixed-systems',
    ]);
  });

  it('rejects unregistered assets and malformed asset IDs', () => {
    const unregistered = makeScene({
      visualContext: { system: 'kubernetes' },
      nodes: [makeNode({ id: 'widget', type: 'function', asset: 'kubernetes:unregistered-widget' })],
    });
    const unregResult = validateSceneVisuals(unregistered);
    expect(unregResult.valid).toBe(false);
    expect(unregResult.issues.map((i) => i.code)).toEqual(['unregistered-asset']);

    const malformed = makeScene({
      visualContext: { system: 'aws' },
      nodes: [makeNode({ id: 'bad', type: 'server', asset: 'bad-id' as QualifiedAssetId })],
    });
    const malformedResult = validateSceneVisuals(malformed, TEST_REGISTRY);
    expect(malformedResult.valid).toBe(false);
    expect(malformedResult.issues.map((i) => i.code)).toEqual(['invalid-asset-id']);
  });
});

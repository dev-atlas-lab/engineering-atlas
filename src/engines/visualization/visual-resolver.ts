// Pure visual resolution and scene visual validation (ADR-009).
//
// No DOM, no React, no network, no mutation — deterministic mapping from a
// node's semantic primitive, optional provider-qualified asset ID, scene
// visualContext, and asset registry to a resolved visual representation with
// guaranteed generic fallback.

import type {
  ProviderVisualSystem,
  QualifiedAssetId,
  SceneDefinition,
  SceneNode,
  ScenePrimitive,
  VisualContext,
} from './types';
import {
  ASSET_REGISTRY,
  getAssetProvider,
  getRegisteredAsset,
  isQualifiedAssetId,
  type VisualAssetMetadata,
  type VisualAssetRegistry,
} from './assets/asset-registry';

export type GenericFallbackReason =
  | 'generic-context'
  | 'no-asset-specified'
  | 'invalid-asset-id'
  | 'context-mismatch'
  | 'asset-not-registered';

/**
 * Deterministic result of resolving a node's visual representation.
 * Both branches carry `primitive` so renderers always retain the semantic
 * fallback icon (for example, on runtime image load failure).
 */
export type ResolvedNodeVisual =
  | {
      readonly kind: 'generic';
      readonly primitive: ScenePrimitive;
      readonly fallbackReason: GenericFallbackReason;
    }
  | {
      readonly kind: 'asset';
      readonly primitive: ScenePrimitive;
      readonly assetId: QualifiedAssetId;
      readonly provider: ProviderVisualSystem;
      readonly asset: VisualAssetMetadata;
    };

function isProviderAllowedByContext(
  provider: ProviderVisualSystem,
  visualContext: VisualContext | undefined,
): boolean {
  if (!visualContext || visualContext.system === 'generic') return false;
  if (visualContext.system === 'mixed') {
    return visualContext.systems.includes(provider);
  }
  return visualContext.system === provider;
}

export type ResolvableSceneNode = Pick<SceneNode, 'type'> & {
  readonly asset?: QualifiedAssetId;
};

export type ValidatableScene = Pick<SceneDefinition, 'id' | 'visualContext'> & {
  readonly nodes: readonly (Pick<SceneNode, 'id' | 'type'> & {
    readonly asset?: QualifiedAssetId;
  })[];
};

/**
 * Resolves how a scene node should be visually represented.
 *
 * Rules:
 * - Omitted or `'generic'` visualContext always resolves to the generic primitive.
 * - Provider visualContext alone never assigns a provider icon when `node.asset`
 *   is omitted (generic actors remain generic).
 * - Unknown, malformed, incompatible, or unregistered assets deterministically
 *   fall back to the node's semantic `ScenePrimitive`.
 */
export function resolveNodeVisual(
  node: ResolvableSceneNode,
  visualContext?: VisualContext,
  registry: VisualAssetRegistry = ASSET_REGISTRY,
): ResolvedNodeVisual {
  if (!visualContext || visualContext.system === 'generic') {
    return {
      kind: 'generic',
      primitive: node.type,
      fallbackReason: 'generic-context',
    };
  }

  if (!node.asset) {
    return {
      kind: 'generic',
      primitive: node.type,
      fallbackReason: 'no-asset-specified',
    };
  }

  const provider = getAssetProvider(node.asset);
  if (!provider || !isQualifiedAssetId(node.asset)) {
    return {
      kind: 'generic',
      primitive: node.type,
      fallbackReason: 'invalid-asset-id',
    };
  }

  if (!isProviderAllowedByContext(provider, visualContext)) {
    return {
      kind: 'generic',
      primitive: node.type,
      fallbackReason: 'context-mismatch',
    };
  }

  const asset = getRegisteredAsset(node.asset, registry);
  if (!asset) {
    return {
      kind: 'generic',
      primitive: node.type,
      fallbackReason: 'asset-not-registered',
    };
  }

  return {
    kind: 'asset',
    primitive: node.type,
    assetId: node.asset,
    provider,
    asset,
  };
}

// --- Scene Visual Validation ------------------------------------------------

export type SceneVisualValidationCode =
  | 'duplicate-mixed-system'
  | 'insufficient-mixed-systems'
  | 'invalid-asset-id'
  | 'asset-in-generic-context'
  | 'asset-context-mismatch'
  | 'unregistered-asset';

export interface SceneVisualValidationIssue {
  readonly code: SceneVisualValidationCode;
  readonly sceneId: string;
  readonly nodeId?: string;
  readonly assetId?: string;
  readonly message: string;
}

export interface SceneVisualValidationResult {
  readonly valid: boolean;
  readonly issues: readonly SceneVisualValidationIssue[];
}

/**
 * Validates cross-field visual invariants for a `SceneDefinition`:
 * - `'mixed'` visual contexts declare at least two distinct provider systems.
 * - Every `node.asset` is a valid `<provider>:<name>` ID.
 * - Generic scenes (omitted or `{ system: 'generic' }`) do not reference
 *   provider-specific assets.
 * - Every node asset's provider is permitted by `scene.visualContext`.
 * - Every referenced asset exists in `registry`.
 */
export function validateSceneVisuals(
  scene: ValidatableScene,
  registry: VisualAssetRegistry = ASSET_REGISTRY,
): SceneVisualValidationResult {
  const issues: SceneVisualValidationIssue[] = [];
  const context = scene.visualContext;

  if (context?.system === 'mixed') {
    const seen = new Set<ProviderVisualSystem>();
    const duplicates = new Set<ProviderVisualSystem>();
    for (const sys of context.systems) {
      if (seen.has(sys)) duplicates.add(sys);
      else seen.add(sys);
    }

    if (duplicates.size > 0) {
      issues.push({
        code: 'duplicate-mixed-system',
        sceneId: scene.id,
        message: `Scene "${scene.id}" declares duplicate provider system(s) in mixed visualContext: ${[...duplicates].join(', ')}.`,
      });
    }

    if (seen.size < 2) {
      issues.push({
        code: 'insufficient-mixed-systems',
        sceneId: scene.id,
        message: `Scene "${scene.id}" uses mixed visualContext but declares fewer than two distinct provider systems.`,
      });
    }
  }

  for (const node of scene.nodes) {
    if (node.asset === undefined) continue;

    const assetId: string = node.asset;
    const provider = getAssetProvider(assetId);
    if (!provider || !isQualifiedAssetId(assetId)) {
      issues.push({
        code: 'invalid-asset-id',
        sceneId: scene.id,
        nodeId: node.id,
        assetId,
        message: `Node "${node.id}" in scene "${scene.id}" has malformed asset ID "${assetId}". Expected "<provider>:<kebab-name>".`,
      });
      continue;
    }

    if (!context || context.system === 'generic') {
      issues.push({
        code: 'asset-in-generic-context',
        sceneId: scene.id,
        nodeId: node.id,
        assetId,
        message: `Node "${node.id}" in generic scene "${scene.id}" cannot reference provider asset "${assetId}".`,
      });
    } else if (!isProviderAllowedByContext(provider, context)) {
      const allowed =
        context.system === 'mixed' ? context.systems.join(', ') : context.system;
      issues.push({
        code: 'asset-context-mismatch',
        sceneId: scene.id,
        nodeId: node.id,
        assetId,
        message: `Node "${node.id}" in scene "${scene.id}" references "${provider}" asset "${assetId}", which is incompatible with visualContext (${allowed}).`,
      });
    }

    if (!getRegisteredAsset(assetId, registry)) {
      issues.push({
        code: 'unregistered-asset',
        sceneId: scene.id,
        nodeId: node.id,
        assetId,
        message: `Node "${node.id}" in scene "${scene.id}" references unregistered asset "${assetId}".`,
      });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

// Runtime asset registry for provider-specific SVG visual assets (ADR-009).
//
// Separation of concerns:
// - This module holds ONLY minimal runtime rendering metadata (asset URL and
//   optional layout/dark-mode hints). Provider identity is derived from the
//   `<provider>:<name>` key prefix rather than duplicated as a property.
// - Licensing, upstream package versions/SHAs, source filenames, and
//   attribution notices live in docs/architecture/provider-icon-source-audit.md
//   and (once assets are added) assets/MANIFEST.json + assets/ATTRIBUTIONS.md.
//
// Slice 1 intentionally ships an empty registry with zero vendor SVG assets.

import {
  PROVIDER_VISUAL_SYSTEMS,
  type ProviderVisualSystem,
  type QualifiedAssetId,
} from '../types';

/** Bounded inset (px) inside the fixed provider-icon slot for optical balance. */
export type AssetOpticalInset = 0 | 1 | 2;

/** Dark-mode container behavior for a rendered provider asset. */
export type AssetDarkBackdrop = 'default' | 'none';

/** Minimal runtime metadata required to render a registered SVG asset. */
export interface VisualAssetMetadata {
  /** Static asset URL (emitted via Vite `?url&no-inline` when assets are added). */
  readonly url: string;
  /** Optional bounded optical inset (px) inside the provider-icon slot. */
  readonly opticalInset?: AssetOpticalInset;
  /** Optional override for the uniform dark-mode icon container. */
  readonly darkBackdrop?: AssetDarkBackdrop;
}

/** Read-only map of provider-qualified asset IDs to runtime rendering metadata. */
export type VisualAssetRegistry = Readonly<Partial<Record<QualifiedAssetId, VisualAssetMetadata>>>;

/**
 * Production runtime registry of curated official SVG assets.
 * Intentionally empty in Slice 1 — an empty registry is a valid production
 * state in which all scenes fall back cleanly to generic primitives.
 */
export const ASSET_REGISTRY = Object.freeze({}) as Readonly<Record<never, VisualAssetMetadata>>;

/** Asset IDs currently registered in `ASSET_REGISTRY` (`never` while empty in Slice 1). */
export type RegisteredAssetId = keyof typeof ASSET_REGISTRY;

/**
 * Provider-qualified asset ID accepted by `SceneNode.asset`.
 * Narrows automatically to `RegisteredAssetId` once official assets are
 * registered; remains `QualifiedAssetId` while `ASSET_REGISTRY` is empty so
 * foundation tests and validators stay strongly typed without casts.
 */
export type ComponentAssetId = [RegisteredAssetId] extends [never]
  ? QualifiedAssetId
  : RegisteredAssetId;

const PROVIDER_SET: ReadonlySet<string> = new Set(PROVIDER_VISUAL_SYSTEMS);
const ASSET_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Type guard for supported provider visual systems. */
export function isProviderVisualSystem(value: string): value is ProviderVisualSystem {
  return PROVIDER_SET.has(value);
}

/**
 * Validates that a string is a well-formed `<provider>:<kebab-name>` asset ID
 * with a supported provider prefix and a non-empty lowercase kebab-case name.
 */
export function isQualifiedAssetId(value: string): value is QualifiedAssetId {
  const separatorIndex = value.indexOf(':');
  if (separatorIndex <= 0) return false;
  const provider = value.slice(0, separatorIndex);
  const name = value.slice(separatorIndex + 1);
  return isProviderVisualSystem(provider) && ASSET_NAME_PATTERN.test(name);
}

/**
 * Derives the owning `ProviderVisualSystem` from a qualified asset ID.
 * Returns `null` for malformed IDs or unsupported provider prefixes.
 */
export function getAssetProvider(assetId: string): ProviderVisualSystem | null {
  if (!isQualifiedAssetId(assetId)) return null;
  const separatorIndex = assetId.indexOf(':');
  const provider = assetId.slice(0, separatorIndex);
  return isProviderVisualSystem(provider) ? provider : null;
}

/** Looks up runtime asset metadata from a registry (defaults to `ASSET_REGISTRY`). */
export function getRegisteredAsset(
  assetId: string,
  registry: VisualAssetRegistry = ASSET_REGISTRY,
): VisualAssetMetadata | undefined {
  if (!isQualifiedAssetId(assetId)) return undefined;
  const entry = registry[assetId];
  if (!entry || entry.url.trim().length === 0) return undefined;
  return entry;
}

/** Returns `true` when `assetId` is a valid qualified ID present in `registry`. */
export function hasRegisteredAsset(
  assetId: string,
  registry: VisualAssetRegistry = ASSET_REGISTRY,
): boolean {
  return getRegisteredAsset(assetId, registry) !== undefined;
}

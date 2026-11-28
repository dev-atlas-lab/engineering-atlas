import { describe, it, expect } from 'vitest';
import {
  ASSET_REGISTRY,
  getAssetProvider,
  getRegisteredAsset,
  hasRegisteredAsset,
  isProviderVisualSystem,
  isQualifiedAssetId,
  type VisualAssetRegistry,
} from './asset-registry';

describe('asset-registry', () => {
  it('ships empty in Slice 1 with no vendor assets registered', () => {
    expect(Object.keys(ASSET_REGISTRY)).toEqual([]);
    expect(Object.isFrozen(ASSET_REGISTRY)).toBe(true);
    expect(hasRegisteredAsset('kubernetes:pod')).toBe(false);
    expect(getRegisteredAsset('kubernetes:pod')).toBeUndefined();
  });

  it('validates supported provider visual systems', () => {
    expect(isProviderVisualSystem('aws')).toBe(true);
    expect(isProviderVisualSystem('azure')).toBe(true);
    expect(isProviderVisualSystem('kubernetes')).toBe(true);
    expect(isProviderVisualSystem('generic')).toBe(false);
    expect(isProviderVisualSystem('mixed')).toBe(false);
    expect(isProviderVisualSystem('gcp')).toBe(false);
  });

  it('validates provider-qualified kebab-case asset IDs', () => {
    expect(isQualifiedAssetId('aws:s3')).toBe(true);
    expect(isQualifiedAssetId('azure:key-vault')).toBe(true);
    expect(isQualifiedAssetId('kubernetes:pod')).toBe(true);
    expect(isQualifiedAssetId('kubernetes:persistent-volume-claim')).toBe(true);

    expect(isQualifiedAssetId('pod')).toBe(false);
    expect(isQualifiedAssetId(':pod')).toBe(false);
    expect(isQualifiedAssetId('aws:')).toBe(false);
    expect(isQualifiedAssetId('gcp:gke')).toBe(false);
    expect(isQualifiedAssetId('generic:server')).toBe(false);
    expect(isQualifiedAssetId('aws:S3')).toBe(false);
    expect(isQualifiedAssetId('aws:s3:bucket')).toBe(false);
    expect(isQualifiedAssetId('azure:key vault')).toBe(false);
  });

  it('derives provider identity from qualified asset IDs', () => {
    expect(getAssetProvider('aws:ec2')).toBe('aws');
    expect(getAssetProvider('azure:blob-storage')).toBe('azure');
    expect(getAssetProvider('kubernetes:service')).toBe('kubernetes');
    expect(getAssetProvider('invalid')).toBeNull();
    expect(getAssetProvider('gcp:compute')).toBeNull();
  });

  it('resolves entries from an injected registry and rejects empty URLs', () => {
    const testRegistry: VisualAssetRegistry = {
      'kubernetes:pod': { url: '/test-fixtures/k8s-pod.svg', opticalInset: 1 },
      'aws:s3': { url: '   ' },
    };

    expect(hasRegisteredAsset('kubernetes:pod', testRegistry)).toBe(true);
    expect(getRegisteredAsset('kubernetes:pod', testRegistry)).toEqual({
      url: '/test-fixtures/k8s-pod.svg',
      opticalInset: 1,
    });
    expect(hasRegisteredAsset('aws:s3', testRegistry)).toBe(false);
    expect(getRegisteredAsset('aws:s3', testRegistry)).toBeUndefined();
    expect(getRegisteredAsset('not-qualified', testRegistry)).toBeUndefined();
  });
});

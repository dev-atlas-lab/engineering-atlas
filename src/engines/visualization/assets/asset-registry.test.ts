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

const PINNED_K8S_COMMIT = 'a620d469b204a55912856084eae1f92a299b4852';

const k8sSvgSources = import.meta.glob<string>('./kubernetes/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const k8sManifestSources = import.meta.glob<string>('./kubernetes/MANIFEST.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const k8sAttributionSources = import.meta.glob<string>('./kubernetes/ATTRIBUTIONS.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

interface ManifestAssetEntry {
  id: string;
  file: string;
  originalFilename: string;
  sourcePath: string;
  sourceRepository: string;
  sourceCommit: string;
  license: string;
  attribution: string;
  trademarkNotice: string;
  unmodified: boolean;
  bytes: number;
  sha256: string;
  gitBlobSha: string;
}

interface ProviderManifest {
  schemaVersion: number;
  provider: string;
  sourceRepository: string;
  sourceUrl: string;
  sourceCommit: string;
  license: string;
  trademarkNotice: string;
  assets: ManifestAssetEntry[];
}

function loadK8sManifest(): ProviderManifest {
  const raw = k8sManifestSources['./kubernetes/MANIFEST.json'];
  if (!raw) throw new Error('Missing src/engines/visualization/assets/kubernetes/MANIFEST.json');
  return JSON.parse(raw) as ProviderManifest;
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

describe('asset-registry — helpers', () => {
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

describe('asset-registry — Slice 3 Kubernetes manifest & parity', () => {
  const manifest = loadK8sManifest();
  const registeredIds = Object.keys(ASSET_REGISTRY);

  it('keeps ASSET_REGISTRY frozen with only curated Kubernetes assets (zero AWS/Azure)', () => {
    expect(Object.isFrozen(ASSET_REGISTRY)).toBe(true);
    expect(registeredIds).toHaveLength(13);

    for (const id of registeredIds) {
      expect(isQualifiedAssetId(id), id).toBe(true);
      expect(getAssetProvider(id), id).toBe('kubernetes');
      const entry = getRegisteredAsset(id);
      expect(entry, id).toBeDefined();
      expect(Object.isFrozen(entry)).toBe(true);
      expect(entry!.url.startsWith('data:'), `${id} must not inline data URI`).toBe(false);
      expect(/^https?:\/\//i.test(entry!.url), `${id} must not hotlink remote URL`).toBe(false);
    }

    expect(hasRegisteredAsset('aws:s3')).toBe(false);
    expect(hasRegisteredAsset('azure:key-vault')).toBe(false);
  });

  it('enforces 1:1 parity across ASSET_REGISTRY, MANIFEST.json, and committed SVG files on disk', () => {
    const manifestIds = manifest.assets.map((a) => a.id);
    const manifestFiles = manifest.assets.map((a) => a.file);

    // No duplicates in MANIFEST.json.
    expect(new Set(manifestIds).size).toBe(manifestIds.length);
    expect(new Set(manifestFiles).size).toBe(manifestFiles.length);

    // Exact 1:1 ID parity between ASSET_REGISTRY and MANIFEST.json.
    expect([...registeredIds].sort()).toEqual([...manifestIds].sort());

    // Exact 1:1 file parity between MANIFEST.json and .svg files on disk (no unapproved files).
    const diskSvgFiles = Object.keys(k8sSvgSources)
      .map((path) => path.replace('./kubernetes/', ''))
      .sort();
    expect(diskSvgFiles).toEqual([...manifestFiles].sort());

    // ATTRIBUTIONS.md must exist alongside MANIFEST.json and preserve Apache-2.0 / LF trademark notices.
    const attributions = k8sAttributionSources['./kubernetes/ATTRIBUTIONS.md'];
    expect(attributions).toBeDefined();
    expect(attributions).toContain('Apache');
    expect(attributions).toContain('Linux Foundation');
    expect(attributions).toContain(PINNED_K8S_COMMIT);
  });

  it('verifies provenance metadata and pinned commit SHA on every manifest entry', () => {
    expect(manifest.provider).toBe('kubernetes');
    expect(manifest.sourceRepository).toBe('kubernetes/community');
    expect(manifest.sourceCommit).toBe(PINNED_K8S_COMMIT);
    expect(manifest.license).toBe('Apache-2.0');

    for (const entry of manifest.assets) {
      expect(entry.sourceRepository, entry.id).toBe('kubernetes/community');
      expect(entry.sourceCommit, entry.id).toBe(PINNED_K8S_COMMIT);
      expect(entry.license, entry.id).toBe('Apache-2.0');
      expect(entry.unmodified, entry.id).toBe(true);
      expect(entry.sourcePath, entry.id).toMatch(
        /^icons\/svg\/(resources|infrastructure_components)\/unlabeled\/[\w-]+\.svg$/,
      );
      expect(entry.attribution.length, entry.id).toBeGreaterThan(0);
      expect(entry.trademarkNotice.length, entry.id).toBeGreaterThan(0);
    }
  });
});

describe('asset-registry — SVG integrity and security checks', () => {
  const manifest = loadK8sManifest();

  it('verifies every committed SVG is unchanged (SHA-256 + bytes), valid XML, and free of active/external content', async () => {
    const parser = new DOMParser();

    for (const entry of manifest.assets) {
      const text = k8sSvgSources[`./kubernetes/${entry.file}`];
      expect(text, `missing SVG file ${entry.file}`).toBeDefined();
      const rawText = text!;

      // Byte-for-byte unchanged check against pinned upstream checksum.
      const encoded = new TextEncoder().encode(rawText);
      expect(encoded.byteLength, `${entry.file} byte length`).toBe(entry.bytes);
      const actualSha256 = await sha256Hex(rawText);
      expect(actualSha256, `${entry.file} sha256`).toBe(entry.sha256);

      // Well-formed XML with <svg> root and explicit viewBox.
      const doc = parser.parseFromString(rawText, 'image/svg+xml');
      expect(doc.querySelector('parsererror'), `${entry.file} XML parse error`).toBeNull();
      const root = doc.documentElement;
      expect(root.tagName.toLowerCase(), `${entry.file} root element`).toBe('svg');
      const viewBox = root.getAttribute('viewBox');
      expect(viewBox, `${entry.file} viewBox`).toBeTruthy();
      expect(viewBox!.trim().split(/\s+/)).toHaveLength(4);

      // Security & hygiene: no scripts, no foreignObject, no embedded raster <image> or data URIs.
      expect(doc.querySelector('script'), `${entry.file} <script>`).toBeNull();
      expect(doc.querySelector('foreignObject'), `${entry.file} <foreignObject>`).toBeNull();
      expect(doc.querySelector('image'), `${entry.file} <image>`).toBeNull();
      expect(rawText.toLowerCase()).not.toContain('data:image/');
      expect(rawText.toLowerCase()).not.toContain('javascript:');

      // Inspect every element for event-handler attributes or external network links.
      const allElements = [root, ...Array.from(root.querySelectorAll('*'))];
      for (const el of allElements) {
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          const val = attr.value.trim();

          expect(name.startsWith('on'), `${entry.file}: event handler ${attr.name}`).toBe(false);

          if (name === 'href' || name === 'xlink:href' || name === 'src') {
            expect(/^https?:\/\//i.test(val), `${entry.file}: external ${attr.name}=${val}`).toBe(false);
            expect(/^\/\//.test(val), `${entry.file}: protocol-relative ${attr.name}=${val}`).toBe(false);
          }

          if (name === 'style') {
            expect(/url\(\s*['"]?https?:/i.test(val), `${entry.file}: external style url()`).toBe(false);
          }
        }
      }
    }
  });
});

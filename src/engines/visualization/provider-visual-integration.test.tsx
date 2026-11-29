import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import syntheticIconUrl from './__fixtures__/synthetic-provider-icon.svg?url&no-inline';
import type { VisualAssetRegistry } from './assets/asset-registry';
import type { SceneDefinition } from './types';
import { SvgTopologyScene } from './svg/svg-topology-scene';
import { SvgSequenceScene } from './svg/svg-sequence-scene';
import { ComponentInspector } from './component-inspector';
import { VisualizationRegion } from './visualization-region';
import { layoutScene } from './svg/svg-layout';
import { GEOMETRY } from './svg/svg-tokens';

const SYNTHETIC_REGISTRY: VisualAssetRegistry = {
  'kubernetes:pod': { url: syntheticIconUrl, opticalInset: 1 },
  'kubernetes:service': { url: syntheticIconUrl, darkBackdrop: 'none' },
};

const k8sTopologyScene: SceneDefinition = {
  id: 'k8s-pilot-topo',
  type: 'topology',
  title: 'Synthetic Kubernetes topology',
  description: 'A Service routing to a Pod alongside a generic Client actor.',
  visualContext: { system: 'kubernetes' },
  nodes: [
    { id: 'client', type: 'client', label: 'Client', position: { x: 0, y: 0 }, data: {} },
    {
      id: 'svc',
      type: 'loadbalancer',
      label: 'ClusterIP Service',
      position: { x: 200, y: 0 },
      data: { Port: 80 },
      status: 'active',
      asset: 'kubernetes:service',
    },
    {
      id: 'pod',
      type: 'function',
      label: 'Web Pod',
      position: { x: 420, y: 0 },
      data: { Phase: 'Running' },
      status: 'error',
      asset: 'kubernetes:pod',
    },
  ],
  edges: [
    { id: 'c-s', source: 'client', target: 'svc', edgeType: 'request', label: 'HTTP' },
    { id: 's-p', source: 'svc', target: 'pod', edgeType: 'request', flow: 'allow' },
  ],
  states: [{ id: 's0', label: 'Initial', description: 'Initial state' }],
};

const k8sSequenceScene: SceneDefinition = {
  id: 'k8s-pilot-seq',
  type: 'sequence',
  title: 'Synthetic Kubernetes sequence',
  description: 'A generic user calling a Kubernetes Service and Pod.',
  visualContext: { system: 'kubernetes' },
  nodes: [
    { id: 'user', type: 'user', label: 'Instance Metadata Service', position: { x: 0, y: 0 }, data: {}, status: 'inactive' },
    { id: 'pod', type: 'function', label: 'Web Pod', position: { x: 0, y: 0 }, data: {}, status: 'active', asset: 'kubernetes:pod' },
  ],
  edges: [{ id: 'm1', source: 'user', target: 'pod', label: 'GET /healthz' }],
  states: [
    { id: 's0', label: 'Start', description: 'Start' },
    { id: 's1', label: 'Health check', description: 'Probe sent' },
  ],
};

describe('Slice 2 — Vite ?url&no-inline asset handling', () => {
  it('resolves the synthetic SVG fixture as an external asset URL rather than an inline data URI', () => {
    expect(typeof syntheticIconUrl).toBe('string');
    expect(syntheticIconUrl.length).toBeGreaterThan(0);
    expect(syntheticIconUrl.startsWith('data:')).toBe(false);
    expect(syntheticIconUrl).toContain('synthetic-provider-icon.svg');
  });
});

describe('Slice 2 — Topology SVG renderer integration', () => {
  it('preserves 15px generic icon geometry when no provider assets are resolved', () => {
    const genericScene: SceneDefinition = {
      ...k8sTopologyScene,
      visualContext: undefined,
      nodes: k8sTopologyScene.nodes.map((node) => ({ ...node, asset: undefined })),
    };
    const layout = layoutScene(genericScene, 0, SYNTHETIC_REGISTRY);
    for (const placed of layout.nodes) {
      expect(placed.visual.kind).toBe('generic');
      expect(placed.iconSlotSize).toBe(GEOMETRY.iconSize);
    }

    const { container } = render(
      <SvgTopologyScene scene={genericScene} stateIndex={0} selectedNodeId={null} onSelectNode={() => {}} assetRegistry={SYNTHETIC_REGISTRY} />,
    );
    expect(container.querySelectorAll('image')).toHaveLength(0);
  });

  it('renders external <image href> with dedicated provider slot, optical inset, and token-only chrome', () => {
    const layout = layoutScene(k8sTopologyScene, 0, SYNTHETIC_REGISTRY);
    const clientPlaced = layout.nodes.find((n) => n.node.id === 'client')!;
    const podPlaced = layout.nodes.find((n) => n.node.id === 'pod')!;
    expect(clientPlaced.iconSlotSize).toBe(GEOMETRY.iconSize);
    expect(podPlaced.iconSlotSize).toBe(GEOMETRY.providerIconSlot);

    const { container } = render(
      <SvgTopologyScene
        scene={k8sTopologyScene}
        stateIndex={0}
        selectedNodeId="svc"
        onSelectNode={() => {}}
        assetRegistry={SYNTHETIC_REGISTRY}
      />,
    );

    const images = container.querySelectorAll('image');
    expect(images).toHaveLength(2);
    for (const img of images) {
      expect(img.getAttribute('href')).toBe(syntheticIconUrl);
      expect(img.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    }

    // Pod has opticalInset: 1 inside 22px slot -> 20x20 image + dark-mode icon container rect.
    const podAssetGroup = container.querySelector('[data-asset-id="kubernetes:pod"]')!;
    expect(podAssetGroup.querySelector('rect.fill-icon-container')).toBeTruthy();
    expect(podAssetGroup.querySelector('image')?.getAttribute('width')).toBe('20');
    expect(podAssetGroup.querySelector('image')?.getAttribute('height')).toBe('20');

    // Service opts out of darkBackdrop -> no container rect, full 22x22 image.
    const svcAssetGroup = container.querySelector('[data-asset-id="kubernetes:service"]')!;
    expect(svcAssetGroup.querySelector('rect.fill-icon-container')).toBeNull();
    expect(svcAssetGroup.querySelector('image')?.getAttribute('width')).toBe('22');

    // Labels and non-currentColor status indicators are preserved.
    expect(screen.getByText('Client')).toBeInTheDocument();
    expect(screen.getByText('ClusterIP Service')).toBeInTheDocument();
    expect(screen.getByText('Web Pod')).toBeInTheDocument();
    expect(container.querySelector('[data-status-indicator="active"]')).toBeTruthy();
    expect(container.querySelector('[data-status-indicator="error"]')).toBeTruthy();

    // Host SVG chrome stays theme-tokenized with zero hardcoded hex fills/strokes.
    expect(container.querySelector('[fill^="#"]')).toBeNull();
    expect(container.querySelector('[stroke^="#"]')).toBeNull();
  });

  it('falls back to generic primitive for missing assets and mismatched visualContext', () => {
    const mismatchAndMissing: SceneDefinition = {
      ...k8sTopologyScene,
      visualContext: { system: 'kubernetes' },
      nodes: [
        {
          id: 'unreg',
          type: 'storage',
          label: 'Unregistered PVC',
          position: { x: 0, y: 0 },
          data: {},
          asset: 'kubernetes:unregistered-resource' as SceneDefinition['nodes'][number]['asset'],
        },
        {
          id: 'wrong',
          type: 'storage',
          label: 'Wrong Provider',
          position: { x: 220, y: 0 },
          data: {},
          asset: 'aws:s3' as SceneDefinition['nodes'][number]['asset'],
        },
      ],
      edges: [],
    };

    const { container } = render(
      <SvgTopologyScene
        scene={mismatchAndMissing}
        stateIndex={0}
        selectedNodeId={null}
        onSelectNode={() => {}}
        assetRegistry={SYNTHETIC_REGISTRY}
      />,
    );

    expect(container.querySelectorAll('image')).toHaveLength(0);
    expect(screen.getByText('Unregistered PVC')).toBeInTheDocument();
    expect(screen.getByText('Wrong Provider')).toBeInTheDocument();
    // Each node still renders its generic Lucide SVG primitive icon.
    expect(container.querySelectorAll('g[role="button"] svg')).toHaveLength(2);
  });

  it('falls back to the generic primitive on runtime SVG <image> load error without losing label or status', () => {
    const { container } = render(
      <SvgTopologyScene
        scene={k8sTopologyScene}
        stateIndex={0}
        selectedNodeId={null}
        onSelectNode={() => {}}
        assetRegistry={SYNTHETIC_REGISTRY}
      />,
    );

    const podImage = container.querySelector('[data-asset-id="kubernetes:pod"] image')!;
    expect(podImage).toBeTruthy();

    fireEvent.error(podImage);

    // Broken image is replaced by the fallback Lucide icon; service asset stays unaffected.
    expect(container.querySelector('[data-asset-id="kubernetes:pod"]')).toBeNull();
    expect(container.querySelector('[data-asset-id="kubernetes:service"] image')).toBeTruthy();
    expect(screen.getByText('Web Pod')).toBeInTheDocument();
    expect(container.querySelector('[data-status-indicator="error"]')).toBeTruthy();
    // Client (generic) + Pod (fallen back to generic) now render 2 Lucide <svg> icons.
    expect(container.querySelectorAll('g[role="button"] svg')).toHaveLength(2);
  });
});

describe('Slice 2 — Sequence scene actor header geometry & fallback', () => {
  it('expands sequence actor header cleanly for provider icons with non-overlapping label placement and status indicators', () => {
    const { container } = render(
      <SvgSequenceScene
        scene={k8sSequenceScene}
        stateIndex={0}
        selectedNodeId={null}
        onSelectNode={() => {}}
        assetRegistry={SYNTHETIC_REGISTRY}
      />,
    );

    const svg = container.querySelector('svg')!;
    // 2 actors × 196px provider gap = 392px width (vs 360px for generic scenes).
    expect(svg.getAttribute('width')).toBe('392');

    const podImage = container.querySelector('[data-asset-id="kubernetes:pod"] image')!;
    expect(podImage.getAttribute('href')).toBe(syntheticIconUrl);
    expect(podImage.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');

    // Verify label starts strictly to the right of the provider icon slot (no text/icon overlap).
    const podButton = screen.getByRole('button', { name: 'Web Pod — select to inspect' });
    const iconRect = podButton.querySelector('[data-asset-id="kubernetes:pod"] rect.fill-icon-container')!;
    const labelTspan = podButton.querySelector('text tspan')!;
    const iconRight = Number(iconRect.getAttribute('x')) + Number(iconRect.getAttribute('width'));
    const labelX = Number(labelTspan.getAttribute('x'));
    expect(labelX).toBeGreaterThan(iconRight);
    expect(labelTspan.getAttribute('text-anchor')).toBe('start');

    // Status indicators render on sequence actors without recoloring the external SVG.
    expect(container.querySelector('[data-status-indicator="active"]')).toBeTruthy();
    expect(container.querySelector('[data-status-indicator="inactive"]')).toBeTruthy();

    // Runtime load error falls back to Lucide icon while keeping actor label and status.
    fireEvent.error(podImage);
    expect(container.querySelector('[data-asset-id="kubernetes:pod"]')).toBeNull();
    expect(screen.getByText('Web Pod')).toBeInTheDocument();
    expect(container.querySelector('[data-status-indicator="active"]')).toBeTruthy();
  });

  it('keeps legacy 180px actor spacing when a sequence scene has no resolved provider assets', () => {
    const { container } = render(
      <SvgSequenceScene
        scene={k8sSequenceScene}
        stateIndex={0}
        selectedNodeId={null}
        onSelectNode={() => {}}
        assetRegistry={{}}
      />,
    );
    const svg = container.querySelector('svg')!;
    // Empty registry -> all actors generic -> 2 × 180 = 360.
    expect(svg.getAttribute('width')).toBe('360');
    expect(container.querySelectorAll('image')).toHaveLength(0);
  });
});

describe('Slice 2 — Inspector and VisualizationRegion integration', () => {
  it('renders matching provider <img> in ComponentInspector and falls back to Lucide on load error', () => {
    const podNode = k8sTopologyScene.nodes.find((n) => n.id === 'pod')!;
    const { container } = render(
      <ComponentInspector
        node={podNode}
        visualContext={k8sTopologyScene.visualContext}
        assetRegistry={SYNTHETIC_REGISTRY}
        onClose={() => {}}
      />,
    );

    const img = container.querySelector('img')!;
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe(syntheticIconUrl);
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('aria-hidden')).toBe('true');

    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Web Pod' })).toBeInTheDocument();
  });

  it('keeps diagram and inspector iconography in sync when selecting a node inside VisualizationRegion', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <VisualizationRegion scene={k8sTopologyScene} assetRegistry={SYNTHETIC_REGISTRY} />,
    );

    await user.click(screen.getByRole('button', { name: 'Web Pod — select to inspect' }));
    expect(screen.getByRole('heading', { name: 'Web Pod' })).toBeInTheDocument();
    expect(container.querySelector('img')?.getAttribute('src')).toBe(syntheticIconUrl);
  });
});

describe('Slice 3 — Production Kubernetes ASSET_REGISTRY renderer integration', () => {
  it('renders real curated Kubernetes assets from the default production registry without inline data URIs', () => {
    const { container } = render(
      <SvgTopologyScene
        scene={k8sTopologyScene}
        stateIndex={0}
        selectedNodeId={null}
        onSelectNode={() => {}}
      />,
    );

    const podImg = container.querySelector('[data-asset-id="kubernetes:pod"] image')!;
    const svcImg = container.querySelector('[data-asset-id="kubernetes:service"] image')!;
    expect(podImg).toBeTruthy();
    expect(svcImg).toBeTruthy();
    expect(podImg.getAttribute('href')).toContain('pod.svg');
    expect(podImg.getAttribute('href')?.startsWith('data:')).toBe(false);
    expect(podImg.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    expect(svcImg.getAttribute('href')).toContain('svc.svg');

    // Runtime load error on a real registered asset falls back cleanly to Lucide.
    fireEvent.error(podImg);
    expect(container.querySelector('[data-asset-id="kubernetes:pod"]')).toBeNull();
    expect(screen.getByText('Web Pod')).toBeInTheDocument();
    expect(container.querySelector('[data-status-indicator="error"]')).toBeTruthy();
  });

  it('keeps generic scenes generic even when nodes reference registered Kubernetes assets', () => {
    const genericWithAssets: SceneDefinition = {
      ...k8sTopologyScene,
      visualContext: { system: 'generic' },
    };
    const { container } = render(
      <SvgTopologyScene
        scene={genericWithAssets}
        stateIndex={0}
        selectedNodeId={null}
        onSelectNode={() => {}}
      />,
    );

    expect(container.querySelectorAll('image')).toHaveLength(0);
    expect(container.querySelectorAll('g[role="button"] svg')).toHaveLength(3);
  });
});

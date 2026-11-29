import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SvgSequenceScene } from '../../engines/visualization/svg/svg-sequence-scene';
import { resolveSceneAtState } from '../../engines/visualization/types';
import { validateSceneVisuals } from '../../engines/visualization/visual-resolver';
import { apiRequestLifecycleScene } from './scenes';

const EXPECTED_STATE_IDS = [
  'overview',
  'authn-stage',
  'authz-stage',
  'admission',
  'validation-stage',
  'persist',
] as const;

function getMessageElements(edgeLabel: string): { group: SVGGElement; line: SVGLineElement } {
  const labelElement = screen.getByText(edgeLabel);
  const group = labelElement.closest('g');
  if (!group) {
    throw new Error(`Expected message <g> for "${edgeLabel}"`);
  }
  const line = group.querySelector('line');
  if (!line) {
    throw new Error(`Expected message <line> for "${edgeLabel}"`);
  }
  return { group, line };
}

describe('apiRequestLifecycleScene structural contract', () => {
  it('declares a 5-edge sequence scene with 6 distinct states matching the sequence arity invariant', () => {
    expect(apiRequestLifecycleScene.type).toBe('sequence');
    expect(apiRequestLifecycleScene.edges).toHaveLength(5);
    expect(apiRequestLifecycleScene.states).toHaveLength(apiRequestLifecycleScene.edges.length + 1);
    expect(apiRequestLifecycleScene.states).toHaveLength(6);

    const stateIds = apiRequestLifecycleScene.states.map((state) => state.id);
    expect(new Set(stateIds).size).toBe(6);
    expect(stateIds).toEqual(EXPECTED_STATE_IDS);
  });

  it('gives every state a non-empty label and description and keeps states[0] free of edge overrides', () => {
    for (const state of apiRequestLifecycleScene.states) {
      expect(state.label.trim().length, `empty label on state "${state.id}"`).toBeGreaterThan(0);
      expect(
        state.description.trim().length,
        `empty description on state "${state.id}"`,
      ).toBeGreaterThan(0);
    }

    const initialEdgeOverrides = apiRequestLifecycleScene.states[0]?.edgeOverrides;
    expect(Object.keys(initialEdgeOverrides ?? {})).toEqual([]);
  });

  it('only references existing node and edge IDs in edges and state overrides', () => {
    const nodeIds = new Set(apiRequestLifecycleScene.nodes.map((node) => node.id));
    const edgeIds = new Set(apiRequestLifecycleScene.edges.map((edge) => edge.id));

    for (const edge of apiRequestLifecycleScene.edges) {
      expect(nodeIds.has(edge.source), `unknown source "${edge.source}" on edge "${edge.id}"`).toBe(
        true,
      );
      expect(nodeIds.has(edge.target), `unknown target "${edge.target}" on edge "${edge.id}"`).toBe(
        true,
      );
    }

    for (const state of apiRequestLifecycleScene.states) {
      for (const nodeId of Object.keys(state.nodeOverrides ?? {})) {
        expect(nodeIds.has(nodeId), `unknown nodeOverride "${nodeId}" on state "${state.id}"`).toBe(
          true,
        );
      }
      for (const edgeId of Object.keys(state.edgeOverrides ?? {})) {
        expect(edgeIds.has(edgeId), `unknown edgeOverride "${edgeId}" on state "${state.id}"`).toBe(
          true,
        );
      }
    }
  });

  it('passes ADR-009 visual validation and defines an accessible description', () => {
    const validation = validateSceneVisuals(apiRequestLifecycleScene);
    expect(validation.issues).toEqual([]);
    expect(validation.valid).toBe(true);
    expect(apiRequestLifecycleScene.description?.trim().length ?? 0).toBeGreaterThan(0);
  });
});

describe('apiRequestLifecycleScene rendered SvgSequenceScene behavior', () => {
  it('renders accessible SVG metadata and uses theme tokens with zero hard-coded hex colors', () => {
    const { container, rerender } = render(
      <SvgSequenceScene
        scene={apiRequestLifecycleScene}
        stateIndex={0}
        selectedNodeId={null}
        onSelectNode={() => {}}
      />,
    );

    for (let stateIndex = 0; stateIndex <= 5; stateIndex += 1) {
      rerender(
        <SvgSequenceScene
          scene={apiRequestLifecycleScene}
          stateIndex={stateIndex}
          selectedNodeId={null}
          onSelectNode={() => {}}
        />,
      );

      expect(container.querySelector('title')?.textContent).toBe(apiRequestLifecycleScene.title);
      expect(container.querySelector('desc')?.textContent).toBe(
        apiRequestLifecycleScene.description,
      );
      expect(
        screen.getByRole('group', { name: apiRequestLifecycleScene.title }),
      ).toBeInTheDocument();
      expect(container.querySelector('[fill^="#"]')).toBeNull();
      expect(container.querySelector('[stroke^="#"]')).toBeNull();
    }
  });

  it('dims all 5 message groups with zero animated lines at stateIndex 0', () => {
    const { container } = render(
      <SvgSequenceScene
        scene={apiRequestLifecycleScene}
        stateIndex={0}
        selectedNodeId={null}
        onSelectNode={() => {}}
      />,
    );

    const { edges } = resolveSceneAtState(apiRequestLifecycleScene, 0);
    expect(edges).toHaveLength(5);

    for (const edge of edges) {
      expect(edge.label, `expected label on edge "${edge.id}"`).toBeTruthy();
      const { group, line } = getMessageElements(edge.label ?? '');
      expect(group).toHaveAttribute('opacity', '0.32');
      expect(line).not.toHaveClass('atlas-flow');
    }

    expect(container.querySelectorAll('line.atlas-flow')).toHaveLength(0);
  });

  it.each([1, 2, 3, 4, 5])(
    'renders current, past, and future message states accurately at stateIndex %i',
    (stateIndex) => {
      const state = apiRequestLifecycleScene.states[stateIndex];
      const expectedEdge = apiRequestLifecycleScene.edges[stateIndex - 1];
      expect(state, `stateIndex ${stateIndex} must map to a declared state`).toBeDefined();
      expect(expectedEdge, `edge ${stateIndex - 1} must exist`).toBeDefined();
      expect(
        Object.keys(state?.edgeOverrides ?? {}),
        `stateIndex ${stateIndex} must override only its active edge`,
      ).toEqual(expectedEdge ? [expectedEdge.id] : []);

      render(
        <SvgSequenceScene
          scene={apiRequestLifecycleScene}
          stateIndex={stateIndex}
          selectedNodeId={null}
          onSelectNode={() => {}}
        />,
      );

      const { edges } = resolveSceneAtState(apiRequestLifecycleScene, stateIndex);

      edges.forEach((edge, edgeIndex) => {
        expect(edge.label, `expected label on edge "${edge.id}"`).toBeTruthy();
        const { group, line } = getMessageElements(edge.label ?? '');

        if (edgeIndex === stateIndex - 1) {
          expect(group, `current edge ${edge.id} at state ${stateIndex}`).toHaveAttribute(
            'opacity',
            '1',
          );
          expect(line, `current edge ${edge.id} at state ${stateIndex}`).toHaveClass('atlas-flow');
        } else if (edgeIndex < stateIndex - 1) {
          expect(group, `past edge ${edge.id} at state ${stateIndex}`).toHaveAttribute(
            'opacity',
            '1',
          );
          expect(line, `past edge ${edge.id} at state ${stateIndex}`).not.toHaveClass('atlas-flow');
        } else {
          expect(group, `future edge ${edge.id} at state ${stateIndex}`).toHaveAttribute(
            'opacity',
            '0.32',
          );
          expect(line, `future edge ${edge.id} at state ${stateIndex}`).not.toHaveClass(
            'atlas-flow',
          );
        }
      });
    },
  );

  it('reaches the final persist edge (valid-etcd / "5. persist") as active at stateIndex 5 with all 5 edges reached', () => {
    expect(apiRequestLifecycleScene.states[5]?.id).toBe('persist');
    const finalEdge = apiRequestLifecycleScene.edges[4];
    expect(finalEdge?.id).toBe('valid-etcd');
    expect(finalEdge?.label).toBe('5. persist');

    render(
      <SvgSequenceScene
        scene={apiRequestLifecycleScene}
        stateIndex={5}
        selectedNodeId={null}
        onSelectNode={() => {}}
      />,
    );

    const { edges } = resolveSceneAtState(apiRequestLifecycleScene, 5);
    for (const edge of edges) {
      expect(edge.label, `expected label on edge "${edge.id}"`).toBeTruthy();
      const { group, line } = getMessageElements(edge.label ?? '');
      expect(group).toHaveAttribute('opacity', '1');
      if (edge.id === 'valid-etcd') {
        expect(line).toHaveClass('atlas-flow');
      } else {
        expect(line).not.toHaveClass('atlas-flow');
      }
    }
  });
});

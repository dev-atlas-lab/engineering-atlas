import { useId, type KeyboardEvent } from 'react';
import { cn } from '../../../lib/utils';
import { SvgVisualIcon } from '../asset-icon';
import { ASSET_REGISTRY, type VisualAssetRegistry } from '../assets/asset-registry';
import { resolveSceneAtState, type SceneDefinition } from '../types';
import { resolveNodeVisual } from '../visual-resolver';
import { edgeStyle, nodeOpacity, nodeStyle, wrapLabel } from './svg-tokens';
import { SvgLegend } from './svg-legend';

interface SvgSequenceSceneProps {
  scene: SceneDefinition;
  stateIndex: number;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  assetRegistry?: VisualAssetRegistry;
}

// Generic actor header geometry (unchanged for existing generic scenes).
const GENERIC_ACTOR = {
  gap: 180,
  width: 150,
  height: 40,
  top: 52,
  iconSize: 14,
} as const;

// Expanded actor header geometry when at least one actor renders a provider icon slot.
const PROVIDER_ACTOR = {
  gap: 196,
  width: 166,
  height: 44,
  top: 56,
  iconSize: 20,
} as const;

const ROW = 50;
const ARROW = 7;

const STATUS_DOT_FILL = {
  active: 'fill-success',
  error: 'fill-error',
  inactive: 'fill-text-muted',
} as const;

/**
 * Declarative SVG sequence renderer (ADR-008), sharing the visual language and
 * legend with the topology renderer. Actors are focusable headers with
 * lifelines; messages are arrowed rows styled by flow and emphasised at the
 * current step. Optional boundaries render as vertical bands behind the actors
 * they span (for example a trust boundary around an identity provider).
 */
export function SvgSequenceScene({
  scene,
  stateIndex,
  selectedNodeId,
  onSelectNode,
  assetRegistry = ASSET_REGISTRY,
}: SvgSequenceSceneProps) {
  const { nodes: actors, edges } = resolveSceneAtState(scene, stateIndex);
  const titleId = useId();
  const descId = useId();

  const resolvedActors = actors.map((actor) => ({
    actor,
    visual: resolveNodeVisual(actor, scene.visualContext, assetRegistry),
  }));
  const hasProviderAssets = resolvedActors.some((entry) => entry.visual.kind === 'asset');
  const geom = hasProviderAssets ? PROVIDER_ACTOR : GENERIC_ACTOR;

  const width = Math.max(actors.length * geom.gap, 320);
  const height = geom.top + edges.length * ROW + 24;
  const actorX = new Map(actors.map((actor, i) => [actor.id, i * geom.gap + geom.gap / 2]));

  function onKey(event: KeyboardEvent<SVGGElement>, id: string) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectNode(id);
    }
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-border bg-bg-subtle p-4">
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="min-w-full" role="group" aria-labelledby={titleId} aria-describedby={descId}>
          <title id={titleId}>{scene.title}</title>
          <desc id={descId}>{scene.description ?? scene.title}</desc>

          {/* Boundaries: vertical bands behind the actors they span. */}
          {(scene.boundaries ?? []).map((boundary) => {
            const xs = boundary.nodeIds.map((id) => actorX.get(id)).filter((x): x is number => x !== undefined);
            if (xs.length === 0) return null;
            const left = Math.min(...xs) - geom.width / 2 - 10;
            const right = Math.max(...xs) + geom.width / 2 + 10;
            return (
              <g key={boundary.id} aria-hidden>
                <rect x={left} y={2} width={right - left} height={height - 4} rx={10} className="fill-warning/5 stroke-warning" strokeWidth={1} strokeDasharray="5 4" />
                <text x={left + 8} y={height - 8} className="fill-warning text-[10px] font-medium">
                  {boundary.label}
                </text>
              </g>
            );
          })}

          {/* Actors with lifelines. */}
          {resolvedActors.map(({ actor, visual }) => {
            const x = actorX.get(actor.id) ?? 0;
            const selected = actor.id === selectedNodeId;
            const style = nodeStyle(actor.status, selected);
            const lines = wrapLabel(actor.label);
            const boxX = x - geom.width / 2;
            const boxY = 4;
            const iconSlot = visual.kind === 'asset' ? geom.iconSize : GENERIC_ACTOR.iconSize;
            const iconX = boxX + 10;
            const iconY = boxY + geom.height / 2 - iconSlot / 2;
            const labelX = hasProviderAssets ? boxX + 10 + geom.iconSize + 7 : x + 8;
            const labelAnchor = hasProviderAssets ? 'start' : 'middle';
            const firstLineY =
              lines.length > 1 ? boxY + geom.height / 2 - 4 : boxY + geom.height / 2 + 4;

            return (
              <g
                key={actor.id}
                role="button"
                tabIndex={0}
                aria-label={`${actor.label} — select to inspect`}
                aria-pressed={selected}
                onClick={() => onSelectNode(actor.id)}
                onKeyDown={(e) => onKey(e, actor.id)}
                className="group/actor cursor-pointer outline-none"
                opacity={nodeOpacity(actor.status)}
              >
                <line x1={x} y1={geom.top - 8} x2={x} y2={height - 8} className="stroke-border" strokeDasharray="4 4" />
                <rect
                  x={boxX - 3}
                  y={1}
                  width={geom.width + 6}
                  height={geom.height + 6}
                  rx={9}
                  className="fill-none stroke-accent opacity-0 group-focus-visible/actor:opacity-100"
                  strokeWidth={2}
                />
                <rect x={boxX} y={boxY} width={geom.width} height={geom.height} rx={7} strokeWidth={style.strokeWidth} className={cn(style.fill, style.stroke)} />
                <SvgVisualIcon
                  visual={visual}
                  x={iconX}
                  y={iconY}
                  size={iconSlot}
                  fallbackSize={GENERIC_ACTOR.iconSize}
                  iconClassName={style.icon}
                />
                <text className="fill-text text-[11px] font-medium">
                  {lines.map((line, i) => (
                    <tspan key={line} x={labelX} y={firstLineY + i * 12} textAnchor={labelAnchor}>
                      {line}
                    </tspan>
                  ))}
                </text>
                {actor.status && (
                  <circle
                    cx={boxX + geom.width - 7}
                    cy={boxY + 7}
                    r={2.75}
                    data-status-indicator={actor.status}
                    className={STATUS_DOT_FILL[actor.status]}
                  />
                )}
              </g>
            );
          })}

          {/* Messages. */}
          {edges.map((edge, i) => {
            const y = geom.top + i * ROW;
            const x1 = actorX.get(edge.source) ?? 0;
            const x2 = actorX.get(edge.target) ?? 0;
            const isPast = i < stateIndex;
            const isCurrent = i === stateIndex - 1;
            const forward = x2 >= x1;
            const style = edgeStyle(edge, isCurrent);
            const ax = forward ? x2 - 2 : x2 + 2;
            const arrow = forward
              ? `${ax},${y} ${ax - ARROW},${y - 4} ${ax - ARROW},${y + 4}`
              : `${ax},${y} ${ax + ARROW},${y - 4} ${ax + ARROW},${y + 4}`;
            const chipW = edge.label ? edge.label.length * 5.7 + 10 : 0;
            return (
              <g key={edge.id} opacity={isPast || isCurrent ? 1 : 0.32}>
                <line x1={x1} y1={y} x2={x2} y2={y} strokeWidth={style.width} strokeDasharray={style.dash} className={cn(style.stroke, style.animated && 'atlas-flow')} />
                <polygon points={arrow} className={cn('stroke-none', style.fill)} />
                {edge.label && (
                  <>
                    <rect x={(x1 + x2) / 2 - chipW / 2} y={y - 20} width={chipW} height={15} rx={3} className="fill-bg-subtle" />
                    <text x={(x1 + x2) / 2} y={y - 9} textAnchor="middle" className="fill-text-secondary text-[11px]">
                      {edge.label}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <SvgLegend scene={scene} />
    </div>
  );
}

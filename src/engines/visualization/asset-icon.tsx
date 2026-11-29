import { useState } from 'react';
import { cn } from '../../lib/utils';
import { primitiveIcons } from './primitives';
import type { ResolvedNodeVisual } from './visual-resolver';

interface SvgVisualIconProps {
  visual: ResolvedNodeVisual;
  /** Top-left X coordinate of the allocated icon slot. */
  x: number;
  /** Top-left Y coordinate of the allocated icon slot. */
  y: number;
  /** Allocated square slot size in SVG user units. */
  size: number;
  /** Fallback Lucide icon size (defaults to `size`). */
  fallbackSize?: number;
  /** Tailwind color class applied to the fallback Lucide primitive icon. */
  iconClassName: string;
}

/**
 * Renders a resolved node visual inside an SVG diagram.
 *
 * - Generic visuals render the semantic Lucide primitive icon.
 * - Resolved official assets render an external `<image href>` with
 *   `preserveAspectRatio="xMidYMid meet"` (never inlined into the host SVG DOM
 *   and never recolored via `currentColor`).
 * - On runtime load failure (`onError`), falls back cleanly to the semantic
 *   Lucide primitive without leaving an empty icon slot or introducing global state.
 */
export function SvgVisualIcon({
  visual,
  x,
  y,
  size,
  fallbackSize,
  iconClassName,
}: SvgVisualIconProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (visual.kind === 'asset' && failedUrl !== visual.asset.url) {
    const inset = visual.asset.opticalInset ?? 0;
    const slotX = Math.round(x);
    const slotY = Math.round(y);
    const imgSize = Math.max(12, size - inset * 2);
    const imgX = Math.round(slotX + inset);
    const imgY = Math.round(slotY + inset);
    const showContainer = visual.asset.darkBackdrop !== 'none';

    return (
      <g aria-hidden="true" data-visual-kind="asset" data-asset-id={visual.assetId}>
        {showContainer && (
          <rect
            x={slotX}
            y={slotY}
            width={size}
            height={size}
            rx={4}
            className="fill-icon-container"
          />
        )}
        <image
          href={visual.asset.url}
          x={imgX}
          y={imgY}
          width={imgSize}
          height={imgSize}
          preserveAspectRatio="xMidYMid meet"
          onError={() => setFailedUrl(visual.asset.url)}
        />
      </g>
    );
  }

  const Icon = primitiveIcons[visual.primitive];
  const resolvedFallbackSize = fallbackSize ?? size;
  const offset = (size - resolvedFallbackSize) / 2;

  return (
    <Icon
      x={x + offset}
      y={y + offset}
      width={resolvedFallbackSize}
      height={resolvedFallbackSize}
      className={iconClassName}
      aria-hidden="true"
    />
  );
}

interface HtmlVisualIconProps {
  visual: ResolvedNodeVisual;
  /** Tailwind classes for the fallback Lucide icon (e.g. `size-4 text-text-muted`). */
  fallbackClassName: string;
  /** Tailwind size classes for the provider asset container (default `size-5`). */
  assetClassName?: string;
}

/**
 * Renders a resolved node visual on HTML surfaces (`ComponentInspector`,
 * `ReactFlowScene`), mirroring `SvgVisualIcon`'s external-image rendering and
 * local `onError` generic fallback.
 */
export function HtmlVisualIcon({
  visual,
  fallbackClassName,
  assetClassName = 'size-5',
}: HtmlVisualIconProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (visual.kind === 'asset' && failedUrl !== visual.asset.url) {
    const showContainer = visual.asset.darkBackdrop !== 'none';
    const inset = visual.asset.opticalInset ?? 0;
    const insetClass = inset === 2 ? 'p-0.5' : inset === 1 ? 'p-[1px]' : '';

    return (
      <span
        aria-hidden="true"
        data-visual-kind="asset"
        data-asset-id={visual.assetId}
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded',
          assetClassName,
          showContainer && 'bg-icon-container',
          insetClass,
        )}
      >
        <img
          src={visual.asset.url}
          alt=""
          aria-hidden="true"
          decoding="async"
          className="size-full object-contain"
          onError={() => setFailedUrl(visual.asset.url)}
        />
      </span>
    );
  }

  const Icon = primitiveIcons[visual.primitive];
  return <Icon className={fallbackClassName} aria-hidden="true" />;
}

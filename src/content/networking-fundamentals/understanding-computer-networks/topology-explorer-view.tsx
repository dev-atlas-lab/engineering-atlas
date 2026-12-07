import type { ReactNode } from 'react';
import { cn } from '../../../lib/utils';
import type {
  NetworkTopologyKind,
  PacketHopVerdict,
  TopologyExplorerState,
} from './topology-explorer-simulation';

const TOPOLOGY_LABELS: Record<NetworkTopologyKind, string> = {
  star: 'Star (Central Switch)',
  mesh: 'Full Mesh',
  bus: 'Shared Bus (Legacy)',
  ring: 'Unidirectional Ring',
  'leaf-spine': 'Leaf-Spine (Datacenter Clos)',
};

const HOP_VERDICT_TEXT: Record<PacketHopVerdict, string> = {
  forwarded: 'Forwarded',
  rerouted: 'Rerouted (Surviving Path)',
  delivered: 'Delivered',
  dropped: 'Dropped',
};

const HOP_VERDICT_CLASS: Record<PacketHopVerdict, string> = {
  forwarded: 'text-text-secondary',
  rerouted: 'text-accent',
  delivered: 'text-success',
  dropped: 'text-error',
};

export function renderTopologyExplorerState(state: TopologyExplorerState): ReactNode {
  const { config } = state;

  return (
    <div className="space-y-4 text-[13px]">
      {/* Summary telemetry bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-text">{TOPOLOGY_LABELS[config.topology]}</span>
          <span className="text-text-muted">·</span>
          <span className="text-text-secondary">{config.nodeCount} hosts</span>
          <span className="text-text-muted">·</span>
          <span className="font-mono text-[12px] text-accent">
            {config.linkBandwidthMbps.toLocaleString()} Mbps / {config.distanceKm.toLocaleString()} km
          </span>
        </div>
        <span className="rounded bg-bg-subtle px-2 py-0.5 font-mono text-[11px] text-text-secondary">
          Step {state.stage} / 4
        </span>
      </div>

      {state.stage === 0 && (
        <div className="rounded-md border border-border bg-surface p-3 text-text-secondary">
          <p className="font-medium text-text">Ready to build and test {TOPOLOGY_LABELS[config.topology]}</p>
          <p className="mt-1 text-text-muted">
            Use the timeline controls below to step through (1) cabling &amp; link formula calculation, (2) fault
            injection, (3) packet path tracing from Client A to Server B, and (4) RTT vs. throughput physics.
          </p>
        </div>
      )}

      {/* Stage >= 1: Topology & Cabling Blueprint */}
      {state.stage >= 1 && (
        <div className="rounded-md border border-border bg-surface p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
              1. Topology Blueprint &amp; Cabling Scale
            </h4>
            <span
              className={cn(
                'rounded px-2 py-0.5 text-[11px] font-medium',
                state.hasFabricSpof
                  ? 'border border-warning/40 bg-warning/10 text-warning'
                  : 'border border-success/40 bg-success/10 text-success',
              )}
            >
              {state.hasFabricSpof ? 'Contains Fabric SPOF' : 'Redundant Multi-Path'}
            </span>
          </div>
          <p className="text-text">{state.topologySummary}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded border border-border bg-bg-subtle px-2.5 py-1.5">
              <span className="block text-[11px] text-text-muted">Link Scaling Formula</span>
              <span className="font-mono text-[12px] text-text">{state.linkFormulaLabel}</span>
            </div>
            <div className="rounded border border-border bg-bg-subtle px-2.5 py-1.5">
              <span className="block text-[11px] text-text-muted">Switching Hardware</span>
              <span className="font-mono text-[12px] text-text">
                {state.switchingDevicesCount === 0
                  ? '0 dedicated switches (peer/shared links)'
                  : `${state.switchingDevicesCount} switching node(s)`}
              </span>
            </div>
          </div>
          <p className="text-[12px] text-text-secondary">{state.spofExplanation}</p>
        </div>
      )}

      {/* Stage >= 2: Fault Injection & Blast Radius */}
      {state.stage >= 2 && (
        <div className="rounded-md border border-border bg-surface p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
              2. Fault Status &amp; Blast Radius
            </h4>
            <span className="font-mono text-[12px] text-text">
              Active Links: {state.activeLinks} / {state.totalLinks} · Reachable Hosts: {state.reachableHostCount} /{' '}
              {config.nodeCount}
            </span>
          </div>
          <p className="text-text-secondary">{state.faultSummary}</p>
          <div className="flex items-center justify-between rounded border border-border bg-bg-subtle px-2.5 py-1.5 text-[12px]">
            <span className="text-text-muted">Outage Blast Radius (Isolated Endpoints)</span>
            <span
              className={cn(
                'font-mono font-semibold',
                state.blastRadiusPercent === 0 ? 'text-success' : 'text-error',
              )}
            >
              {state.blastRadiusPercent}%
            </span>
          </div>
        </div>
      )}

      {/* Stage >= 3: Hop-by-Hop Packet Trace */}
      {state.stage >= 3 && (
        <div className="rounded-md border border-border bg-surface p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
              3. Packet Trace: Client A (Host-1) &rarr; Server B (Host-{config.nodeCount})
            </h4>
            <span className="text-[11px] text-text-muted">
              Standby Alternate Paths: <strong className="text-text">{state.alternatePathsAvailable}</strong>
            </span>
          </div>
          <ol className="space-y-1.5">
            {state.packetHops.map((hop) => (
              <li
                key={`${hop.hopNumber}-${hop.from}-${hop.to}`}
                className="rounded border border-border bg-bg-subtle px-3 py-2"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium text-text">
                    Hop {hop.hopNumber}: {hop.from} &rarr; {hop.to}
                  </span>
                  <span className={cn('text-[12px] font-semibold', HOP_VERDICT_CLASS[hop.verdict])}>
                    {HOP_VERDICT_TEXT[hop.verdict]}
                  </span>
                </div>
                <p className="mt-0.5 text-[12px] text-text-secondary">{hop.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Stage >= 4: RTT Delay Components & Effective Throughput */}
      {state.stage >= 4 && state.delayBreakdown && (
        <div className="rounded-md border border-border bg-surface p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
              4. End-to-End Performance &amp; Delay Physics
            </h4>
            <span
              className={cn(
                'rounded px-2 py-0.5 text-[12px] font-semibold',
                state.deliveryStatus === 'delivered'
                  ? 'border border-success/40 bg-success/10 text-success'
                  : 'border border-error/40 bg-error/10 text-error',
              )}
            >
              {state.deliveryStatus === 'delivered' ? 'Packet Delivered' : 'Packet Dropped (Unreachable)'}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded border border-border bg-bg-subtle p-2.5">
              <span className="block text-[11px] text-text-muted">Total Round-Trip Time (RTT)</span>
              <span className="font-mono text-[15px] font-semibold text-text">
                {state.delayBreakdown.totalRttMs !== null ? `${state.delayBreakdown.totalRttMs} ms` : '∞ (Dropped)'}
              </span>
              <span className="mt-0.5 block text-[11px] text-text-secondary">
                Prop: {state.delayBreakdown.rttPropagationMs} ms · Tx: {state.delayBreakdown.rttSerializationMs} ms ·
                Sw/Q: {state.delayBreakdown.rttSwitchingAndQueueMs} ms
              </span>
            </div>

            <div className="rounded border border-border bg-bg-subtle p-2.5">
              <span className="block text-[11px] text-text-muted">Single-Flow Goodput</span>
              <span className="font-mono text-[15px] font-semibold text-accent">
                {state.effectiveThroughputMbps.toLocaleString()} Mbps
              </span>
              <span className="mt-0.5 block text-[11px] text-text-secondary">
                Raw link rate: {config.linkBandwidthMbps.toLocaleString()} Mbps
              </span>
            </div>

            <div className="rounded border border-border bg-bg-subtle p-2.5">
              <span className="block text-[11px] text-text-muted">Aggregate Fabric Capacity</span>
              <span className="font-mono text-[15px] font-semibold text-text">
                {state.aggregateFabricMbps.toLocaleString()} Mbps
              </span>
              <span className="mt-0.5 block text-[11px] text-text-secondary">
                Concurrent non-blocking throughput
              </span>
            </div>
          </div>

          <p className="rounded border border-border bg-bg-subtle px-3 py-2 text-[12px] text-text-secondary">
            <strong className="text-text">Bandwidth vs. Latency Insight:</strong> {state.bandwidthVsLatencyInsight}
          </p>
        </div>
      )}
    </div>
  );
}

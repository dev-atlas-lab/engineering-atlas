import type { ReactNode } from 'react';
import type { ArpPacketForwardingState, DeliveryStatus } from './arp-packet-forwarding-simulation';

function statusBadge(status: DeliveryStatus): { label: string; className: string } {
  switch (status) {
    case 'delivered':
      return {
        label: 'Delivered',
        className: 'border-success/50 bg-success/10 text-success',
      };
    case 'dropped-no-gateway':
    case 'dropped-ttl-exceeded':
      return {
        label: status === 'dropped-no-gateway' ? 'Dropped · No Gateway' : 'Dropped · TTL Expired',
        className: 'border-error/50 bg-error/10 text-error',
      };
    case 'in-transit':
      return {
        label: 'In Transit',
        className: 'border-accent/50 bg-accent/10 text-accent',
      };
    case 'pending':
      return {
        label: 'Ready (Initial State)',
        className: 'border-border bg-bg-muted text-text-secondary',
      };
  }
}

function HeaderField({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-border/60 py-1 last:border-b-0">
      <dt className="text-[12px] text-text-muted">{label}</dt>
      <dd className={`font-mono text-[12px] ${highlight ? 'font-semibold text-accent' : 'text-text'}`}>{value}</dd>
    </div>
  );
}

export function renderArpPacketForwardingState(state: ArpPacketForwardingState): ReactNode {
  const badge = statusBadge(state.deliveryStatus);

  return (
    <div className="space-y-4 text-[13px]">
      {/* Simulation Location & Outcome Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2">
        <div>
          <span className="text-[11px] uppercase tracking-wide text-text-muted">Simulated Packet Location</span>
          <p className="font-medium text-text">{state.currentLocation}</p>
          {state.subnetCalculation && (
            <p className="mt-0.5 font-mono text-[11px] text-text-secondary">{state.subnetCalculation}</p>
          )}
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}>
          {badge.label}
        </span>
      </div>

      {state.failureReason && (
        <div role="alert" className="rounded-md border border-error/60 bg-error/5 px-3 py-2 text-[12px] text-text">
          <p className="font-medium text-error">{state.failureReason}</p>
          {state.icmpErrorGenerated && (
            <p className="mt-1 font-mono text-[11px] text-text-secondary">Control Plane: {state.icmpErrorGenerated}</p>
          )}
        </div>
      )}

      {/* Frame & Packet Header Inspector */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-3">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-[12px] font-semibold text-text">Layer 2 · Ethernet II Frame Header</h4>
            <span className="font-mono text-[11px] text-text-muted">Hop-local (rewritten per router)</span>
          </div>
          <dl>
            <HeaderField
              label="srcMAC"
              value={state.frame.srcMAC ?? '(unframed / stripped)'}
              highlight={state.headerRewrittenByRouter}
            />
            <HeaderField
              label="dstMAC"
              value={state.frame.dstMAC ?? '(unframed / stripped)'}
              highlight={state.headerRewrittenByRouter}
            />
            <HeaderField label="EtherType" value={state.frame.etherType} />
            <HeaderField label="FCS (CRC-32)" value={state.frame.fcsStatus} />
          </dl>
          {state.previousHopFrame && (
            <p className="mt-2 rounded border border-border bg-bg-subtle px-2 py-1 font-mono text-[11px] text-text-secondary">
              Prior hop ({state.previousHopFrame.link}) stripped: {state.previousHopFrame.srcMAC} →{' '}
              {state.previousHopFrame.dstMAC}
            </p>
          )}
        </div>

        <div className="rounded-md border border-border bg-surface p-3">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-[12px] font-semibold text-text">Layer 3 · IPv4 Packet & Next-Hop</h4>
            <span className="font-mono text-[11px] text-text-muted">
              {state.icmpErrorGenerated ? 'Router-originated ICMP error' : 'End-to-end IPs preserved'}
            </span>
          </div>
          <dl>
            <HeaderField label="srcIP" value={state.packet.srcIP} />
            <HeaderField label="dstIP" value={state.packet.dstIP} />
            <HeaderField
              label="TTL"
              value={String(state.packet.ttl)}
              highlight={state.packet.ttl !== state.initialTtl}
            />
            <HeaderField label="Protocol" value={state.packet.protocol} />
            <HeaderField label="nextHop" value={state.nextHop ?? '(pending lookup)'} highlight={state.nextHop !== null} />
          </dl>
        </div>
      </div>

      {/* ARP Caches & Switch MAC Tables */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-md border border-border bg-surface p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <h4 className="text-[12px] font-semibold text-text">ARP Neighbor Caches</h4>
            <span className="font-mono text-[11px] text-text-muted">Exchanges: {state.arpExchangeCount}</span>
          </div>
          {state.lastArpNote && <p className="mb-2 text-[11px] text-text-secondary">{state.lastArpNote}</p>}
          <div className="space-y-2">
            <div>
              <p className="text-[11px] font-medium text-text-secondary">Host A (10.0.1.10)</p>
              {state.hostAArpCache.length === 0 ? (
                <p className="font-mono text-[11px] text-text-muted">(empty ARP cache)</p>
              ) : (
                <ul className="mt-0.5 space-y-0.5 font-mono text-[11px] text-text">
                  {state.hostAArpCache.map((entry) => (
                    <li key={`${entry.interface}-${entry.ip}`}>
                      {entry.ip} → {entry.mac} [{entry.interface} · {entry.state}]
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="text-[11px] font-medium text-text-secondary">Router R1 (eth0 10.0.1.1 / eth1 10.0.2.1)</p>
              {state.routerR1ArpCache.length === 0 ? (
                <p className="font-mono text-[11px] text-text-muted">(empty ARP cache)</p>
              ) : (
                <ul className="mt-0.5 space-y-0.5 font-mono text-[11px] text-text">
                  {state.routerR1ArpCache.map((entry) => (
                    <li key={`${entry.interface}-${entry.ip}`}>
                      {entry.ip} → {entry.mac} [{entry.interface} · {entry.state}]
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface p-3">
          <h4 className="mb-2 text-[12px] font-semibold text-text">Switch CAM / MAC Address Tables</h4>
          <div className="space-y-2">
            <div>
              <p className="text-[11px] font-medium text-text-secondary">Switch SW1 · Subnet A (VLAN 10)</p>
              {state.sw1MacTable.length === 0 ? (
                <p className="font-mono text-[11px] text-text-muted">(empty — unknown unicasts flood)</p>
              ) : (
                <ul className="mt-0.5 space-y-0.5 font-mono text-[11px] text-text">
                  {state.sw1MacTable.map((entry) => (
                    <li key={`sw1-${entry.mac}`}>
                      {entry.mac} → {entry.port} ({entry.learnedHow})
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="text-[11px] font-medium text-text-secondary">Switch SW2 · Subnet B (VLAN 20)</p>
              {state.sw2MacTable.length === 0 ? (
                <p className="font-mono text-[11px] text-text-muted">(empty — unknown unicasts flood)</p>
              ) : (
                <ul className="mt-0.5 space-y-0.5 font-mono text-[11px] text-text">
                  {state.sw2MacTable.map((entry) => (
                    <li key={`sw2-${entry.mac}`}>
                      {entry.mac} → {entry.port} ({entry.learnedHow})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Router R1 Routing Table */}
      <div className="rounded-md border border-border bg-surface p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[12px] font-semibold text-text">Router R1 Routing Table (Longest-Prefix Match)</h4>
          <span className="font-mono text-[11px] text-text-muted">
            {state.lpmSelectedPrefix ? `Selected: ${state.lpmSelectedPrefix}` : 'Not traversed yet'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-border text-[11px] text-text-muted">
                <th className="py-1 pr-3 font-medium">Prefix</th>
                <th className="py-1 pr-3 font-medium">Type</th>
                <th className="py-1 pr-3 font-medium">Next Hop</th>
                <th className="py-1 pr-3 font-medium">Egress If</th>
                <th className="py-1 font-medium">LPM Evaluation</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {state.routerRoutingTable.map((route) => (
                <tr
                  key={route.prefix}
                  className={`border-b border-border/50 last:border-b-0 ${
                    route.selectedByLpm ? 'bg-accent/10 font-semibold text-text' : 'text-text-secondary'
                  }`}
                >
                  <td className="py-1 pr-3">{route.prefix}</td>
                  <td className="py-1 pr-3">{route.routeType}</td>
                  <td className="py-1 pr-3">{route.nextHop}</td>
                  <td className="py-1 pr-3">{route.interface}</td>
                  <td className="py-1 font-sans text-[11px]">
                    {route.selectedByLpm
                      ? `Winner (/${route.prefixLength} longest match)`
                      : route.matched
                        ? `Candidate match (/${route.prefixLength} shorter)`
                        : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

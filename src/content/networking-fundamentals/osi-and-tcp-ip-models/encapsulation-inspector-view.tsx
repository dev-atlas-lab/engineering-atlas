import type { ReactNode } from 'react';
import type {
  EncapsulationInspectorState,
  EncapsulationUnit,
} from './encapsulation-inspector-simulation';

const OSI_STACK_ROWS = [
  { id: 'L7', label: 'L7 · Application', pdu: 'Data' },
  { id: 'L6', label: 'L6 · Presentation', pdu: 'Data / Record' },
  { id: 'L5', label: 'L5 · Session', pdu: 'Data' },
  { id: 'L4', label: 'L4 · Transport', pdu: 'Segment / Datagram' },
  { id: 'L3', label: 'L3 · Network', pdu: 'Packet' },
  { id: 'L2', label: 'L2 · Data Link', pdu: 'Frame' },
  { id: 'L1', label: 'L1 · Physical', pdu: 'Bits' },
] as const;

const TCPIP_STACK_ROWS = [
  { id: 'Application', label: '4 · Application (OSI L5–L7)', pdu: 'Data / TLS Record' },
  { id: 'Transport', label: '3 · Transport (OSI L4)', pdu: 'Segment / Datagram' },
  { id: 'Internet', label: '2 · Internet (OSI L3)', pdu: 'Packet' },
  { id: 'Link', label: '1 · Link / Network Access (OSI L1–L2)', pdu: 'Frame & Bits' },
] as const;

function locationBadgeText(location: EncapsulationInspectorState['location']): string {
  switch (location) {
    case 'sender-host':
      return 'Client Host (10.10.1.25)';
    case 'sender-lan-wire':
      return 'LAN 1 Wire (Client → Router R1)';
    case 'transit-router':
      return 'Router R1 Control Plane (MTU Gate)';
    case 'server-lan-wire':
      return 'WAN / Server Segment Wire (Router R1 → Server)';
    case 'receiver-host':
      return 'Destination Server (203.0.113.50)';
  }
}

function unitBadgeClasses(unit: EncapsulationUnit): string {
  if (unit.role === 'payload') {
    return 'border-success/50 bg-success/10 text-text';
  }
  if (unit.role === 'trailer') {
    return unit.mutatedAtRouter
      ? 'border-warning/60 bg-warning/10 text-text'
      : 'border-border bg-surface text-text';
  }
  if (unit.mutatedAtRouter) {
    return 'border-warning/60 bg-warning/10 text-text';
  }
  return 'border-accent/40 bg-accent/10 text-text';
}

export function renderEncapsulationInspectorState(state: EncapsulationInspectorState): ReactNode {
  const isOsi = state.modelView === 'osi';

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border bg-surface px-3 py-2 text-[12px] text-text-secondary">
        <span className="font-medium text-text">Deterministic Conceptual Simulation:</span> Byte counts
        model standard header sizes (14 B Ethernet II + 4 B FCS, 20 B IPv4 without options, 20 B TCP /
        8 B UDP, 22 B TLS 1.3 AEAD framing). Real <code className="font-mono">pcap</code> captures may
        include additional TCP options (such as 12 B Timestamps) or VLAN tags (4 B 802.1Q).
      </div>

      {/* Summary metrics bar */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[11px] uppercase tracking-wide text-text-muted">Location</div>
          <div className="mt-0.5 text-[12px] font-medium text-text">
            {locationBadgeText(state.location)}
          </div>
        </div>
        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[11px] uppercase tracking-wide text-text-muted">Current PDU</div>
          <div className="mt-0.5 font-mono text-[12px] font-semibold text-accent">
            {state.currentPdu}
          </div>
        </div>
        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[11px] uppercase tracking-wide text-text-muted">Bytes at Stage</div>
          <div className="mt-0.5 font-mono text-[12px] font-medium text-text">
            {state.totalBytesAtStage} B{' '}
            <span className="text-text-muted">(+{state.overheadBytesAtStage} B hdr/trl)</span>
          </div>
        </div>
        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[11px] uppercase tracking-wide text-text-muted">L3 Packet vs MTU</div>
          <div
            className={`mt-0.5 font-mono text-[12px] font-medium ${
              state.mtu.exceedsMtu ? 'text-warning' : 'text-success'
            }`}
          >
            {state.mtu.ipPacketBytes} B / {state.mtu.linkMtu} B
          </div>
        </div>
        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[11px] uppercase tracking-wide text-text-muted">Outcome</div>
          <div className="mt-0.5 text-[12px] font-medium">
            {state.mtu.droppedByMtu ? (
              <span className="text-error">Dropped (ICMP DF=1)</span>
            ) : state.deliveredToApplication ? (
              <span className="text-success">Delivered to Socket</span>
            ) : state.mtu.fragmentedAtRouter ? (
              <span className="text-warning">Fragmented ({state.mtu.fragmentCount}x)</span>
            ) : (
              <span className="text-text-secondary">In Transit</span>
            )}
          </div>
        </div>
      </div>

      {/* Alert banners for MTU drop or fragmentation */}
      {state.mtu.icmpError && (
        <div className="rounded-md border border-error/50 bg-error/10 px-3 py-2.5 text-[13px] text-error">
          <div className="font-semibold">{state.mtu.icmpError}</div>
          <p className="mt-1 text-[12px] text-text-secondary">
            Router R1 cannot forward a {state.mtu.ipPacketBytes}-byte IPv4 packet onto a{' '}
            {state.mtu.linkMtu}-byte link when <code className="font-mono">DF=1</code>. Reduce the
            application payload, raise the link MTU, or uncheck <code className="font-mono">DF=1</code>{' '}
            to compare router fragmentation vs. Path MTU Discovery.
          </p>
        </div>
      )}

      {state.mtu.fragmentedAtRouter && (
        <div className="rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-[12px] text-text">
          <span className="font-semibold text-warning">IPv4 Fragmentation Active (DF=0):</span> Router
          R1 split the {state.mtu.ipPacketBytes} B packet into{' '}
          <span className="font-mono font-semibold">{state.mtu.fragmentCount}</span> IPv4 fragments so
          each fits within {state.mtu.linkMtu} B. Notice that modern stacks prefer{' '}
          <code className="font-mono">DF=1</code> + PMTUD (and IPv6 removes router fragmentation
          entirely).
        </div>
      )}

      {/* Layer Stack + Nested Wire Frame */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-md border border-border bg-surface p-3 lg:col-span-4">
          <h4 className="mb-2 text-[12px] font-semibold text-text">
            {isOsi ? 'OSI 7-Layer Stack Activity' : 'TCP/IP 4-Layer Stack Activity'}
          </h4>
          <div className="space-y-1.5">
            {isOsi
              ? OSI_STACK_ROWS.map((row) => {
                  const active = state.activeOsiLayers.includes(row.id);
                  return (
                    <div
                      key={row.id}
                      className={`flex items-center justify-between rounded border px-2.5 py-1.5 text-[12px] ${
                        active
                          ? 'border-accent bg-accent/10 font-medium text-text'
                          : 'border-border-subtle bg-bg-subtle text-text-muted'
                      }`}
                    >
                      <span>{row.label}</span>
                      <span className="font-mono text-[11px]">{row.pdu}</span>
                    </div>
                  );
                })
              : TCPIP_STACK_ROWS.map((row) => {
                  const active = state.activeTcpIpLayers.includes(row.id);
                  return (
                    <div
                      key={row.id}
                      className={`flex items-center justify-between rounded border px-2.5 py-2 text-[12px] ${
                        active
                          ? 'border-accent bg-accent/10 font-medium text-text'
                          : 'border-border-subtle bg-bg-subtle text-text-muted'
                      }`}
                    >
                      <span>{row.label}</span>
                      <span className="font-mono text-[11px]">{row.pdu}</span>
                    </div>
                  );
                })}
          </div>
        </div>

        {/* Visual Nested Header / Payload / Trailer Stack */}
        <div className="rounded-md border border-border bg-surface p-3 lg:col-span-8">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-[12px] font-semibold text-text">
              Nested Wire Structure (Outer Frame → Inner Payload → Trailer)
            </h4>
            <span className="text-[11px] text-text-muted">
              Amber = rewritten at Router R1
            </span>
          </div>

          {state.unitsOnStack.length === 0 ? (
            <div className="rounded border border-dashed border-border px-3 py-6 text-center text-[12px] text-text-muted">
              {state.mtu.droppedByMtu
                ? 'No frame delivered to destination — packet was dropped at Router R1 MTU gate.'
                : 'Step forward to watch headers and trailers wrap the payload.'}
            </div>
          ) : (
            <div className="flex flex-wrap items-stretch gap-2">
              {state.unitsOnStack.map((unit) => (
                <div
                  key={unit.id}
                  className={`flex min-w-[125px] flex-1 flex-col justify-between rounded-md border px-2.5 py-2 ${unitBadgeClasses(
                    unit,
                  )}`}
                >
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
                      {isOsi ? unit.osiLayer : `TCP/IP: ${unit.tcpIpLayer}`}
                    </div>
                    <div className="mt-0.5 text-[12px] font-semibold">{unit.protocolName}</div>
                  </div>
                  <div className="mt-2 flex items-center justify-between font-mono text-[11px]">
                    <span>{unit.bytes} B</span>
                    <span className="uppercase text-text-secondary">{unit.role}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Router Hop Diff Table when Router R1 has processed the frame */}
          {state.routerRewrite && (
            <div className="mt-3 rounded-md border border-border-subtle bg-bg-subtle p-2.5 text-[12px]">
              <div className="mb-1.5 font-semibold text-text">
                Router R1 Hop Diff: What Changed vs. What Stayed Intact
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                <div className="rounded border border-warning/40 bg-surface px-2 py-1.5">
                  <div className="text-[11px] font-semibold text-warning">
                    Rewritten Per Hop (L2 Frame + L3 TTL)
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
                    SrcMAC: {state.routerRewrite.ingressSrcMac} → {state.routerRewrite.egressSrcMac}
                  </div>
                  <div className="font-mono text-[11px] text-text-secondary">
                    DstMAC: {state.routerRewrite.ingressDstMac} → {state.routerRewrite.egressDstMac}
                  </div>
                  <div className="font-mono text-[11px] text-text-secondary">
                    IPv4 TTL: {state.routerRewrite.ingressTtl} → {state.routerRewrite.egressTtl} · FCS:{' '}
                    {state.routerRewrite.ingressFcs} → {state.routerRewrite.egressFcs}
                  </div>
                </div>
                <div className="rounded border border-success/40 bg-surface px-2 py-1.5">
                  <div className="text-[11px] font-semibold text-success">
                    Preserved End-to-End (L3 Identities + L4 Socket)
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
                    IP: {state.routerRewrite.preservedSrcIp} → {state.routerRewrite.preservedDstIp}
                  </div>
                  <div className="font-mono text-[11px] text-text-secondary">
                    Ports: {state.routerRewrite.preservedSrcPort} →{' '}
                    {state.routerRewrite.preservedDstPort}
                  </div>
                  <div className="text-[11px] text-text-muted">
                    Pure routing never modifies end-to-end IP addresses or transport ports (unlike NAT).
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Field-by-Field Header & Trailer Inspector */}
      {state.unitsOnStack.length > 0 && (
        <div className="rounded-md border border-border bg-surface p-3">
          <h4 className="mb-2 text-[12px] font-semibold text-text">
            Field-by-Field Header & Trailer Inspector
          </h4>
          <div className="space-y-2.5">
            {state.unitsOnStack.map((unit) => (
              <div key={unit.id} className="rounded border border-border-subtle bg-bg-subtle p-2.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-text">
                    {unit.protocolName}{' '}
                    <span className="font-normal text-text-secondary">
                      ({isOsi ? unit.osiLayer : `TCP/IP ${unit.tcpIpLayer}`})
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-text-secondary">{unit.bytes} bytes</span>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {unit.fields.map((field) => (
                    <div
                      key={field.name}
                      className={`rounded border px-2 py-1.5 text-[11px] ${
                        field.changedAtRouter
                          ? 'border-warning/50 bg-warning/5'
                          : 'border-border bg-surface'
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium text-text">
                        <span>{field.name}</span>
                        <span className="font-mono text-[10px] text-text-muted">
                          {field.bitsOrBytes}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-accent">{field.value}</div>
                      <div className="mt-0.5 text-text-secondary">{field.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import type { ReactNode } from 'react';
import type {
  HttpRequestLifecycleState,
  LifecycleStageId,
} from './http-request-lifecycle-simulation';

const ORDERED_STAGES: readonly { id: LifecycleStageId; short: string }[] = [
  { id: 'dns-lookup', short: '1. DNS' },
  { id: 'gateway-arp', short: '2. ARP' },
  { id: 'tcp-handshake', short: '3. TCP' },
  { id: 'tls-handshake', short: '4. TLS' },
  { id: 'http-request', short: '5. HTTP Req' },
  { id: 'router-hop', short: '6. Router' },
  { id: 'server-decapsulation', short: '7. Server' },
  { id: 'http-response', short: '8. HTTP Resp' },
];

export function renderHttpRequestLifecycleState(state: HttpRequestLifecycleState): ReactNode {
  const activeStageIdx = ORDERED_STAGES.findIndex((s) => s.id === state.stage);

  return (
    <div className="space-y-4">
      {/* Explicit Conceptual vs Real Wire Capture (pcap) Distinction Banner */}
      <div className="rounded-md border border-info/40 bg-info/5 px-3 py-2 text-[12px] text-text-secondary">
        <span className="font-semibold text-text">
          Conceptual Walkthrough vs. Real <code className="font-mono">pcap</code> Wire Capture:
        </span>{' '}
        This simulation isolates one logical exchange per stage so you can inspect every header cleanly.
        In a real <code className="font-mono">tcpdump</code> / Wireshark capture, TCP payloads split across
        1460-byte MSS segments, TLS 1.3 encrypts certificates and HTTP bodies into opaque{' '}
        <code className="font-mono">0x17</code> records, and parallel DNS A/AAAA queries overlap on the
        wire. See the <span className="font-medium text-text">Wire / pcap Reality</span> note at each
        stage.
      </div>

      {/* Stage progress ribbon */}
      <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
        {ORDERED_STAGES.map((item, idx) => {
          const isCurrent = item.id === state.stage;
          const failedIdx = state.failure
            ? ORDERED_STAGES.findIndex((s) => s.id === state.failure?.failedStage)
            : -1;
          const isFailedHere = state.failure?.failedStage === item.id;
          const isPassed = activeStageIdx > idx && (failedIdx === -1 || idx < failedIdx);
          let style = 'border-border-subtle bg-bg-subtle text-text-muted';
          if (isFailedHere) {
            style = 'border-error bg-error/10 font-semibold text-error';
          } else if (isCurrent) {
            style = 'border-accent bg-accent/10 font-semibold text-accent';
          } else if (isPassed) {
            style = 'border-success/40 bg-success/5 text-text';
          }
          return (
            <div
              key={item.id}
              className={`rounded border px-2 py-1.5 text-center text-[11px] ${style}`}
            >
              {item.short}
            </div>
          );
        })}
      </div>

      {/* Connection & Resolution State Summary */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="rounded-md border border-border bg-surface px-2.5 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Resolved IP</div>
          <div className="mt-0.5 font-mono text-[12px] font-medium text-text">
            {state.resolvedServerIp ?? 'Unresolved'}
          </div>
        </div>
        <div className="rounded-md border border-border bg-surface px-2.5 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Gateway MAC</div>
          <div className="mt-0.5 font-mono text-[11px] font-medium text-text">
            {state.resolvedGatewayMac ?? 'Unresolved'}
          </div>
        </div>
        <div className="rounded-md border border-border bg-surface px-2.5 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">TCP State</div>
          <div className="mt-0.5 font-mono text-[12px] font-medium text-text">{state.tcpState}</div>
        </div>
        <div className="rounded-md border border-border bg-surface px-2.5 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">TLS Session</div>
          <div
            className={`mt-0.5 font-mono text-[11px] font-medium ${
              state.tlsState === 'ESTABLISHED_TLS13'
                ? 'text-success'
                : state.tlsState === 'ALERT_CERT_EXPIRED'
                  ? 'text-error'
                  : state.tlsState === 'NOT_APPLICABLE'
                    ? 'text-warning'
                    : 'text-text-secondary'
            }`}
          >
            {state.tlsState}
          </div>
        </div>
        <div className="rounded-md border border-border bg-surface px-2.5 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Wire Packets</div>
          <div className="mt-0.5 font-mono text-[12px] font-medium text-text">
            {state.wirePacketsEmitted}{' '}
            <span className="text-[11px] text-text-muted">
              {state.httpStatus ? `· HTTP ${state.httpStatus}` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Failure Diagnostic Banner */}
      {state.failure && (
        <div className="rounded-md border border-error/50 bg-error/10 px-3 py-2.5 text-[12px]">
          <div className="font-semibold text-error">{state.failure.headline}</div>
          <div className="mt-0.5 text-text">
            <span className="font-medium">Originating Layer:</span> {state.failure.osiLayer}
          </div>
          <div className="mt-1 text-text-secondary">
            <span className="font-medium text-text">Triage Action:</span>{' '}
            {state.failure.diagnosticHint}
          </div>
        </div>
      )}

      {/* Stage Header & Payload Inspector */}
      <div className="rounded-md border border-border bg-surface p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[12px] font-semibold text-text">
            Stage Header & Payload Inspector ({state.currentExchange.direction})
          </h4>
          <span className="rounded bg-bg-subtle px-2 py-0.5 font-mono text-[11px] text-accent">
            {state.currentExchange.activeOsiLayers}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded border border-border-subtle bg-bg-subtle px-2.5 py-2 text-[12px]">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
              Layer 2 · Ethernet / ARP
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-text">
              {state.currentExchange.l2Summary}
            </div>
          </div>
          <div className="rounded border border-border-subtle bg-bg-subtle px-2.5 py-2 text-[12px]">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
              Layer 3 · IPv4 Routing
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-text">
              {state.currentExchange.l3Summary}
            </div>
          </div>
          <div className="rounded border border-border-subtle bg-bg-subtle px-2.5 py-2 text-[12px]">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
              Layer 4 · Transport (TCP / UDP)
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-text">
              {state.currentExchange.l4Summary}
            </div>
          </div>
          <div className="rounded border border-border-subtle bg-bg-subtle px-2.5 py-2 text-[12px]">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
              Layers 5–7 · TLS & Application Payload
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-text">
              {state.currentExchange.upperPayloadSummary}
            </div>
          </div>
        </div>

        <div className="mt-2.5 rounded border border-border bg-bg-subtle px-2.5 py-2 text-[12px] text-text-secondary">
          <span className="font-semibold text-text">Wire / pcap Reality:</span>{' '}
          {state.currentExchange.wireVisibilityNote}
        </div>
      </div>

      {/* Chronological Event Log */}
      <div className="rounded-md border border-border bg-surface p-3">
        <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
          Chronological Trace Log
        </h4>
        <ul className="space-y-1 text-[12px] text-text-secondary">
          {state.timelineNotes.map((entry, idx) => (
            <li key={idx} className="font-mono">
              {entry}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

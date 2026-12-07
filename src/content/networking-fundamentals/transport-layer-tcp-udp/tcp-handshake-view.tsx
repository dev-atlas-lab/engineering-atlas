import type { ReactNode } from 'react';
import { cn } from '../../../lib/utils';
import type {
  SegmentVerdict,
  TcpHandshakeState,
  TcpSimulationOutcome,
} from './tcp-handshake-simulation';

const verdictBadgeClass: Record<SegmentVerdict, string> = {
  delivered: 'border-success/40 bg-success/10 text-success',
  retransmitted: 'border-warning/50 bg-warning/10 text-warning',
  dropped: 'border-error/50 bg-error/10 text-error',
  'rst-rejected': 'border-error/60 bg-error/15 text-error',
};

const verdictLabel: Record<SegmentVerdict, string> = {
  delivered: 'Delivered',
  retransmitted: 'Retransmitted',
  dropped: 'Dropped',
  'rst-rejected': 'RST Rejected',
};

const outcomeBanner: Record<
  Exclude<TcpSimulationOutcome, 'in-progress'>,
  { title: string; style: string }
> = {
  'completed-cleanly': {
    title: 'Outcome: Clean Handshake, 1,500B Payload ACKed & Graceful FIN/TIME_WAIT Teardown',
    style: 'border-success/50 bg-success/5 text-text',
  },
  'recovered-via-retransmission': {
    title: 'Outcome: Lost Segment Recovered via TCP Retransmission & Clean FIN/TIME_WAIT Close',
    style: 'border-success/50 bg-success/5 text-text',
  },
  'connection-timeout': {
    title: 'Outcome: ETIMEDOUT — Silent Firewall/Route Drop Exhausted SYN Exponential Backoff',
    style: 'border-error/60 bg-error/10 text-error',
  },
  'refused-rst': {
    title: 'Outcome: ECONNREFUSED — Reachable Host Immediately Returned TCP RST (Port Closed)',
    style: 'border-error/60 bg-error/10 text-error',
  },
};

export function renderTcpHandshakeState(state: TcpHandshakeState): ReactNode {
  return (
    <div className="space-y-4 text-[13px]">
      {/* Endpoint State Machine & Sequence/Window Counters */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Client Socket</div>
          <div className="mt-0.5 font-mono text-[13px] font-semibold text-text">
            {state.clientState}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
            nextSeq: {state.clientNextSeq}
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Server Socket</div>
          <div className="mt-0.5 font-mono text-[13px] font-semibold text-text">
            {state.serverState}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
            expectSeq: {state.serverExpectedSeq ?? '—'}
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">
            Advertised rwnd
          </div>
          <div className="mt-0.5 font-mono text-[13px] font-semibold text-text">
            {state.receiveWindowBytes} B
          </div>
          <div className="mt-0.5 text-[11px] text-text-secondary">
            {state.receiveWindowSegments} × {state.mssBytes}B MSS
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">
            Payload ACKed / Retries
          </div>
          <div className="mt-0.5 font-mono text-[13px] font-semibold text-text">
            {state.bytesAckedByServer} / {state.totalPayloadBytes} B
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
            retrans: {state.retransmissions} · RTO {state.rtoMs}ms
          </div>
        </div>
      </div>

      {/* Diagnostic Note */}
      <div className="rounded-md border border-border-subtle bg-bg-subtle px-3 py-2 text-[12px] text-text-secondary">
        <span className="font-semibold text-text">Transport Diagnostics:</span>{' '}
        {state.diagnosticNote}
      </div>

      {/* Wire Segment Exchange Log */}
      <div className="rounded-md border border-border bg-surface p-3">
        <div className="mb-2 flex items-center justify-between">
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
            Chronological TCP Wire Segments ({state.segments.length})
          </h4>
          {state.windowConstrainedFlights > 0 && (
            <span className="font-mono text-[11px] text-text-secondary">
              max in-flight: {state.maxInFlightSegmentsUsed} seg · flights:{' '}
              {state.windowConstrainedFlights}
            </span>
          )}
        </div>

        {state.segments.length === 0 ? (
          <p className="text-[12px] text-text-muted">
            No segments transmitted yet. Step forward to initiate the TCP exchange.
          </p>
        ) : (
          <ol className="space-y-2">
            {state.segments.map((seg) => {
              const isClientToServer = seg.direction === 'client-to-server';
              return (
                <li
                  key={seg.index}
                  className="rounded border border-border-subtle bg-bg-subtle px-3 py-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[12px]">
                      <span className="font-semibold text-text">#{seg.index}</span>
                      <span className="text-text-secondary">
                        {isClientToServer ? 'Client → Server' : 'Server → Client'}
                      </span>
                      <span className="rounded bg-accent/10 px-1.5 py-0.5 font-semibold text-accent">
                        [{seg.flags}]
                      </span>
                      <span className="text-text">
                        seq={seg.seq}
                        {seg.ack !== null ? ` ack=${seg.ack}` : ''} len={seg.lengthBytes} win=
                        {seg.advertisedWindowBytes}
                      </span>
                    </div>
                    <span
                      className={cn(
                        'rounded border px-1.5 py-0.5 text-[11px] font-medium',
                        verdictBadgeClass[seg.verdict],
                      )}
                    >
                      {verdictLabel[seg.verdict]}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-text-secondary">{seg.summary}</p>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Kernel Buffer vs Application Commit Callout */}
      {state.bytesAckedByServer > 0 && (
        <div className="rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-[12px] text-text-secondary">
          <span className="font-semibold text-text">Kernel ACK vs. Application Boundary:</span>{' '}
          {state.kernelVsAppNote}
        </div>
      )}

      {/* Final Outcome Banner */}
      {state.outcome !== 'in-progress' && (
        <div
          className={cn(
            'rounded-md border px-3 py-2 text-[12px] font-semibold',
            outcomeBanner[state.outcome].style,
          )}
        >
          {outcomeBanner[state.outcome].title}
        </div>
      )}
    </div>
  );
}

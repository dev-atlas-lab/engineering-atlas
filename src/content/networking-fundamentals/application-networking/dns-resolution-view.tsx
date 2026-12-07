import type { ReactNode } from 'react';
import { cn } from '../../../lib/utils';
import type { DnsResolutionState, DnsTransportProtocol } from './dns-resolution-simulation';

const transportBadgeStyle: Record<DnsTransportProtocol, string> = {
  'local-memory': 'border-success/40 bg-success/10 text-success',
  'UDP/53': 'border-accent/40 bg-accent/10 text-accent',
  'TCP/53': 'border-warning/50 bg-warning/10 text-warning',
};

export function renderDnsResolutionState(state: DnsResolutionState): ReactNode {
  return (
    <div className="space-y-4 text-[13px]">
      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Queried Name</div>
          <div className="mt-0.5 truncate font-mono text-[12px] font-semibold text-text">
            {state.queriedDomain}
          </div>
          {state.canonicalTarget && (
            <div className="mt-0.5 truncate font-mono text-[11px] text-text-secondary">
              → {state.canonicalTarget}
            </div>
          )}
        </div>

        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">
            RCODE / Answer
          </div>
          <div
            className={cn(
              'mt-0.5 font-mono text-[12px] font-semibold',
              state.rcode === 'NOERROR'
                ? 'text-success'
                : state.rcode === 'NXDOMAIN'
                  ? 'text-error'
                  : 'text-text-secondary',
            )}
          >
            {state.rcode}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-text">
            {state.resolvedIp ?? (state.rcode === 'NXDOMAIN' ? 'No IP (NXDOMAIN)' : 'Pending…')}
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">
            Latency & Wire Cost
          </div>
          <div className="mt-0.5 font-mono text-[13px] font-semibold text-text">
            {state.totalElapsedMs} ms
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
            UDP pkts: {state.udpPacketsSent} · TCP/53: {state.tcpFallbackUsed ? 'Yes' : 'No'}
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Effective TTL</div>
          <div className="mt-0.5 font-mono text-[13px] font-semibold text-text">
            {state.effectiveTtlSeconds !== null ? `${state.effectiveTtlSeconds}s` : '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-text-secondary">
            {state.cacheState}
          </div>
        </div>
      </div>

      {/* Diagnostic Note */}
      <div className="rounded-md border border-border-subtle bg-bg-subtle px-3 py-2 text-[12px] text-text-secondary">
        <span className="font-semibold text-text">DNS Diagnostics:</span> {state.diagnosticNote}
      </div>

      {/* Truncation Alert */}
      {state.pendingTruncatedRetry && (
        <div className="rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-[12px] text-text">
          <span className="font-semibold text-warning">TC=1 Truncated UDP Response!</span> Payload
          exceeded the UDP DNS buffer limit. Step forward to watch the resolver automatically retry
          over <code className="font-mono">TCP/53</code>.
        </div>
      )}

      {/* Resolution Hops */}
      <div className="rounded-md border border-border bg-surface p-3">
        <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-text-muted">
          Resolution Query & Referral Hops ({state.hops.length})
        </h4>
        {state.hops.length === 0 ? (
          <p className="text-[12px] text-text-muted">
            No DNS queries sent yet. Step forward to begin resolution.
          </p>
        ) : (
          <ol className="space-y-2">
            {state.hops.map((hop) => (
              <li
                key={hop.index}
                className="rounded border border-border-subtle bg-bg-subtle px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[12px] font-semibold text-text">
                    #{hop.index} {hop.from} → {hop.to}
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span
                      className={cn(
                        'rounded border px-1.5 py-0.5 font-medium',
                        transportBadgeStyle[hop.transport],
                      )}
                    >
                      {hop.transport}
                    </span>
                    <span className="text-text-secondary">+{hop.rttMs} ms</span>
                  </div>
                </div>
                <div className="mt-1 font-mono text-[11px] text-text-secondary">
                  {hop.querySummary} · [{hop.flags}]
                </div>
                <p className="mt-1 text-[12px] text-text">{hop.responseSummary}</p>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* Active Cache Table */}
      {state.cacheEntries.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-border bg-surface p-3">
          <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-text-muted">
            Populated TTL Cache Entries
          </h4>
          <table className="w-full border-collapse font-mono text-[12px]">
            <thead>
              <tr className="border-b border-border text-left font-sans text-[11px] text-text-muted">
                <th className="px-2 py-1">Cache Layer</th>
                <th className="px-2 py-1">Owner Name</th>
                <th className="px-2 py-1">Type</th>
                <th className="px-2 py-1">Data</th>
                <th className="px-2 py-1">TTL</th>
              </tr>
            </thead>
            <tbody>
              {state.cacheEntries.map((entry, idx) => (
                <tr
                  key={`${entry.layer}-${entry.name}-${entry.recordType}-${idx}`}
                  className="border-b border-border-subtle last:border-b-0"
                >
                  <td className="px-2 py-1 font-sans text-text-secondary">{entry.layer}</td>
                  <td className="px-2 py-1 text-text">{entry.name}</td>
                  <td className="px-2 py-1 font-semibold text-accent">{entry.recordType}</td>
                  <td className="px-2 py-1 text-text">{entry.value}</td>
                  <td className="px-2 py-1 text-text">{entry.ttlSeconds}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

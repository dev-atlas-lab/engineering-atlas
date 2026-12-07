import type { ReactNode } from 'react';
import { cn } from '../../../lib/utils';
import type {
  CloudNetworkTopologyState,
  FlowOutcome,
  HopStatus,
} from './cloud-network-topology-simulation';

const hopBadgeLabel: Record<HopStatus, string> = {
  pending: 'Pending',
  forwarded: 'Forwarded',
  allowed: 'Allowed',
  dropped: 'Dropped',
  blocked: 'Blocked (Isolated)',
  warning: 'Audit Warning',
};

const hopBadgeClass: Record<HopStatus, string> = {
  pending: 'text-text-muted',
  forwarded: 'text-accent',
  allowed: 'text-success',
  dropped: 'text-error',
  blocked: 'text-success',
  warning: 'text-warning',
};

function outcomeBannerClass(outcome: FlowOutcome, posture: CloudNetworkTopologyState['securityPosture']): string {
  if (outcome === 'pending') return 'border-border bg-surface text-text-secondary';
  if (outcome === 'dropped-routing') return 'border-error/60 bg-error/5 text-text';
  if (posture === 'overpermissive-db-rule') return 'border-warning/60 bg-warning/5 text-text';
  return 'border-success/60 bg-success/5 text-text';
}

export function renderCloudNetworkTopologyState(state: CloudNetworkTopologyState): ReactNode {
  return (
    <div className="space-y-4 text-[13px]">
      <div className="rounded-md border border-border bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-text">
            {state.providerView === 'aws-vpc' ? 'AWS VPC (10.20.0.0/16)' : 'Azure VNet (10.20.0.0/16)'}
          </span>
          <span className="font-mono text-[12px] text-text-secondary">
            Step {state.completedStep} / 5
          </span>
        </div>
        <p className="mt-1 text-text-secondary">{state.azModelSummary}</p>
        <p className="mt-1.5 font-mono text-[12px] text-text">
          Active Flow Target: {state.evaluatedDestinationIp}
        </p>
      </div>

      {state.subnets.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-border bg-surface p-3">
          <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
            Tier Subnets, AZ Scope & Reserved IPs
          </h4>
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-border text-left text-text">
                <th className="px-2 py-1 font-medium">Subnet</th>
                <th className="px-2 py-1 font-medium">CIDR & Capacity</th>
                <th className="px-2 py-1 font-medium">AZ Boundary</th>
                <th className="px-2 py-1 font-medium">0.0.0.0/0 Next Hop</th>
              </tr>
            </thead>
            <tbody>
              {state.subnets.map((subnet) => (
                <tr key={subnet.name} className="border-b border-border/50 last:border-b-0">
                  <td className="px-2 py-1.5 font-mono text-text">{subnet.name}</td>
                  <td className="px-2 py-1.5 font-mono text-text-secondary">
                    {subnet.cidr} ({subnet.usableHostIps} usable, -{subnet.reservedIps} reserved)
                  </td>
                  <td className="px-2 py-1.5 text-text-secondary">{subnet.azScope}</td>
                  <td className="px-2 py-1.5 font-mono text-text">{subnet.defaultRouteTarget}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {state.routeEntries.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-border bg-surface p-3">
          <h4 className="mb-1.5 text-[12px] font-semibold text-text">
            Route Lookup — {state.activeRouteTableName}
          </h4>
          <table className="w-full border-collapse font-mono text-[12px]">
            <thead>
              <tr className="border-b border-border text-left font-sans text-text">
                <th className="px-2 py-1 font-medium">Destination Prefix</th>
                <th className="px-2 py-1 font-medium">Next Hop</th>
                <th className="px-2 py-1 font-medium">Evaluation</th>
              </tr>
            </thead>
            <tbody>
              {state.routeEntries.map((entry) => (
                <tr
                  key={`${entry.prefix}-${entry.nextHop}`}
                  className={entry.matched ? 'bg-accent/10' : undefined}
                >
                  <td className="px-2 py-1 text-text">{entry.prefix}</td>
                  <td className="px-2 py-1 text-text">{entry.nextHop}</td>
                  <td className="px-2 py-1 font-sans text-text-secondary">
                    {entry.matched ? `Selected (longest prefix /${entry.prefixLength})` : 'Not selected'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!state.selectedNextHop && (
            <p className="mt-1.5 text-[12px] font-medium text-error">
              No matching usable route — packet dropped or unroutable at boundary.
            </p>
          )}
        </div>
      )}

      {(state.natTranslationSummary || state.securityControlSummary) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {state.natTranslationSummary && (
            <div className="rounded-md border border-border bg-surface p-3">
              <h4 className="text-[12px] font-semibold text-text">NAT & Forwarding State</h4>
              <p className="mt-1 text-[12px] text-text-secondary">{state.natTranslationSummary}</p>
            </div>
          )}
          {state.securityControlSummary && (
            <div className="rounded-md border border-border bg-surface p-3">
              <h4 className="text-[12px] font-semibold text-text">Security Controls Audit</h4>
              <p className="mt-1 text-[12px] text-text-secondary">{state.securityControlSummary}</p>
            </div>
          )}
        </div>
      )}

      {state.traceHops.length > 0 ? (
        <div className="space-y-1.5">
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-secondary">
            Step-by-Step Packet & Control Trace
          </h4>
          <ol className="space-y-1.5">
            {state.traceHops.map((hop) => (
              <li
                key={`${hop.stepNumber}-${hop.component}`}
                className="rounded-md border border-border bg-surface px-3 py-2"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium text-text">
                    {hop.stepNumber}. {hop.component}
                  </span>
                  <span className={cn('text-[12px] font-semibold', hopBadgeClass[hop.status])}>
                    {hopBadgeLabel[hop.status]}
                  </span>
                </div>
                <p className="mt-0.5 text-text-secondary">{hop.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="text-text-muted">
          Use the timeline controls below to step through subnet AZ scoping, longest-prefix routing, NAT translation, and security rule evaluation.
        </p>
      )}

      <div className={cn('rounded-md border px-3 py-2 font-medium', outcomeBannerClass(state.finalOutcome, state.securityPosture))}>
        {state.diagnosticSummary}
      </div>
    </div>
  );
}

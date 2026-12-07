import type { ReactNode } from 'react';
import { cn } from '../../../lib/utils';
import type {
  FirewallEvaluatorState,
  FirewallRule,
  LegVerdict,
  RuleEvaluationEntry,
} from './firewall-rule-evaluator-simulation';

function verdictBadgeStyle(verdict: LegVerdict | 'ALLOW' | 'DENY' | 'PENDING'): string {
  if (verdict === 'ALLOW') {
    return 'border-success/50 bg-success/10 text-success';
  }
  if (verdict === 'DENY') {
    return 'border-error/60 bg-error/10 text-error';
  }
  if (verdict === 'NOT_REACHED') {
    return 'border-border bg-bg-subtle text-text-muted';
  }
  return 'border-warning/50 bg-warning/10 text-warning';
}

function formatRulePort(rule: FirewallRule): string {
  if (rule.protocol === 'ICMP') {
    return 'ICMP';
  }
  if (rule.protocol === 'ALL' && rule.portRange.min === 0 && rule.portRange.max === 65535) {
    return 'ALL';
  }
  return rule.portRange.min === rule.portRange.max
    ? `${rule.portRange.min}`
    : `${rule.portRange.min}–${rule.portRange.max}`;
}

function EvaluationTable({
  title,
  entries,
}: {
  title: string;
  entries: readonly RuleEvaluationEntry[];
}) {
  return (
    <div className="rounded-md border border-border bg-surface p-3">
      <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-text-muted">
        {title}
      </h4>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead>
            <tr className="border-b border-border text-[11px] uppercase tracking-wide text-text-muted">
              <th className="py-1.5 pr-2">Prio</th>
              <th className="py-1.5 pr-2">Rule ID</th>
              <th className="py-1.5 pr-2">Action</th>
              <th className="py-1.5 pr-2">Match Criteria</th>
              <th className="py-1.5">Evaluation Outcome</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {entries.map((entry) => (
              <tr
                key={entry.ruleId}
                className={cn(
                  entry.matched && entry.action === 'ALLOW' && 'bg-success/5',
                  entry.matched && entry.action === 'DENY' && 'bg-error/5',
                  !entry.evaluated && 'opacity-60',
                )}
              >
                <td className="py-1.5 pr-2 font-mono text-text-secondary">{entry.priority}</td>
                <td className="py-1.5 pr-2 font-mono font-medium text-text">
                  <div className="flex flex-wrap items-center gap-1">
                    <span>{entry.ruleId}</span>
                    {entry.shadowedBy !== null && (
                      <span className="rounded border border-warning/50 bg-warning/10 px-1 py-0.5 text-[10px] font-semibold text-warning">
                        Shadowed by {entry.shadowedBy}
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-1.5 pr-2">
                  <span
                    className={cn(
                      'inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                      entry.action === 'ALLOW'
                        ? 'border-success/40 bg-success/10 text-success'
                        : 'border-error/50 bg-error/10 text-error',
                    )}
                  >
                    {entry.action}
                  </span>
                </td>
                <td className="py-1.5 pr-2 font-mono text-[11px] text-text-secondary">
                  {entry.protocol} {entry.sourceCidr} → {entry.destinationCidr} [{entry.portRangeLabel}]
                </td>
                <td className="py-1.5 text-[11px] text-text-secondary">
                  {entry.matched ? (
                    <span className="font-semibold text-text">MATCH — {entry.reason}</span>
                  ) : (
                    entry.reason
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function formatTupleEndpoint(protocol: string, ip: string, port: number): string {
  return protocol === 'ICMP' ? ip : `${ip}:${port}`;
}

export function renderFirewallRuleEvaluatorState(state: FirewallEvaluatorState): ReactNode {
  const activeForwardRules =
    state.direction === 'inbound' ? state.inboundRules : state.outboundRules;

  return (
    <div className="space-y-4 text-[13px]">
      {/* Top Summary Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Engine Mode</div>
          <div className="mt-0.5 font-mono text-[12px] font-semibold text-text">
            {state.firewallMode === 'stateful-sg' ? 'Stateful SG / NSG' : 'Stateless NACL'}
          </div>
          <div className="mt-0.5 text-[11px] text-text-secondary">
            {state.firewallMode === 'stateful-sg'
              ? 'conntrack return fast-path'
              : 'explicit inbound + outbound'}
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">
            Forward ({state.direction})
          </div>
          <div className="mt-1">
            <span
              className={cn(
                'inline-block rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold',
                verdictBadgeStyle(state.forwardVerdict),
              )}
            >
              {state.forwardVerdict}
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
            rule: {state.forwardMatchedRuleId ?? '—'}
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Return Path</div>
          <div className="mt-1">
            <span
              className={cn(
                'inline-block rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold',
                verdictBadgeStyle(state.returnVerdict),
              )}
            >
              {state.returnVerdict}
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
            via: {state.returnMatchedRuleId ?? '—'}
          </div>
        </div>

        <div className="rounded-md border border-border bg-surface px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-text-muted">Final Verdict</div>
          <div className="mt-1">
            <span
              className={cn(
                'inline-block rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold',
                verdictBadgeStyle(state.finalVerdict),
              )}
            >
              {state.finalVerdict}
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-text-secondary">
            {state.effectiveMatchedRuleId ?? 'step to stage 5'}
          </div>
        </div>
      </div>

      {/* Diagnostic / Error Banner */}
      {state.inputError !== null ? (
        <div
          role="alert"
          className="rounded-md border border-error/60 bg-error/10 px-3 py-2 text-[12px] text-error"
        >
          <span className="font-semibold">Header Validation Error:</span> {state.inputError}
        </div>
      ) : (
        <div
          className={cn(
            'rounded-md border px-3 py-2 text-[12px]',
            state.finalVerdict === 'ALLOW'
              ? 'border-success/50 bg-success/5 text-text'
              : state.finalVerdict === 'DENY'
                ? 'border-error/60 bg-error/10 text-error'
                : 'border-border-subtle bg-bg-subtle text-text-secondary',
          )}
        >
          <span className="font-semibold text-text">Firewall Trace:</span> {state.diagnosticSummary}
        </div>
      )}

      {/* Stage 0 Preview of Configured Forward Rules */}
      {state.stage === 0 && (
        <div className="rounded-md border border-border bg-surface p-3">
          <h4 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-text-muted">
            Loaded {state.direction.toUpperCase()} Priority Rule Chain ({activeForwardRules.length}{' '}
            rules)
          </h4>
          <ul className="space-y-1 font-mono text-[11px] text-text-secondary">
            {activeForwardRules.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-center gap-2">
                <span className="text-text-muted">#{rule.priority}</span>
                <span className="font-semibold text-text">{rule.id}</span>
                <span className={rule.action === 'ALLOW' ? 'text-success' : 'text-error'}>
                  {rule.action}
                </span>
                <span>
                  {rule.protocol} {rule.sourceCidr} → {rule.destinationCidr} [{formatRulePort(rule)}]
                </span>
                {rule.shadowedBy !== null && (
                  <span className="rounded border border-warning/50 bg-warning/10 px-1 py-0.5 text-[10px] text-warning">
                    Shadowed by {rule.shadowedBy}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Stage >= 1: Extracted 5-Tuple Headers */}
      {state.stage >= 1 && state.forwardTuple !== null && state.replyTuple !== null && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-md border border-border bg-surface p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              {state.forwardTuple.protocol === 'ICMP'
                ? `Initiating L3 Header (${state.forwardTuple.direction})`
                : `Initiating 5-Tuple (${state.forwardTuple.direction})`}
            </div>
            <div className="mt-1 font-mono text-[12px] text-text">
              {state.forwardTuple.protocol}{' '}
              {formatTupleEndpoint(
                state.forwardTuple.protocol,
                state.forwardTuple.sourceIp,
                state.forwardTuple.sourcePort,
              )}{' '}
              →{' '}
              {formatTupleEndpoint(
                state.forwardTuple.protocol,
                state.forwardTuple.destinationIp,
                state.forwardTuple.destinationPort,
              )}
            </div>
          </div>

          <div className="rounded-md border border-border bg-surface p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
              {state.replyTuple.protocol === 'ICMP'
                ? `Expected Return L3 Header (${state.replyTuple.direction})`
                : `Expected Return 5-Tuple (${state.replyTuple.direction})`}
            </div>
            <div className="mt-1 font-mono text-[12px] text-text">
              {state.replyTuple.protocol}{' '}
              {formatTupleEndpoint(
                state.replyTuple.protocol,
                state.replyTuple.sourceIp,
                state.replyTuple.sourcePort,
              )}{' '}
              →{' '}
              {formatTupleEndpoint(
                state.replyTuple.protocol,
                state.replyTuple.destinationIp,
                state.replyTuple.destinationPort,
              )}
            </div>
          </div>
        </div>
      )}

      {/* Stage >= 2: Forward Rule Evaluation Table */}
      {state.stage >= 2 && state.forwardEvaluations.length > 0 && (
        <EvaluationTable
          title={`Forward ${state.direction.toUpperCase()} Chain Evaluation (First-Match-Wins)`}
          entries={state.forwardEvaluations}
        />
      )}

      {/* Stage >= 3: Connection Tracking Table */}
      {state.stage >= 3 && state.inputError === null && (
        <div className="rounded-md border border-border bg-surface p-3">
          <h4 className="mb-1.5 text-[12px] font-semibold uppercase tracking-wide text-text-muted">
            Connection Tracking State Table (conntrack)
          </h4>
          {state.conntrackEntry !== null ? (
            <div className="space-y-1 font-mono text-[11px] text-text">
              <div>
                <span className="text-text-muted">Session:</span> {state.conntrackEntry.sessionId} ·{' '}
                <span className="text-success">{state.conntrackEntry.stateLabel}</span> · TTL{' '}
                {state.conntrackEntry.ttlSeconds}s
              </div>
              <div className="text-text-secondary">
                ORIG:{' '}
                {formatTupleEndpoint(
                  state.conntrackEntry.originalTuple.protocol,
                  state.conntrackEntry.originalTuple.sourceIp,
                  state.conntrackEntry.originalTuple.sourcePort,
                )}{' '}
                →{' '}
                {formatTupleEndpoint(
                  state.conntrackEntry.originalTuple.protocol,
                  state.conntrackEntry.originalTuple.destinationIp,
                  state.conntrackEntry.originalTuple.destinationPort,
                )}
              </div>
              <div className="text-text-secondary">
                REPLY:{' '}
                {formatTupleEndpoint(
                  state.conntrackEntry.replyTuple.protocol,
                  state.conntrackEntry.replyTuple.sourceIp,
                  state.conntrackEntry.replyTuple.sourcePort,
                )}{' '}
                →{' '}
                {formatTupleEndpoint(
                  state.conntrackEntry.replyTuple.protocol,
                  state.conntrackEntry.replyTuple.destinationIp,
                  state.conntrackEntry.replyTuple.destinationPort,
                )}
              </div>
            </div>
          ) : state.conntrackStatus === 'stateless-bypassed' ? (
            <p className="text-[12px] text-warning">
              Stateless NACL active: 0 entries stored. Return packets cannot rely on ESTABLISHED
              state and must match explicit {state.replyTuple?.direction ?? 'reverse'} rules!
            </p>
          ) : (
            <p className="text-[12px] text-text-muted">
              No state entry inserted because the initiating packet was denied.
            </p>
          )}
        </div>
      )}

      {/* Stage >= 4: Stateless Return Rule Evaluation Table */}
      {state.stage >= 4 && state.returnEvaluations.length > 0 && state.replyTuple !== null && (
        <EvaluationTable
          title={`Stateless Return ${state.replyTuple.direction.toUpperCase()} Chain Evaluation`}
          entries={state.returnEvaluations}
        />
      )}

      {/* Security & Least-Privilege Posture Audit */}
      <div
        className={cn(
          'rounded-md border p-3',
          state.securityAudit.leastPrivilegePassed && !state.securityAudit.hasShadowedRules
            ? 'border-border bg-surface'
            : 'border-warning/60 bg-warning/5',
        )}
      >
        <div className="mb-1 flex items-center justify-between">
          <h4 className="text-[12px] font-semibold uppercase tracking-wide text-text-muted">
            Policy Least-Privilege & Priority Audit
          </h4>
          <span
            className={cn(
              'font-mono text-[11px] font-semibold',
              state.securityAudit.leastPrivilegePassed && !state.securityAudit.hasShadowedRules
                ? 'text-success'
                : 'text-warning',
            )}
          >
            {state.securityAudit.leastPrivilegePassed && !state.securityAudit.hasShadowedRules
              ? 'PASS'
              : 'FINDINGS DETECTED'}
          </span>
        </div>
        <ul className="space-y-1 text-[12px] text-text-secondary">
          {state.securityAudit.findings.map((finding) => (
            <li key={finding}>• {finding}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

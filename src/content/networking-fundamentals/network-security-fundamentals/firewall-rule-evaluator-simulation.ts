import type { ValidationRule } from '../../types';
import type {
  SimulationDefinition,
  SimulationParams,
  SimulationStep,
} from '../../../engines/simulation/types';

export type FirewallMode = 'stateful-sg' | 'stateless-nacl';
export type TrafficDirection = 'inbound' | 'outbound';
export type PacketProtocol = 'TCP' | 'UDP' | 'ICMP';
export type RuleAction = 'ALLOW' | 'DENY';
export type RuleProtocol = PacketProtocol | 'ALL';
export type RuleOrderingMode =
  | 'least-privilege'
  | 'shadowed-deny-before-allow'
  | 'overly-permissive-ssh';

export interface PortRange {
  readonly min: number;
  readonly max: number;
}

export interface FirewallRule {
  readonly id: string;
  readonly priority: number;
  readonly direction: TrafficDirection;
  readonly action: RuleAction;
  readonly protocol: RuleProtocol;
  readonly sourceCidr: string;
  readonly destinationCidr: string;
  readonly portRange: PortRange;
  readonly description: string;
  readonly isImplicitDefault: boolean;
  readonly isEphemeralReturn?: boolean;
  readonly shadowedBy: string | null;
}

export interface FiveTuple {
  readonly protocol: PacketProtocol;
  readonly sourceIp: string;
  readonly sourcePort: number;
  readonly destinationIp: string;
  readonly destinationPort: number;
  readonly direction: TrafficDirection;
}

export interface RuleEvaluationEntry {
  readonly ruleId: string;
  readonly priority: number;
  readonly action: RuleAction;
  readonly protocol: RuleProtocol;
  readonly sourceCidr: string;
  readonly destinationCidr: string;
  readonly portRangeLabel: string;
  readonly description: string;
  readonly evaluated: boolean;
  readonly matched: boolean;
  readonly reason: string;
  readonly shadowedBy: string | null;
}

export interface ConntrackEntry {
  readonly sessionId: string;
  readonly protocol: PacketProtocol;
  readonly stateLabel: string;
  readonly originalTuple: FiveTuple;
  readonly replyTuple: FiveTuple;
  readonly ttlSeconds: number;
}

export type ConntrackStatus =
  | 'pending'
  | 'inserted'
  | 'stateless-bypassed'
  | 'skipped-forward-denied';

export type LegVerdict = 'PENDING' | 'ALLOW' | 'DENY' | 'NOT_REACHED';

export interface SecurityAuditSummary {
  readonly leastPrivilegePassed: boolean;
  readonly hasShadowedRules: boolean;
  readonly shadowedRuleIds: readonly string[];
  readonly exposedSensitiveRuleIds: readonly string[];
  readonly findings: readonly string[];
}

export interface FirewallEvaluatorState {
  readonly stage: 0 | 1 | 2 | 3 | 4 | 5;
  readonly firewallMode: FirewallMode;
  readonly direction: TrafficDirection;
  readonly protocol: PacketProtocol;
  readonly rawSourceIp: string;
  readonly rawDestinationIp: string;
  readonly rawSourcePort: number;
  readonly rawDestinationPort: number;
  readonly allowEphemeralReturnRule: boolean;
  readonly ruleOrderingMode: RuleOrderingMode;
  readonly inputError: string | null;
  readonly inboundRules: readonly FirewallRule[];
  readonly outboundRules: readonly FirewallRule[];
  readonly forwardTuple: FiveTuple | null;
  readonly replyTuple: FiveTuple | null;
  readonly forwardEvaluations: readonly RuleEvaluationEntry[];
  readonly forwardVerdict: LegVerdict;
  readonly forwardMatchedRuleId: string | null;
  readonly shadowedAllowRuleId: string | null;
  readonly conntrackStatus: ConntrackStatus;
  readonly conntrackEntry: ConntrackEntry | null;
  readonly returnEvaluations: readonly RuleEvaluationEntry[];
  readonly returnVerdict: LegVerdict;
  readonly returnMatchedRuleId: string | null;
  readonly returnMechanism:
    | 'pending'
    | 'conntrack-state-match'
    | 'stateless-rule-evaluation'
    | 'not-reached';
  readonly finalVerdict: 'PENDING' | 'ALLOW' | 'DENY';
  readonly effectiveMatchedRuleId: string | null;
  readonly diagnosticSummary: string;
  readonly securityAudit: SecurityAuditSummary;
}

const SENSITIVE_PORTS = [22, 3306, 3389, 5432, 6379] as const;

export function parseIpv4ToUint32(ip: string): number | null {
  const trimmed = ip.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4) {
    return null;
  }

  let acc = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) {
      return null;
    }
    if (part.length > 1 && part.startsWith('0')) {
      return null;
    }
    const octet = Number(part);
    if (!Number.isInteger(octet) || octet < 0 || octet > 255) {
      return null;
    }
    acc = ((acc << 8) | octet) >>> 0;
  }
  return acc >>> 0;
}

interface ParsedCidr {
  readonly network: number;
  readonly mask: number;
  readonly prefix: number;
}

function parseCidrBlock(cidr: string): ParsedCidr | null {
  const slashParts = cidr.trim().split('/');
  if (slashParts.length !== 2) {
    return null;
  }
  const ipUint = parseIpv4ToUint32(slashParts[0]!);
  const prefixText = slashParts[1]!;
  if (ipUint === null || !/^\d+$/.test(prefixText)) {
    return null;
  }
  const prefix = Number(prefixText);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return null;
  }
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  const network = (ipUint & mask) >>> 0;
  return { network, mask, prefix };
}

export function ipMatchesCidr(ip: string, cidr: string): boolean {
  const ipUint = parseIpv4ToUint32(ip);
  const parsed = parseCidrBlock(cidr);
  if (ipUint === null || parsed === null) {
    return false;
  }
  return ((ipUint & parsed.mask) >>> 0) === parsed.network;
}

function isCidrSuperset(broadCidr: string, narrowCidr: string): boolean {
  const broad = parseCidrBlock(broadCidr);
  const narrow = parseCidrBlock(narrowCidr);
  if (broad === null || narrow === null) {
    return false;
  }
  if (broad.prefix > narrow.prefix) {
    return false;
  }
  return ((narrow.network & broad.mask) >>> 0) === broad.network;
}

function isProtocolSuperset(broad: RuleProtocol, narrow: RuleProtocol): boolean {
  return broad === 'ALL' || broad === narrow;
}

function isPortRangeSuperset(broad: PortRange, narrow: PortRange): boolean {
  return broad.min <= narrow.min && broad.max >= narrow.max;
}

function formatPortRange(protocol: RuleProtocol, range: PortRange): string {
  if (protocol === 'ICMP') {
    return 'ICMP (Echo/Reply)';
  }
  if (protocol === 'ALL' && range.min === 0 && range.max === 65535) {
    return 'ALL (0–65535)';
  }
  return range.min === range.max ? `${range.min}` : `${range.min}–${range.max}`;
}

function annotateShadowedRules(rawRules: readonly Omit<FirewallRule, 'shadowedBy'>[]): FirewallRule[] {
  return rawRules.map((rule, index) => {
    if (rule.isImplicitDefault) {
      return { ...rule, shadowedBy: null };
    }
    let shadowingId: string | null = null;
    for (let i = 0; i < index; i += 1) {
      const earlier = rawRules[i]!;
      if (
        earlier.action !== rule.action &&
        isProtocolSuperset(earlier.protocol, rule.protocol) &&
        isCidrSuperset(earlier.sourceCidr, rule.sourceCidr) &&
        isCidrSuperset(earlier.destinationCidr, rule.destinationCidr) &&
        isPortRangeSuperset(earlier.portRange, rule.portRange)
      ) {
        shadowingId = earlier.id;
        break;
      }
    }
    return { ...rule, shadowedBy: shadowingId };
  });
}

function buildRuleTables(
  firewallMode: FirewallMode,
  allowEphemeralReturnRule: boolean,
  ruleOrderingMode: RuleOrderingMode,
): { inboundRules: FirewallRule[]; outboundRules: FirewallRule[] } {
  const rawInbound: Omit<FirewallRule, 'shadowedBy'>[] = [];

  if (ruleOrderingMode === 'shadowed-deny-before-allow') {
    rawInbound.push({
      id: 'IN-90',
      priority: 90,
      direction: 'inbound',
      action: 'DENY',
      protocol: 'TCP',
      sourceCidr: '0.0.0.0/0',
      destinationCidr: '10.20.2.0/24',
      portRange: { min: 1, max: 1024 },
      description: 'Misordered broad privileged-port block placed above HTTPS/SSH allow rules',
      isImplicitDefault: false,
    });
  }

  rawInbound.push({
    id: 'IN-100',
    priority: 100,
    direction: 'inbound',
    action: 'ALLOW',
    protocol: 'TCP',
    sourceCidr: '0.0.0.0/0',
    destinationCidr: '10.20.2.0/24',
    portRange: { min: 443, max: 443 },
    description: 'Public HTTPS ingress to app tier subnet 10.20.2.0/24',
    isImplicitDefault: false,
  });

  if (ruleOrderingMode === 'overly-permissive-ssh') {
    rawInbound.push({
      id: 'IN-110',
      priority: 110,
      direction: 'inbound',
      action: 'ALLOW',
      protocol: 'TCP',
      sourceCidr: '0.0.0.0/0',
      destinationCidr: '10.20.2.0/24',
      portRange: { min: 22, max: 22 },
      description: 'World-open SSH management rule (0.0.0.0/0 -> :22) — violates least privilege',
      isImplicitDefault: false,
    });
  } else {
    rawInbound.push({
      id: 'IN-110',
      priority: 110,
      direction: 'inbound',
      action: 'ALLOW',
      protocol: 'TCP',
      sourceCidr: '10.20.1.0/24',
      destinationCidr: '10.20.2.0/24',
      portRange: { min: 22, max: 22 },
      description: 'Least-privilege SSH access from Bastion subnet 10.20.1.0/24 only',
      isImplicitDefault: false,
    });
  }

  rawInbound.push(
    {
      id: 'IN-120',
      priority: 120,
      direction: 'inbound',
      action: 'ALLOW',
      protocol: 'UDP',
      sourceCidr: '10.20.0.0/16',
      destinationCidr: '10.20.2.0/24',
      portRange: { min: 53, max: 53 },
      description: 'Intra-VPC UDP DNS queries to internal service resolver',
      isImplicitDefault: false,
    },
    {
      id: 'IN-130',
      priority: 130,
      direction: 'inbound',
      action: 'ALLOW',
      protocol: 'ICMP',
      sourceCidr: '10.20.0.0/16',
      destinationCidr: '10.20.2.0/24',
      portRange: { min: 0, max: 0 },
      description: 'Intra-VPC ICMP diagnostics and Path MTU Discovery',
      isImplicitDefault: false,
    },
  );

  if (firewallMode === 'stateless-nacl' && allowEphemeralReturnRule) {
    rawInbound.push(
      {
        id: 'IN-140',
        priority: 140,
        direction: 'inbound',
        action: 'ALLOW',
        protocol: 'TCP',
        sourceCidr: '0.0.0.0/0',
        destinationCidr: '10.20.2.0/24',
        portRange: { min: 1024, max: 65535 },
        description: 'Stateless inbound ephemeral return ports for outbound TCP connections',
        isImplicitDefault: false,
        isEphemeralReturn: true,
      },
      {
        id: 'IN-145',
        priority: 145,
        direction: 'inbound',
        action: 'ALLOW',
        protocol: 'UDP',
        sourceCidr: '0.0.0.0/0',
        destinationCidr: '10.20.2.0/24',
        portRange: { min: 1024, max: 65535 },
        description: 'Stateless inbound ephemeral return ports for outbound UDP queries',
        isImplicitDefault: false,
        isEphemeralReturn: true,
      },
      {
        id: 'IN-150',
        priority: 150,
        direction: 'inbound',
        action: 'ALLOW',
        protocol: 'ICMP',
        sourceCidr: '0.0.0.0/0',
        destinationCidr: '10.20.2.0/24',
        portRange: { min: 0, max: 0 },
        description: 'Stateless inbound ICMP Echo Reply for outbound pings',
        isImplicitDefault: false,
        isEphemeralReturn: true,
      },
    );
  }

  rawInbound.push({
    id: 'IN-DEFAULT',
    priority: 32767,
    direction: 'inbound',
    action: 'DENY',
    protocol: 'ALL',
    sourceCidr: '0.0.0.0/0',
    destinationCidr: '0.0.0.0/0',
    portRange: { min: 0, max: 65535 },
    description: 'Implicit default deny — unmatched inbound packets silently dropped',
    isImplicitDefault: true,
  });

  const rawOutbound: Omit<FirewallRule, 'shadowedBy'>[] = [];

  if (ruleOrderingMode === 'shadowed-deny-before-allow') {
    rawOutbound.push({
      id: 'OUT-90',
      priority: 90,
      direction: 'outbound',
      action: 'DENY',
      protocol: 'TCP',
      sourceCidr: '10.20.2.0/24',
      destinationCidr: '0.0.0.0/0',
      portRange: { min: 443, max: 443 },
      description: 'Misordered outbound HTTPS deny rule shadowing package/API egress',
      isImplicitDefault: false,
    });
  }

  rawOutbound.push(
    {
      id: 'OUT-100',
      priority: 100,
      direction: 'outbound',
      action: 'ALLOW',
      protocol: 'TCP',
      sourceCidr: '10.20.2.0/24',
      destinationCidr: '0.0.0.0/0',
      portRange: { min: 443, max: 443 },
      description: 'Outbound HTTPS egress to external APIs and container registries',
      isImplicitDefault: false,
    },
    {
      id: 'OUT-110',
      priority: 110,
      direction: 'outbound',
      action: 'ALLOW',
      protocol: 'TCP',
      sourceCidr: '10.20.2.0/24',
      destinationCidr: '10.20.3.0/24',
      portRange: { min: 5432, max: 5432 },
      description: 'Least-privilege PostgreSQL egress to isolated DB subnet 10.20.3.0/24',
      isImplicitDefault: false,
    },
    {
      id: 'OUT-120',
      priority: 120,
      direction: 'outbound',
      action: 'ALLOW',
      protocol: 'UDP',
      sourceCidr: '10.20.2.0/24',
      destinationCidr: '10.20.0.0/16',
      portRange: { min: 53, max: 53 },
      description: 'Outbound UDP DNS queries to VPC DNS resolver',
      isImplicitDefault: false,
    },
    {
      id: 'OUT-130',
      priority: 130,
      direction: 'outbound',
      action: 'ALLOW',
      protocol: 'ICMP',
      sourceCidr: '10.20.2.0/24',
      destinationCidr: '0.0.0.0/0',
      portRange: { min: 0, max: 0 },
      description: 'Outbound ICMP diagnostic echo and PMTU signaling',
      isImplicitDefault: false,
    },
  );

  if (firewallMode === 'stateless-nacl' && allowEphemeralReturnRule) {
    rawOutbound.push(
      {
        id: 'OUT-140',
        priority: 140,
        direction: 'outbound',
        action: 'ALLOW',
        protocol: 'TCP',
        sourceCidr: '10.20.2.0/24',
        destinationCidr: '0.0.0.0/0',
        portRange: { min: 1024, max: 65535 },
        description: 'Stateless outbound ephemeral return ports for inbound TCP clients',
        isImplicitDefault: false,
      },
      {
        id: 'OUT-145',
        priority: 145,
        direction: 'outbound',
        action: 'ALLOW',
        protocol: 'UDP',
        sourceCidr: '10.20.2.0/24',
        destinationCidr: '0.0.0.0/0',
        portRange: { min: 1024, max: 65535 },
        description: 'Stateless outbound ephemeral return ports for inbound UDP clients',
        isImplicitDefault: false,
      },
    );
  }

  rawOutbound.push({
    id: 'OUT-DEFAULT',
    priority: 32767,
    direction: 'outbound',
    action: 'DENY',
    protocol: 'ALL',
    sourceCidr: '0.0.0.0/0',
    destinationCidr: '0.0.0.0/0',
    portRange: { min: 0, max: 65535 },
    description: 'Implicit default deny — unmatched outbound packets silently dropped',
    isImplicitDefault: true,
  });

  return {
    inboundRules: annotateShadowedRules(rawInbound),
    outboundRules: annotateShadowedRules(rawOutbound),
  };
}

function auditPolicySecurity(
  inboundRules: readonly FirewallRule[],
  outboundRules: readonly FirewallRule[],
): SecurityAuditSummary {
  const allRules = [...inboundRules, ...outboundRules];
  const shadowedRuleIds = allRules
    .filter((r) => r.shadowedBy !== null)
    .map((r) => r.id);

  const exposedSensitiveRuleIds: string[] = [];
  const findings: string[] = [];

  for (const rule of inboundRules) {
    if (rule.isEphemeralReturn) {
      continue;
    }
    if (rule.action === 'ALLOW' && rule.sourceCidr === '0.0.0.0/0') {
      const exposesSensitive = SENSITIVE_PORTS.some(
        (port) =>
          (rule.protocol === 'TCP' || rule.protocol === 'ALL') &&
          port >= rule.portRange.min &&
          port <= rule.portRange.max,
      );
      if (exposesSensitive) {
        exposedSensitiveRuleIds.push(rule.id);
        findings.push(
          `Rule ${rule.id} exposes sensitive port range ${formatPortRange(rule.protocol, rule.portRange)} to 0.0.0.0/0 instead of a bastion/private CIDR.`,
        );
      }
    }
  }

  for (const rule of allRules) {
    if (rule.shadowedBy !== null) {
      findings.push(
        `Rule ${rule.id} (priority ${rule.priority}) is unreachable because higher-priority rule ${rule.shadowedBy} already matches its traffic.`,
      );
    }
  }

  if (exposedSensitiveRuleIds.length === 0 && shadowedRuleIds.length === 0) {
    if (inboundRules.some((r) => r.isEphemeralReturn)) {
      findings.push(
        'Stateless NACL ephemeral return rules (1024–65535) are permitted for outbound reply traffic; pair subnet NACLs with stateful ENI Security Groups to protect high-numbered service ports.',
      );
    } else {
      findings.push(
        'All inbound management/data ports are CIDR-scoped and priority ordering contains zero shadowed rules.',
      );
    }
  }

  return {
    leastPrivilegePassed: exposedSensitiveRuleIds.length === 0,
    hasShadowedRules: shadowedRuleIds.length > 0,
    shadowedRuleIds,
    exposedSensitiveRuleIds,
    findings,
  };
}

function ruleMatchesTuple(
  rule: FirewallRule,
  tuple: FiveTuple,
): { matched: boolean; reason: string } {
  if (rule.protocol !== 'ALL' && rule.protocol !== tuple.protocol) {
    return {
      matched: false,
      reason: `Protocol mismatch (packet=${tuple.protocol}, rule=${rule.protocol})`,
    };
  }
  if (!ipMatchesCidr(tuple.sourceIp, rule.sourceCidr)) {
    return {
      matched: false,
      reason: `Source IP ${tuple.sourceIp} outside ${rule.sourceCidr}`,
    };
  }
  if (!ipMatchesCidr(tuple.destinationIp, rule.destinationCidr)) {
    return {
      matched: false,
      reason: `Destination IP ${tuple.destinationIp} outside ${rule.destinationCidr}`,
    };
  }
  if (tuple.protocol !== 'ICMP' && rule.protocol !== 'ALL') {
    if (
      tuple.destinationPort < rule.portRange.min ||
      tuple.destinationPort > rule.portRange.max
    ) {
      return {
        matched: false,
        reason: `Dst port ${tuple.destinationPort} outside ${formatPortRange(rule.protocol, rule.portRange)}`,
      };
    }
  }
  return {
    matched: true,
    reason: rule.isImplicitDefault
      ? `Matched implicit catch-all ${rule.action} at priority ${rule.priority}`
      : `First-match hit on ${rule.id} (${rule.action} ${rule.protocol} dstPort ${formatPortRange(rule.protocol, rule.portRange)})`,
  };
}

function evaluateRuleChain(
  rules: readonly FirewallRule[],
  tuple: FiveTuple,
): {
  evaluations: RuleEvaluationEntry[];
  verdict: 'ALLOW' | 'DENY';
  matchedRuleId: string;
  shadowedAllowRuleId: string | null;
} {
  let matchedRule: FirewallRule | null = null;
  const evaluations: RuleEvaluationEntry[] = [];

  for (const rule of rules) {
    if (matchedRule !== null) {
      evaluations.push({
        ruleId: rule.id,
        priority: rule.priority,
        action: rule.action,
        protocol: rule.protocol,
        sourceCidr: rule.sourceCidr,
        destinationCidr: rule.destinationCidr,
        portRangeLabel: formatPortRange(rule.protocol, rule.portRange),
        description: rule.description,
        evaluated: false,
        matched: false,
        reason: `Skipped — chain already terminated at ${matchedRule.id} (priority ${matchedRule.priority})`,
        shadowedBy: rule.shadowedBy,
      });
      continue;
    }

    const check = ruleMatchesTuple(rule, tuple);
    if (check.matched) {
      matchedRule = rule;
    }
    evaluations.push({
      ruleId: rule.id,
      priority: rule.priority,
      action: rule.action,
      protocol: rule.protocol,
      sourceCidr: rule.sourceCidr,
      destinationCidr: rule.destinationCidr,
      portRangeLabel: formatPortRange(rule.protocol, rule.portRange),
      description: rule.description,
      evaluated: true,
      matched: check.matched,
      reason: check.reason,
      shadowedBy: rule.shadowedBy,
    });
  }

  const winningRule = matchedRule ?? rules[rules.length - 1]!;
  let shadowedAllowRuleId: string | null = null;
  if (winningRule.action === 'DENY' && !winningRule.isImplicitDefault) {
    for (const rule of rules) {
      if (
        rule.priority > winningRule.priority &&
        rule.action === 'ALLOW' &&
        ruleMatchesTuple(rule, tuple).matched
      ) {
        shadowedAllowRuleId = rule.id;
        break;
      }
    }
  }

  return {
    evaluations,
    verdict: winningRule.action,
    matchedRuleId: winningRule.id,
    shadowedAllowRuleId,
  };
}

function readFirewallMode(params: SimulationParams): FirewallMode {
  return params.firewallMode === 'stateless-nacl' ? 'stateless-nacl' : 'stateful-sg';
}

function readDirection(params: SimulationParams): TrafficDirection {
  return params.direction === 'outbound' ? 'outbound' : 'inbound';
}

function readProtocol(params: SimulationParams): PacketProtocol {
  if (params.protocol === 'UDP') return 'UDP';
  if (params.protocol === 'ICMP') return 'ICMP';
  return 'TCP';
}

function readRuleOrderingMode(params: SimulationParams): RuleOrderingMode {
  if (params.ruleOrderingMode === 'shadowed-deny-before-allow') {
    return 'shadowed-deny-before-allow';
  }
  if (params.ruleOrderingMode === 'overly-permissive-ssh') {
    return 'overly-permissive-ssh';
  }
  return 'least-privilege';
}

function createInitialState(params: SimulationParams): FirewallEvaluatorState {
  const firewallMode = readFirewallMode(params);
  const direction = readDirection(params);
  const protocol = readProtocol(params);
  const rawSourceIp = String(params.sourceIp ?? '198.51.100.42').trim();
  const rawDestinationIp = String(params.destinationIp ?? '10.20.2.18').trim();
  const rawSourcePort = Number(params.sourcePort ?? 52140);
  const rawDestinationPort = Number(params.destinationPort ?? 443);
  const allowEphemeralReturnRule = Boolean(params.allowEphemeralReturnRule ?? true);
  const ruleOrderingMode = readRuleOrderingMode(params);

  const { inboundRules, outboundRules } = buildRuleTables(
    firewallMode,
    allowEphemeralReturnRule,
    ruleOrderingMode,
  );
  const securityAudit = auditPolicySecurity(inboundRules, outboundRules);

  return {
    stage: 0,
    firewallMode,
    direction,
    protocol,
    rawSourceIp,
    rawDestinationIp,
    rawSourcePort,
    rawDestinationPort,
    allowEphemeralReturnRule,
    ruleOrderingMode,
    inputError: null,
    inboundRules,
    outboundRules,
    forwardTuple: null,
    replyTuple: null,
    forwardEvaluations: [],
    forwardVerdict: 'PENDING',
    forwardMatchedRuleId: null,
    shadowedAllowRuleId: null,
    conntrackStatus: 'pending',
    conntrackEntry: null,
    returnEvaluations: [],
    returnVerdict: 'PENDING',
    returnMatchedRuleId: null,
    returnMechanism: 'pending',
    finalVerdict: 'PENDING',
    effectiveMatchedRuleId: null,
    diagnosticSummary:
      'Policy chains loaded for app subnet 10.20.2.0/24. Step forward to extract the packet 5-tuple and evaluate rules.',
    securityAudit,
  };
}

function buildSteps(): SimulationStep<FirewallEvaluatorState>[] {
  return [
    {
      id: 'extract-five-tuple',
      label: '1. Extract L3/L4 5-Tuple Headers',
      description:
        'Parse and validate source/destination IPv4 addresses, transport protocol, and L4 port numbers to construct both the initiating 5-tuple and the expected return 5-tuple.',
      apply: (state) => {
        if (parseIpv4ToUint32(state.rawSourceIp) === null) {
          return {
            ...state,
            stage: 1,
            inputError: `Invalid source IPv4 address "${state.rawSourceIp}". Expected strict dotted-quad 0–255 without leading zeros.`,
            diagnosticSummary: `Header parse failed: invalid source IPv4 "${state.rawSourceIp}".`,
          };
        }
        if (parseIpv4ToUint32(state.rawDestinationIp) === null) {
          return {
            ...state,
            stage: 1,
            inputError: `Invalid destination IPv4 address "${state.rawDestinationIp}". Expected strict dotted-quad 0–255 without leading zeros.`,
            diagnosticSummary: `Header parse failed: invalid destination IPv4 "${state.rawDestinationIp}".`,
          };
        }
        if (
          state.protocol !== 'ICMP' &&
          (!Number.isInteger(state.rawSourcePort) ||
            state.rawSourcePort < 1 ||
            state.rawSourcePort > 65535)
        ) {
          return {
            ...state,
            stage: 1,
            inputError: `Invalid source port "${state.rawSourcePort}". ${state.protocol} source ports must be integers in 1–65535.`,
            diagnosticSummary: `Header parse failed: ${state.protocol} source port out of valid bounds (1–65535).`,
          };
        }
        if (
          state.protocol !== 'ICMP' &&
          (!Number.isInteger(state.rawDestinationPort) ||
            state.rawDestinationPort < 1 ||
            state.rawDestinationPort > 65535)
        ) {
          return {
            ...state,
            stage: 1,
            inputError: `Invalid destination port "${state.rawDestinationPort}". ${state.protocol} destination ports must be integers in 1–65535.`,
            diagnosticSummary: `Header parse failed: ${state.protocol} destination port out of valid bounds (1–65535).`,
          };
        }

        const effectiveSrcPort = state.protocol === 'ICMP' ? 0 : state.rawSourcePort;
        const effectiveDstPort = state.protocol === 'ICMP' ? 0 : state.rawDestinationPort;
        const reverseDirection: TrafficDirection =
          state.direction === 'inbound' ? 'outbound' : 'inbound';

        const forwardTuple: FiveTuple = {
          protocol: state.protocol,
          sourceIp: state.rawSourceIp,
          sourcePort: effectiveSrcPort,
          destinationIp: state.rawDestinationIp,
          destinationPort: effectiveDstPort,
          direction: state.direction,
        };

        const replyTuple: FiveTuple = {
          protocol: state.protocol,
          sourceIp: state.rawDestinationIp,
          sourcePort: effectiveDstPort,
          destinationIp: state.rawSourceIp,
          destinationPort: effectiveSrcPort,
          direction: reverseDirection,
        };

        return {
          ...state,
          stage: 1,
          inputError: null,
          forwardTuple,
          replyTuple,
          diagnosticSummary:
            state.protocol === 'ICMP'
              ? `Extracted ICMP L3 header (${forwardTuple.sourceIp} → ${forwardTuple.destinationIp}, ${forwardTuple.direction}); ICMP carries Type/Code instead of L4 ports.`
              : `Extracted 5-tuple {${forwardTuple.protocol}, ${forwardTuple.sourceIp}:${forwardTuple.sourcePort} → ${forwardTuple.destinationIp}:${forwardTuple.destinationPort}} (${forwardTuple.direction}).`,
        };
      },
    },
    {
      id: 'evaluate-forward-rules',
      label: '2. Evaluate Priority-Ordered Forward Rules',
      description:
        'Walk the active forward chain (inbound or outbound) in ascending priority order until the first matching rule decides ALLOW or DENY.',
      apply: (state) => {
        if (state.inputError !== null || state.forwardTuple === null) {
          return { ...state, stage: 2 };
        }

        const forwardChain =
          state.direction === 'inbound' ? state.inboundRules : state.outboundRules;
        const result = evaluateRuleChain(forwardChain, state.forwardTuple);

        const shadowNote =
          result.shadowedAllowRuleId !== null
            ? ` Notice: intended allow rule ${result.shadowedAllowRuleId} was shadowed by ${result.matchedRuleId} (models priority-ordered explicit DENY chains such as Azure NSGs or host iptables/nftables; AWS Security Groups are allow-only).`
            : '';

        return {
          ...state,
          stage: 2,
          forwardEvaluations: result.evaluations,
          forwardVerdict: result.verdict,
          forwardMatchedRuleId: result.matchedRuleId,
          shadowedAllowRuleId: result.shadowedAllowRuleId,
          diagnosticSummary: `Forward ${state.direction} evaluation terminated at ${result.matchedRuleId} with ${result.verdict}.${shadowNote}`,
        };
      },
    },
    {
      id: 'update-conntrack-table',
      label: '3. Connection Tracking (conntrack) Lookup / Insert',
      description:
        'In stateful mode, record permitted NEW flows in the kernel/hypervisor connection table so return packets match ESTABLISHED state; in stateless NACL mode, no session state is stored.',
      apply: (state) => {
        if (
          state.inputError !== null ||
          state.forwardTuple === null ||
          state.replyTuple === null
        ) {
          return { ...state, stage: 3 };
        }

        if (state.forwardVerdict !== 'ALLOW') {
          return {
            ...state,
            stage: 3,
            conntrackStatus: 'skipped-forward-denied',
            conntrackEntry: null,
            diagnosticSummary: `Forward packet was dropped by ${state.forwardMatchedRuleId}; no conntrack state entry created.`,
          };
        }

        if (state.firewallMode === 'stateless-nacl') {
          return {
            ...state,
            stage: 3,
            conntrackStatus: 'stateless-bypassed',
            conntrackEntry: null,
            diagnosticSummary:
              'Stateless NACL mode stores zero session memory — the return packet will be evaluated from scratch against the opposite direction’s rule chain.',
          };
        }

        const stateLabel =
          state.protocol === 'TCP'
            ? 'ESTABLISHED (SYN tracked)'
            : state.protocol === 'UDP'
              ? 'UDP_STREAM (pseudo-state)'
              : 'ICMP_ECHO_ACTIVE';
        const ttlSeconds = state.protocol === 'TCP' ? 3600 : 30;

        const conntrackEntry: ConntrackEntry = {
          sessionId: `ct-${state.protocol.toLowerCase()}-${state.forwardTuple.sourcePort}-${state.forwardTuple.destinationPort}`,
          protocol: state.protocol,
          stateLabel,
          originalTuple: state.forwardTuple,
          replyTuple: state.replyTuple,
          ttlSeconds,
        };

        const replyLabel =
          state.protocol === 'ICMP'
            ? `ICMP ${state.replyTuple.sourceIp} → ${state.replyTuple.destinationIp}`
            : `${state.replyTuple.sourceIp}:${state.replyTuple.sourcePort} → ${state.replyTuple.destinationIp}:${state.replyTuple.destinationPort}`;

        return {
          ...state,
          stage: 3,
          conntrackStatus: 'inserted',
          conntrackEntry,
          diagnosticSummary: `Inserted conntrack entry [${conntrackEntry.stateLabel}, TTL ${ttlSeconds}s] mapping reply ${replyLabel}.`,
        };
      },
    },
    {
      id: 'evaluate-return-path',
      label: '4. Evaluate Return Traffic Path',
      description:
        'Verify whether response packets (SYN-ACK / UDP reply / Echo Reply) make it back to the initiator via stateful conntrack fast-path or stateless opposite-direction NACL rules.',
      apply: (state) => {
        if (state.inputError !== null || state.replyTuple === null) {
          return { ...state, stage: 4 };
        }

        if (state.forwardVerdict !== 'ALLOW') {
          return {
            ...state,
            stage: 4,
            returnVerdict: 'NOT_REACHED',
            returnMatchedRuleId: null,
            returnMechanism: 'not-reached',
            diagnosticSummary: `Target never received the initiating packet because ${state.forwardMatchedRuleId} dropped it on the ${state.direction} leg.`,
          };
        }

        if (state.firewallMode === 'stateful-sg' && state.conntrackEntry !== null) {
          const replyTupleLabel =
            state.protocol === 'ICMP'
              ? `ICMP ${state.replyTuple.sourceIp} → ${state.replyTuple.destinationIp}`
              : `${state.replyTuple.sourceIp}:${state.replyTuple.sourcePort} → ${state.replyTuple.destinationIp}:${state.replyTuple.destinationPort}`;
          return {
            ...state,
            stage: 4,
            returnEvaluations: [],
            returnVerdict: 'ALLOW',
            returnMatchedRuleId: 'CONNTRACK-ESTABLISHED',
            returnMechanism: 'conntrack-state-match',
            diagnosticSummary: `Stateful conntrack matched reply tuple ${replyTupleLabel} as ESTABLISHED — return traffic permitted automatically without ephemeral return rules!`,
          };
        }

        const reverseChain =
          state.replyTuple.direction === 'inbound'
            ? state.inboundRules
            : state.outboundRules;
        const returnResult = evaluateRuleChain(reverseChain, state.replyTuple);
        const returnFailSuffix =
          state.protocol === 'ICMP'
            ? `ICMP Echo Reply to ${state.replyTuple.destinationIp} hit ${returnResult.matchedRuleId} (DENY).`
            : `${state.replyTuple.direction} traffic to port ${state.replyTuple.destinationPort} hit ${returnResult.matchedRuleId} (DENY).`;

        return {
          ...state,
          stage: 4,
          returnEvaluations: returnResult.evaluations,
          returnVerdict: returnResult.verdict,
          returnMatchedRuleId: returnResult.matchedRuleId,
          returnMechanism: 'stateless-rule-evaluation',
          diagnosticSummary:
            returnResult.verdict === 'ALLOW'
              ? `Stateless ${state.replyTuple.direction} chain permitted return traffic via ${returnResult.matchedRuleId}.`
              : `Stateless NACL trap! Forward ${state.direction} passed ${state.forwardMatchedRuleId}, but return ${returnFailSuffix}`,
        };
      },
    },
    {
      id: 'finalize-verdict-and-audit',
      label: '5. Final Verdict & Least-Privilege Audit',
      description:
        'Combine forward and return leg outcomes into the end-to-end connection verdict, surface the decisive rule ID, and audit policy posture for world-open sensitive ports or shadowed rules.',
      apply: (state) => {
        if (state.inputError !== null) {
          return {
            ...state,
            stage: 5,
            finalVerdict: 'DENY',
            effectiveMatchedRuleId: 'INVALID-HEADER',
            diagnosticSummary: state.inputError,
          };
        }

        if (state.forwardVerdict !== 'ALLOW') {
          const shadowExplanation =
            state.shadowedAllowRuleId !== null
              ? ` (higher-priority deny ${state.forwardMatchedRuleId} shadowed ${state.shadowedAllowRuleId})`
              : '';
          return {
            ...state,
            stage: 5,
            finalVerdict: 'DENY',
            effectiveMatchedRuleId: state.forwardMatchedRuleId,
            diagnosticSummary: `FINAL VERDICT: DENY — Forward ${state.direction} packet dropped by ${state.forwardMatchedRuleId}${shadowExplanation}. Initiator experiences silent connection timeout (ETIMEDOUT).`,
          };
        }

        if (state.returnVerdict !== 'ALLOW') {
          return {
            ...state,
            stage: 5,
            finalVerdict: 'DENY',
            effectiveMatchedRuleId: state.returnMatchedRuleId,
            diagnosticSummary: `FINAL VERDICT: DENY — Asymmetric stateless drop! Forward leg matched ${state.forwardMatchedRuleId} (ALLOW), but return leg was dropped by ${state.returnMatchedRuleId} because stateless NACLs require explicit ephemeral return rules (1024–65535).`,
          };
        }

        const combinedRuleId = `${state.forwardMatchedRuleId} + ${state.returnMatchedRuleId}`;
        return {
          ...state,
          stage: 5,
          finalVerdict: 'ALLOW',
          effectiveMatchedRuleId: combinedRuleId,
          diagnosticSummary: `FINAL VERDICT: ALLOW — End-to-end ${state.protocol} flow permitted (${combinedRuleId}). ${
            state.securityAudit.leastPrivilegePassed && !state.securityAudit.hasShadowedRules
              ? 'Policy passes least-privilege and priority-ordering checks.'
              : 'Warning: policy has security posture findings below!'
          }`,
        };
      },
    },
  ];
}

export function hasCompletedFullEvaluation(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false;
  const s = state as Partial<FirewallEvaluatorState>;
  return s.stage === 5 && s.inputError === null;
}

export function hasAllowedEndToEndSession(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false;
  const s = state as Partial<FirewallEvaluatorState>;
  return (
    s.stage === 5 &&
    s.inputError === null &&
    s.forwardVerdict === 'ALLOW' &&
    s.returnVerdict === 'ALLOW' &&
    s.finalVerdict === 'ALLOW'
  );
}

export function hasLeastPrivilegePolicyPosture(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false;
  const s = state as Partial<FirewallEvaluatorState>;
  return (
    s.stage === 5 &&
    s.inputError === null &&
    Boolean(s.securityAudit?.leastPrivilegePassed) &&
    !s.securityAudit?.hasShadowedRules
  );
}

export const firewallRuleEvaluatorValidationRules: ValidationRule[] = [
  {
    id: 'rule-fw-complete-evaluation',
    label: 'Step through all 5 evaluation stages with valid IPv4 addresses and L4 ports',
    check: hasCompletedFullEvaluation,
  },
  {
    id: 'rule-fw-bidirectional-allow',
    label: 'Permit bidirectional end-to-end traffic across both forward and return paths',
    check: hasAllowedEndToEndSession,
  },
  {
    id: 'rule-fw-least-privilege-posture',
    label: 'Enforce least-privilege policy posture (no world-open 0.0.0.0/0 SSH/DB rules and zero shadowed rules)',
    check: hasLeastPrivilegePolicyPosture,
  },
];

export const firewallRuleEvaluatorSimulation: SimulationDefinition<FirewallEvaluatorState> = {
  id: 'net-sim-firewall-rule-evaluator',
  title: 'Stateful Firewall & Stateless NACL Rule Evaluator',
  description:
    'Evaluate a packet’s L3/L4 5-tuple step-by-step across priority-ordered chains, compare stateful conntrack return tracking against stateless NACL ephemeral return rules, and audit least-privilege posture.',
  parameters: [
    {
      key: 'firewallMode',
      label: 'Firewall Engine Mode',
      type: 'select',
      default: 'stateful-sg',
      options: [
        { label: 'Stateful Firewall (Azure NSG / Host Firewall / SG)', value: 'stateful-sg' },
        { label: 'Stateless Subnet NACL (inbound + outbound)', value: 'stateless-nacl' },
      ],
      description:
        'Compare stateful conntrack session tracking (including explicit priority-ordered DENY rules found in Azure NSGs & iptables/nftables; AWS SGs are allow-only) against stateless per-packet NACL chains.',
    },
    {
      key: 'direction',
      label: 'Initiating Packet Direction',
      type: 'select',
      default: 'inbound',
      options: [
        { label: 'Inbound (External / Bastion → App 10.20.2.0/24)', value: 'inbound' },
        { label: 'Outbound (App 10.20.2.0/24 → External / DB)', value: 'outbound' },
      ],
      description: 'Direction of the connection-initiating packet relative to subnet 10.20.2.0/24.',
    },
    {
      key: 'protocol',
      label: 'Protocol',
      type: 'select',
      default: 'TCP',
      options: [
        { label: 'TCP', value: 'TCP' },
        { label: 'UDP', value: 'UDP' },
        { label: 'ICMP', value: 'ICMP' },
      ],
      description: 'Transport / control protocol in the IPv4 Protocol field.',
    },
    {
      key: 'sourceIp',
      label: 'Source IPv4 Address',
      type: 'text',
      default: '198.51.100.42',
      description: 'Try 198.51.100.42 (Internet), 10.20.1.15 (Bastion), or 10.20.2.18 (App VM).',
    },
    {
      key: 'destinationIp',
      label: 'Destination IPv4 Address',
      type: 'text',
      default: '10.20.2.18',
      description: 'Try 10.20.2.18 (App VM), 10.20.3.30 (PostgreSQL), or 54.192.88.14 (Public API).',
    },
    {
      key: 'sourcePort',
      label: 'Source Port (Ephemeral)',
      type: 'number',
      default: 52140,
      min: 0,
      max: 65535,
      description: 'Client ephemeral port (typically 49152–65535; ignored for ICMP).',
    },
    {
      key: 'destinationPort',
      label: 'Destination Port (Service)',
      type: 'number',
      default: 443,
      min: 0,
      max: 65535,
      description: 'Target service port: try 443 (HTTPS), 22 (SSH), 5432 (PostgreSQL), or 53 (DNS).',
    },
    {
      key: 'allowEphemeralReturnRule',
      label: 'Include Stateless NACL Ephemeral Return Rules (1024–65535)',
      type: 'boolean',
      default: true,
      description: 'Toggle off in Stateless NACL mode to observe return-path drops on ephemeral ports.',
    },
    {
      key: 'ruleOrderingMode',
      label: 'Rule Priority & Least-Privilege Policy Preset',
      type: 'select',
      default: 'least-privilege',
      options: [
        { label: 'Hardened Least-Privilege Policy', value: 'least-privilege' },
        {
          label: 'Misordered Priority (Broad DENY 90 Shadows ALLOW 100)',
          value: 'shadowed-deny-before-allow',
        },
        {
          label: 'Overly Permissive SSH (0.0.0.0/0 → TCP 22)',
          value: 'overly-permissive-ssh',
        },
      ],
      description: 'Test priority-ordering shadowing bugs and least-privilege SSH exposure.',
    },
  ],
  createInitialState,
  steps: buildSteps,
};

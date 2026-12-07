import type { SimulationDefinition, SimulationParams } from '../../../engines/simulation/types';
import {
  calculateCidr,
  isSameSubnet,
  parseIpv4,
  prefixToMaskUint32,
  uint32ToBinaryOctets,
  uint32ToIpv4,
  type CidrAllocationMode,
  type CidrCalculationResult,
} from './cidr-math';

export interface CapacityAuditResult {
  readonly requiredHosts: number;
  readonly usableHostCount: number;
  readonly meetsRequirement: boolean;
  readonly headroom: number;
  readonly utilizationPercent: number;
  readonly recommendedPrefix: number | null;
  readonly summary: string;
}

export type ForwardingOutcome =
  | 'invalid-destination'
  | 'loopback-kernel'
  | 'same-host-local'
  | 'limited-broadcast-lan'
  | 'direct-layer2-lan'
  | 'default-gateway-routed';

export interface ForwardingCheckResult {
  readonly destinationInput: string;
  readonly validDestination: boolean;
  readonly error: string | null;
  readonly destinationCanonical: string | null;
  readonly destinationBinary: string | null;
  readonly destinationMaskedNetwork: string | null;
  readonly destinationMaskedBinary: string | null;
  readonly sameSubnet: boolean;
  readonly defaultGatewayIp: string | null;
  readonly outcome: ForwardingOutcome;
  readonly explanation: string;
}

export interface CidrSubnetCalculatorState {
  readonly stage: 0 | 1 | 2 | 3 | 4;
  readonly ipInput: string;
  readonly prefixLength: number;
  readonly mode: CidrAllocationMode;
  readonly requiredHosts: number;
  readonly destinationIpInput: string;
  readonly inputError: string | null;
  readonly hostBitsNonZero: boolean;
  readonly calculation: CidrCalculationResult | null;
  readonly capacityAudit: CapacityAuditResult | null;
  readonly forwardingCheck: ForwardingCheckResult | null;
}

interface ParsedParams {
  ipInput: string;
  prefixLength: number;
  mode: CidrAllocationMode;
  requiredHosts: number;
  destinationIpInput: string;
}

function readParams(params: SimulationParams): ParsedParams {
  const rawMode = String(params.mode ?? 'standard');
  const mode: CidrAllocationMode =
    rawMode === 'aws-vpc' || rawMode === 'azure-vnet' ? rawMode : 'standard';

  return {
    ipInput: String(params.ip ?? '192.168.1.10').trim(),
    prefixLength: Number(params.prefixLength ?? 24),
    mode,
    requiredHosts: Number(params.requiredHosts ?? 50),
    destinationIpInput: String(params.destinationIp ?? '192.168.1.200').trim(),
  };
}

/**
 * Finds the longest (most specific) legal prefix length in `mode` that can accommodate
 * `requiredHosts`. Returns `null` if `requiredHosts` exceeds the mode's permitted subnet range.
 */
export function findRecommendedPrefix(
  requiredHosts: number,
  mode: CidrAllocationMode,
): number | null {
  if (!Number.isFinite(requiredHosts) || requiredHosts < 1) {
    return null;
  }
  const maxPrefix = mode === 'aws-vpc' ? 28 : mode === 'azure-vnet' ? 29 : 32;
  const minPrefix = mode === 'aws-vpc' ? 16 : mode === 'azure-vnet' ? 2 : 0;
  for (let prefix = maxPrefix; prefix >= minPrefix; prefix -= 1) {
    const sample = calculateCidr('0.0.0.0', prefix, mode);
    if (sample.usableHostCount >= requiredHosts) {
      return prefix;
    }
  }
  return null;
}

function computeCapacityAudit(
  calc: CidrCalculationResult,
  requiredHosts: number,
): CapacityAuditResult {
  const normalizedRequired = Math.max(1, Math.trunc(requiredHosts));
  const meetsRequirement = calc.usableHostCount >= normalizedRequired;
  const headroom = calc.usableHostCount - normalizedRequired;
  const utilizationPercent =
    calc.usableHostCount === 0
      ? 100
      : Math.min(100, Math.round((normalizedRequired / calc.usableHostCount) * 1000) / 10);
  const recommendedPrefix = findRecommendedPrefix(normalizedRequired, calc.mode);

  const modeName =
    calc.mode === 'standard'
      ? 'standard IETF'
      : calc.mode === 'aws-vpc'
        ? 'AWS VPC (-5 reserved)'
        : 'Azure VNet (-5 reserved)';

  const recSuffix =
    recommendedPrefix !== null ? ` Tightest fitting prefix in ${modeName} mode: /${recommendedPrefix}.` : '';

  const summary = meetsRequirement
    ? `Fits ${normalizedRequired.toLocaleString('en-US')} required hosts with ${headroom.toLocaleString('en-US')} spare usable IPs (${utilizationPercent}% of usable pool).${recSuffix}`
    : `Insufficient capacity: /${calc.prefixLength} in ${modeName} mode provides ${calc.usableHostCount.toLocaleString('en-US')} usable IPs, which is ${Math.abs(headroom).toLocaleString('en-US')} short of ${normalizedRequired.toLocaleString('en-US')}.${recSuffix}`;

  return {
    requiredHosts: normalizedRequired,
    usableHostCount: calc.usableHostCount,
    meetsRequirement,
    headroom,
    utilizationPercent,
    recommendedPrefix,
    summary,
  };
}

function deriveDefaultGateway(calc: CidrCalculationResult): string | null {
  if (calc.prefixLength === 0 || calc.prefixLength === 32) {
    return null;
  }
  if (calc.prefixLength === 31) {
    // On an RFC 3021 /31 point-to-point link, the peer router is the other address in the pair.
    const peerUint32 = (calc.inputUint32 ^ 1) >>> 0;
    return uint32ToIpv4(peerUint32);
  }
  if (calc.mode !== 'standard' && calc.prefixLength >= 30) {
    return null;
  }
  // Conventional and AWS/Azure (+1) gateway address
  return uint32ToIpv4((calc.networkUint32 + 1) >>> 0);
}

function computeForwardingCheck(
  calc: CidrCalculationResult,
  destinationIpInput: string,
): ForwardingCheckResult {
  const defaultGatewayIp = deriveDefaultGateway(calc);

  let destUint32: number;
  try {
    destUint32 = parseIpv4(destinationIpInput);
  } catch (err) {
    return {
      destinationInput: destinationIpInput,
      validDestination: false,
      error: err instanceof Error ? err.message : 'Invalid destination IPv4 address.',
      destinationCanonical: null,
      destinationBinary: null,
      destinationMaskedNetwork: null,
      destinationMaskedBinary: null,
      sameSubnet: false,
      defaultGatewayIp,
      outcome: 'invalid-destination',
      explanation: 'Cannot perform bitwise subnet comparison until destinationIp is a valid dotted-quad IPv4 address.',
    };
  }

  const destCanonical = uint32ToIpv4(destUint32);
  const destBinary = uint32ToBinaryOctets(destUint32);
  const maskUint32 = prefixToMaskUint32(calc.prefixLength);
  const destMaskedUint32 = (destUint32 & maskUint32) >>> 0;
  const destMaskedNetwork = uint32ToIpv4(destMaskedUint32);
  const destMaskedBinary = uint32ToBinaryOctets(destMaskedUint32);

  if (destUint32 === 0) {
    return {
      destinationInput: destinationIpInput,
      validDestination: false,
      error: '0.0.0.0 is the unspecified/wildcard address and is NEVER a valid destination host IP on the wire.',
      destinationCanonical: destCanonical,
      destinationBinary: destBinary,
      destinationMaskedNetwork: destMaskedNetwork,
      destinationMaskedBinary: destMaskedBinary,
      sameSubnet: false,
      defaultGatewayIp,
      outcome: 'invalid-destination',
      explanation:
        '0.0.0.0 can bind local listening sockets or represent 0.0.0.0/0 in a route table, but packets cannot target 0.0.0.0 as a remote host.',
    };
  }

  // RFC 919 / RFC 1122 limited broadcast (255.255.255.255) never leaves the local broadcast domain
  if (destUint32 === 0xffffffff) {
    return {
      destinationInput: destinationIpInput,
      validDestination: true,
      error: null,
      destinationCanonical: destCanonical,
      destinationBinary: destBinary,
      destinationMaskedNetwork: destMaskedNetwork,
      destinationMaskedBinary: destMaskedBinary,
      sameSubnet: true,
      defaultGatewayIp,
      outcome: 'limited-broadcast-lan',
      explanation:
        '255.255.255.255 is the limited broadcast address (used by protocols such as DHCP Discover). Routers never forward it beyond the local link; standard Ethernet maps it to FF:FF:FF:FF:FF:FF, while AWS VPC and Azure VNet block L2 broadcast.',
    };
  }

  // Check 127.0.0.0/8 loopback destination
  if (((destUint32 >>> 24) & 0xff) === 127) {
    return {
      destinationInput: destinationIpInput,
      validDestination: true,
      error: null,
      destinationCanonical: destCanonical,
      destinationBinary: destBinary,
      destinationMaskedNetwork: destMaskedNetwork,
      destinationMaskedBinary: destMaskedBinary,
      sameSubnet: isSameSubnet(calc.inputIp, destCanonical, calc.prefixLength),
      defaultGatewayIp,
      outcome: 'loopback-kernel',
      explanation: `${destCanonical} is inside 127.0.0.0/8 loopback space: the OS kernel short-circuits the packet on the virtual lo interface without touching ARP, Ethernet, or the default gateway.`,
    };
  }

  const sameSubnet = isSameSubnet(calc.inputIp, destCanonical, calc.prefixLength);

  if (destUint32 === calc.inputUint32) {
    return {
      destinationInput: destinationIpInput,
      validDestination: true,
      error: null,
      destinationCanonical: destCanonical,
      destinationBinary: destBinary,
      destinationMaskedNetwork: destMaskedNetwork,
      destinationMaskedBinary: destMaskedBinary,
      sameSubnet: true,
      defaultGatewayIp,
      outcome: 'same-host-local',
      explanation: `Destination ${destCanonical} equals the source interface’s own IPv4 address; the OS delivers the packet internally via its local route table without sending frames onto the wire.`,
    };
  }

  if (sameSubnet) {
    const broadcastDetail =
      calc.broadcastAddress !== null && destCanonical === calc.broadcastAddress
        ? ` Note: ${destCanonical} is this subnet’s directed broadcast address (maps to Layer 2 FF:FF:FF:FF:FF:FF in standard Ethernet; dropped in AWS/Azure).`
        : '';
    return {
      destinationInput: destinationIpInput,
      validDestination: true,
      error: null,
      destinationCanonical: destCanonical,
      destinationBinary: destBinary,
      destinationMaskedNetwork: destMaskedNetwork,
      destinationMaskedBinary: destMaskedBinary,
      sameSubnet: true,
      defaultGatewayIp,
      outcome: 'direct-layer2-lan',
      explanation: `(${calc.inputIp} & ${calc.subnetMask}) == (${destCanonical} & ${calc.subnetMask}) == ${calc.networkAddress}. Both hosts share ${calc.normalizedCidr}, so the sender resolves ${destCanonical} directly on-link (via ARP) without involving the default gateway.${broadcastDetail}`,
    };
  }

  return {
    destinationInput: destinationIpInput,
    validDestination: true,
    error: null,
    destinationCanonical: destCanonical,
    destinationBinary: destBinary,
    destinationMaskedNetwork: destMaskedNetwork,
    destinationMaskedBinary: destMaskedBinary,
    sameSubnet: false,
    defaultGatewayIp,
    outcome: 'default-gateway-routed',
    explanation: `Source prefix is ${calc.networkAddress}, whereas (${destCanonical} & ${calc.subnetMask}) = ${destMaskedNetwork}. Because ${destCanonical} is outside ${calc.normalizedCidr}, the host keeps destination IP ${destCanonical} in the IPv4 header and frames the packet to Default Gateway ${defaultGatewayIp ?? 'next-hop router'}.`,
  };
}

function validateConfig(parsed: ParsedParams): { calc: CidrCalculationResult | null; error: string | null } {
  if (!Number.isInteger(parsed.requiredHosts) || parsed.requiredHosts < 1) {
    return {
      calc: null,
      error: `Invalid requiredHosts "${String(parsed.requiredHosts)}": enter an integer >= 1.`,
    };
  }
  try {
    const calc = calculateCidr(parsed.ipInput, parsed.prefixLength, parsed.mode);
    return { calc, error: null };
  } catch (err) {
    return {
      calc: null,
      error: err instanceof Error ? err.message : 'Invalid IPv4 or CIDR prefix length.',
    };
  }
}

export const cidrSubnetCalculatorSimulation: SimulationDefinition<CidrSubnetCalculatorState> = {
  id: 'net-sim-cidr-subnet-calculator',
  title: 'CIDR, Subnet Mask & Gateway Calculator',
  description:
    'Walks deterministically through 32-bit subnet masking, network/broadcast & cloud (-5) reservations, required host capacity sizing, and the bitwise local-vs-default-gateway forwarding check.',
  parameters: [
    {
      key: 'ip',
      label: 'Source / Reference IPv4 Address',
      type: 'text',
      default: '192.168.1.10',
      description: 'IPv4 address in dotted-decimal form (try 192.168.1.10, 172.25.10.5, 10.0.1.20).',
    },
    {
      key: 'prefixLength',
      label: 'CIDR Prefix Length (/0 – /32)',
      type: 'number',
      default: 24,
      min: 0,
      max: 32,
      description: 'Number of fixed leading network bits (try 12, 16, 24, 26, 29, 30, 31, 32).',
    },
    {
      key: 'mode',
      label: 'Address Allocation Mode',
      type: 'select',
      default: 'standard',
      options: [
        { label: 'Standard IETF (RFC 950 / RFC 3021)', value: 'standard' },
        { label: 'AWS VPC (-5 reserved subnet IPs)', value: 'aws-vpc' },
        { label: 'Azure VNet (-5 reserved subnet IPs)', value: 'azure-vnet' },
      ],
      description: 'Compare standard LAN/router rules against AWS VPC and Azure VNet 5-IP subnet reservations.',
    },
    {
      key: 'requiredHosts',
      label: 'Required Usable Hosts',
      type: 'number',
      default: 50,
      min: 1,
      max: 16777214,
      description: 'Target workload host count to audit against usable subnet capacity.',
    },
    {
      key: 'destinationIp',
      label: 'Destination IPv4 for Forwarding Check',
      type: 'text',
      default: '192.168.1.200',
      description: 'Target IPv4 address tested against the source subnet mask (try same-subnet, remote IP, 127.0.0.1, or 0.0.0.0).',
    },
  ],
  createInitialState: (params) => {
    const parsed = readParams(params);
    const { calc, error } = validateConfig(parsed);
    return {
      stage: 0,
      ipInput: parsed.ipInput,
      prefixLength: parsed.prefixLength,
      mode: parsed.mode,
      requiredHosts: parsed.requiredHosts,
      destinationIpInput: parsed.destinationIpInput,
      inputError: error,
      hostBitsNonZero: calc !== null ? calc.inputUint32 !== calc.networkUint32 : false,
      calculation: null,
      capacityAudit: null,
      forwardingCheck: null,
    };
  },
  steps: () => [
    {
      id: 'step-1-binary-mask-and-network',
      label: 'Step 1: Apply 32-Bit Subnet Mask (IP & Mask)',
      description:
        'Convert the IPv4 address and CIDR prefix length into 32-bit unsigned integers and apply bitwise AND to isolate the network prefix from the host identifier bits.',
      apply: (state, params) => {
        const parsed = readParams(params);
        const { calc, error } = validateConfig(parsed);
        return {
          ...state,
          ...parsed,
          stage: 1,
          inputError: error,
          hostBitsNonZero: calc !== null ? calc.inputUint32 !== calc.networkUint32 : false,
          calculation: calc,
        };
      },
    },
    {
      id: 'step-2-broadcast-and-usable-range',
      label: 'Step 2: Derive Broadcast, Usable Hosts & Cloud Reservations',
      description:
        'Set all host bits to 1 to find the upper boundary, then apply standard RFC rules (including /31 RFC 3021 and /32 host routes) or cloud -5 reserved IP rules.',
      apply: (state, params) => {
        const parsed = readParams(params);
        const { calc, error } = validateConfig(parsed);
        return {
          ...state,
          ...parsed,
          stage: 2,
          inputError: error,
          hostBitsNonZero: calc !== null ? calc.inputUint32 !== calc.networkUint32 : false,
          calculation: calc,
        };
      },
    },
    {
      id: 'step-3-host-capacity-audit',
      label: 'Step 3: Audit Usable Capacity Against Required Hosts',
      description:
        'Compare usable host IPs under the active mode against requiredHosts and compute the tightest CIDR prefix capable of holding the workload.',
      apply: (state, params) => {
        const parsed = readParams(params);
        const { calc, error } = validateConfig(parsed);
        return {
          ...state,
          ...parsed,
          stage: 3,
          inputError: error,
          hostBitsNonZero: calc !== null ? calc.inputUint32 !== calc.networkUint32 : false,
          calculation: calc,
          capacityAudit: calc ? computeCapacityAudit(calc, parsed.requiredHosts) : null,
        };
      },
    },
    {
      id: 'step-4-gateway-forwarding-check',
      label: 'Step 4: Bitwise Local-vs-Default-Gateway Check',
      description:
        'Mask destinationIp with the source subnet mask to decide whether the host delivers frames directly on the local link or forwards to its default gateway.',
      apply: (state, params) => {
        const parsed = readParams(params);
        const { calc, error } = validateConfig(parsed);
        return {
          ...state,
          ...parsed,
          stage: 4,
          inputError: error,
          hostBitsNonZero: calc !== null ? calc.inputUint32 !== calc.networkUint32 : false,
          calculation: calc,
          capacityAudit: calc ? computeCapacityAudit(calc, parsed.requiredHosts) : null,
          forwardingCheck: calc ? computeForwardingCheck(calc, parsed.destinationIpInput) : null,
        };
      },
    },
  ],
};

export function hasValidCidrBoundaries(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false;
  const s = state as Partial<CidrSubnetCalculatorState>;
  return (s.stage ?? 0) >= 2 && s.inputError === null && s.calculation !== null;
}

export function meetsRequiredHostCapacity(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false;
  const s = state as Partial<CidrSubnetCalculatorState>;
  return (
    (s.stage ?? 0) >= 3 &&
    s.inputError === null &&
    s.capacityAudit !== null &&
    Boolean(s.capacityAudit?.meetsRequirement)
  );
}

export function hasCompletedValidForwardingCheck(state: unknown): boolean {
  if (!state || typeof state !== 'object') return false;
  const s = state as Partial<CidrSubnetCalculatorState>;
  return (
    (s.stage ?? 0) >= 4 &&
    s.inputError === null &&
    s.forwardingCheck !== null &&
    Boolean(s.forwardingCheck?.validDestination)
  );
}

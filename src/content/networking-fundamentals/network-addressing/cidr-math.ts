// Pure, deterministic unsigned 32-bit IPv4 and CIDR math.
// Every bitwise operation uses `>>> 0` to coerce JavaScript's signed 32-bit
// bitwise results back into unsigned [0, 4294967295] integers, and address
// counts use `2 ** (32 - prefix)` rather than `1 << (32 - prefix)` so `/0`
// yields 4,294,967,296 instead of wrapping around 32-bit shift width.

export type CidrAllocationMode = 'standard' | 'aws-vpc' | 'azure-vnet';

export interface CloudReservedAddress {
  readonly offset: string;
  readonly address: string;
  readonly purpose: string;
}

export interface CidrCalculationResult {
  readonly inputIp: string;
  readonly inputUint32: number;
  readonly prefixLength: number;
  readonly hostBits: number;
  readonly mode: CidrAllocationMode;
  readonly subnetMask: string;
  readonly subnetMaskUint32: number;
  readonly wildcardMask: string;
  readonly wildcardMaskUint32: number;
  readonly networkAddress: string;
  readonly networkUint32: number;
  readonly normalizedCidr: string;
  readonly lastAddress: string;
  readonly lastAddressUint32: number;
  readonly broadcastAddress: string | null;
  readonly hasDirectedBroadcast: boolean;
  readonly totalAddresses: number;
  readonly usableHostCount: number;
  readonly firstUsableHost: string | null;
  readonly lastUsableHost: string | null;
  readonly ipBinary: string;
  readonly maskBinary: string;
  readonly networkBinary: string;
  readonly rfcNote: string | null;
  readonly cloudReservedIps: readonly CloudReservedAddress[];
}

export interface ParsedCidrNotation {
  readonly ip: string;
  readonly addressUint32: number;
  readonly prefixLength: number;
}

const OCTET_PATTERN = /^(0|[1-9]\d{0,2})$/;
const PREFIX_PATTERN = /^(0|[1-9]\d?)$/;

/**
 * Parses a dotted-quad IPv4 string into an unsigned 32-bit integer `[0, 4294967295]`.
 * Rejects leading zeros (`01`), negative signs, non-decimal digits, or octets > 255.
 */
export function parseIpv4(ip: string): number {
  const trimmed = ip.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4) {
    throw new Error(`Invalid IPv4 address "${ip}": expected four dotted decimal octets.`);
  }

  let result = 0;
  for (const part of parts) {
    if (!OCTET_PATTERN.test(part)) {
      throw new Error(`Invalid IPv4 octet "${part}" in "${ip}": octets must be canonical decimal integers 0–255.`);
    }
    const octet = Number(part);
    if (octet < 0 || octet > 255) {
      throw new Error(`Invalid IPv4 octet "${part}" in "${ip}": octet out of range 0–255.`);
    }
    result = ((result << 8) | octet) >>> 0;
  }

  return result >>> 0;
}

/**
 * Converts an unsigned 32-bit integer `[0, 4294967295]` into canonical dotted-decimal IPv4 notation.
 */
export function uint32ToIpv4(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new RangeError(`Invalid unsigned 32-bit IPv4 integer ${String(value)}: expected integer in [0, 4294967295].`);
  }
  const u = value >>> 0;
  return `${(u >>> 24) & 0xff}.${(u >>> 16) & 0xff}.${(u >>> 8) & 0xff}.${u & 0xff}`;
}

/**
 * Formats an unsigned 32-bit integer as four 8-bit binary octets (`xxxxxxxx.xxxxxxxx.xxxxxxxx.xxxxxxxx`).
 */
export function uint32ToBinaryOctets(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new RangeError(`Invalid unsigned 32-bit integer ${String(value)}: expected integer in [0, 4294967295].`);
  }
  const u = value >>> 0;
  const octets = [(u >>> 24) & 0xff, (u >>> 16) & 0xff, (u >>> 8) & 0xff, u & 0xff];
  return octets.map((o) => o.toString(2).padStart(8, '0')).join('.');
}

function assertValidPrefixLength(prefixLength: number): void {
  if (!Number.isInteger(prefixLength) || prefixLength < 0 || prefixLength > 32) {
    throw new RangeError(`Invalid IPv4 prefix length ${String(prefixLength)}: expected integer from 0 to 32.`);
  }
}

/**
 * Converts a CIDR prefix length `0..32` into an unsigned 32-bit subnet mask integer.
 * Special-cases `0` because `0xffffffff << 32` in JS shifts by `32 % 32 === 0`.
 */
export function prefixToMaskUint32(prefixLength: number): number {
  assertValidPrefixLength(prefixLength);
  if (prefixLength === 0) {
    return 0;
  }
  return ((0xffffffff << (32 - prefixLength)) >>> 0);
}

/**
 * Parses a `"<ipv4>/<prefix>"` CIDR notation string into its IPv4 and prefix components.
 */
export function parseCidrNotation(cidr: string): ParsedCidrNotation {
  const trimmed = cidr.trim();
  const slashParts = trimmed.split('/');
  if (slashParts.length !== 2) {
    throw new Error(`Invalid CIDR notation "${cidr}": expected "<ipv4>/<prefix>".`);
  }
  const [rawIp, rawPrefix] = slashParts as [string, string];
  if (!PREFIX_PATTERN.test(rawPrefix)) {
    throw new RangeError(`Invalid CIDR prefix "${rawPrefix}" in "${cidr}": expected integer from 0 to 32.`);
  }
  const prefixLength = Number(rawPrefix);
  assertValidPrefixLength(prefixLength);
  const addressUint32 = parseIpv4(rawIp);
  return {
    ip: uint32ToIpv4(addressUint32),
    addressUint32,
    prefixLength,
  };
}

function buildCloudReservedIps(
  networkUint32: number,
  lastAddressUint32: number,
  prefixLength: number,
  mode: 'aws-vpc' | 'azure-vnet',
): CloudReservedAddress[] {
  if (prefixLength > 29) {
    return [];
  }
  const routerRole = mode === 'aws-vpc' ? 'Intrinsic VPC router' : 'Azure VNet default gateway';
  const dnsRole = mode === 'aws-vpc' ? 'Amazon-provided DNS mapping' : 'Azure DNS IP mapping (primary)';
  const offset3Role =
    mode === 'aws-vpc' ? 'Reserved by AWS for future use' : 'Azure DNS IP mapping (secondary)';
  return [
    { offset: '+0', address: uint32ToIpv4(networkUint32), purpose: 'Network address' },
    { offset: '+1', address: uint32ToIpv4((networkUint32 + 1) >>> 0), purpose: routerRole },
    { offset: '+2', address: uint32ToIpv4((networkUint32 + 2) >>> 0), purpose: dnsRole },
    { offset: '+3', address: uint32ToIpv4((networkUint32 + 3) >>> 0), purpose: offset3Role },
    { offset: 'last', address: uint32ToIpv4(lastAddressUint32), purpose: 'Network broadcast address (reserved; broadcast not supported)' },
  ];
}

/**
 * Computes deterministic IPv4 CIDR boundaries, binary representations, and usable host capacity
 * under standard IETF rules (including RFC 3021 `/31` and `/32` host routes) or cloud (`-5`) rules.
 */
export function calculateCidr(
  ip: string,
  prefixLength: number,
  mode: CidrAllocationMode = 'standard',
): CidrCalculationResult {
  const inputUint32 = parseIpv4(ip);
  assertValidPrefixLength(prefixLength);
  if (mode !== 'standard' && mode !== 'aws-vpc' && mode !== 'azure-vnet') {
    throw new Error(`Invalid allocation mode "${String(mode)}".`);
  }

  const hostBits = 32 - prefixLength;
  const subnetMaskUint32 = prefixToMaskUint32(prefixLength);
  const wildcardMaskUint32 = (~subnetMaskUint32) >>> 0;
  const networkUint32 = (inputUint32 & subnetMaskUint32) >>> 0;
  const lastAddressUint32 = (networkUint32 | wildcardMaskUint32) >>> 0;
  const totalAddresses = 2 ** hostBits;

  const inputCanonical = uint32ToIpv4(inputUint32);
  const subnetMask = uint32ToIpv4(subnetMaskUint32);
  const wildcardMask = uint32ToIpv4(wildcardMaskUint32);
  const networkAddress = uint32ToIpv4(networkUint32);
  const lastAddress = uint32ToIpv4(lastAddressUint32);
  const normalizedCidr = `${networkAddress}/${prefixLength}`;

  const ipBinary = uint32ToBinaryOctets(inputUint32);
  const maskBinary = uint32ToBinaryOctets(subnetMaskUint32);
  const networkBinary = uint32ToBinaryOctets(networkUint32);

  if (mode === 'standard') {
    if (prefixLength <= 30) {
      return {
        inputIp: inputCanonical,
        inputUint32,
        prefixLength,
        hostBits,
        mode,
        subnetMask,
        subnetMaskUint32,
        wildcardMask,
        wildcardMaskUint32,
        networkAddress,
        networkUint32,
        normalizedCidr,
        lastAddress,
        lastAddressUint32,
        broadcastAddress: lastAddress,
        hasDirectedBroadcast: true,
        totalAddresses,
        usableHostCount: totalAddresses - 2,
        firstUsableHost: uint32ToIpv4((networkUint32 + 1) >>> 0),
        lastUsableHost: uint32ToIpv4((lastAddressUint32 - 1) >>> 0),
        ipBinary,
        maskBinary,
        networkBinary,
        rfcNote:
          prefixLength === 0
            ? 'Default route prefix (/0): matches the entire 32-bit IPv4 space (4,294,967,296 addresses).'
            : null,
        cloudReservedIps: [],
      };
    }

    if (prefixLength === 31) {
      return {
        inputIp: inputCanonical,
        inputUint32,
        prefixLength,
        hostBits,
        mode,
        subnetMask,
        subnetMaskUint32,
        wildcardMask,
        wildcardMaskUint32,
        networkAddress,
        networkUint32,
        normalizedCidr,
        lastAddress,
        lastAddressUint32,
        broadcastAddress: null,
        hasDirectedBroadcast: false,
        totalAddresses: 2,
        usableHostCount: 2,
        firstUsableHost: networkAddress,
        lastUsableHost: lastAddress,
        ipBinary,
        maskBinary,
        networkBinary,
        rfcNote:
          'RFC 3021 point-to-point link (/31): neither network nor directed broadcast is reserved, leaving both addresses usable for the two router endpoints.',
        cloudReservedIps: [],
      };
    }

    // prefixLength === 32
    return {
      inputIp: inputCanonical,
      inputUint32,
      prefixLength,
      hostBits,
      mode,
      subnetMask,
      subnetMaskUint32,
      wildcardMask,
      wildcardMaskUint32,
      networkAddress,
      networkUint32,
      normalizedCidr,
      lastAddress,
      lastAddressUint32,
      broadcastAddress: null,
      hasDirectedBroadcast: false,
      totalAddresses: 1,
      usableHostCount: 1,
      firstUsableHost: networkAddress,
      lastUsableHost: networkAddress,
      ipBinary,
      maskBinary,
      networkBinary,
      rfcNote:
        'Host route prefix (/32): pins all 32 bits to a single exact IPv4 address with no directed broadcast.',
      cloudReservedIps: [],
    };
  }

  // Cloud allocation modes: 'aws-vpc' | 'azure-vnet'
  const providerLabel = mode === 'aws-vpc' ? 'AWS VPC' : 'Azure VNet';
  if (prefixLength <= 29) {
    const usableHostCount = totalAddresses - 5;
    const providerSizeNote =
      mode === 'aws-vpc' && (prefixLength < 16 || prefixLength > 28)
        ? ` Note: ${providerLabel} enforces subnet sizes between /16 and /28 in production, even though the -5 reservation math leaves ${usableHostCount.toLocaleString('en-US')} addresses.`
        : mode === 'azure-vnet' && prefixLength === 29
          ? ' Azure VNet permits /29 as its smallest subnet size (3 usable IPs after the 5 reserved addresses).'
          : '';

    return {
      inputIp: inputCanonical,
      inputUint32,
      prefixLength,
      hostBits,
      mode,
      subnetMask,
      subnetMaskUint32,
      wildcardMask,
      wildcardMaskUint32,
      networkAddress,
      networkUint32,
      normalizedCidr,
      lastAddress,
      lastAddressUint32,
      broadcastAddress: lastAddress,
      hasDirectedBroadcast: false,
      totalAddresses,
      usableHostCount,
      firstUsableHost: uint32ToIpv4((networkUint32 + 4) >>> 0),
      lastUsableHost: uint32ToIpv4((lastAddressUint32 - 1) >>> 0),
      ipBinary,
      maskBinary,
      networkBinary,
      rfcNote: `${providerLabel} reserves 5 IPv4 addresses per subnet (+0 network, +1 router/gateway, ${mode === 'aws-vpc' ? '+2 DNS, +3 future use' : '+2 and +3 Azure DNS mapping'}, and the final broadcast slot).${providerSizeNote}`,
      cloudReservedIps: buildCloudReservedIps(networkUint32, lastAddressUint32, prefixLength, mode),
    };
  }

  // prefixLength >= 30 in cloud mode: 4, 2, or 1 total addresses cannot satisfy the 5-IP cloud reservation.
  return {
    inputIp: inputCanonical,
    inputUint32,
    prefixLength,
    hostBits,
    mode,
    subnetMask,
    subnetMaskUint32,
    wildcardMask,
    wildcardMaskUint32,
    networkAddress,
    networkUint32,
    normalizedCidr,
    lastAddress,
    lastAddressUint32,
    broadcastAddress: prefixLength === 30 ? lastAddress : null,
    hasDirectedBroadcast: false,
    totalAddresses,
    usableHostCount: 0,
    firstUsableHost: null,
    lastUsableHost: null,
    ipBinary,
    maskBinary,
    networkBinary,
    rfcNote: `${providerLabel} reserves 5 IPv4 addresses per subnet (+0, +1, +2, +3, and last). A /${prefixLength} block has only ${totalAddresses} total address${totalAddresses === 1 ? '' : 'es'}, leaving 0 usable host IPs (minimum subnet is /28 in AWS VPC and /29 in Azure VNet).`,
    cloudReservedIps: [],
  };
}

/**
 * Returns `true` when `ipA` and `ipB` share the exact same network prefix under `prefix`.
 */
export function isSameSubnet(ipA: string, ipB: string, prefix: number): boolean {
  const a = parseIpv4(ipA);
  const b = parseIpv4(ipB);
  const mask = prefixToMaskUint32(prefix);
  return ((a & mask) >>> 0) === ((b & mask) >>> 0);
}

/**
 * Returns `true` when two IPv4 CIDR blocks (`"<ip>/<prefix>"`) share at least one IPv4 address.
 */
export function doCidrsOverlap(cidrA: string, cidrB: string): boolean {
  const a = parseCidrNotation(cidrA);
  const b = parseCidrNotation(cidrB);

  const maskA = prefixToMaskUint32(a.prefixLength);
  const netA = (a.addressUint32 & maskA) >>> 0;
  const lastA = (netA | ((~maskA) >>> 0)) >>> 0;

  const maskB = prefixToMaskUint32(b.prefixLength);
  const netB = (b.addressUint32 & maskB) >>> 0;
  const lastB = (netB | ((~maskB) >>> 0)) >>> 0;

  return netA <= lastB && netB <= lastA;
}

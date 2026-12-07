import { describe, expect, it } from 'vitest';
import {
  calculateCidr,
  doCidrsOverlap,
  isSameSubnet,
  parseCidrNotation,
  parseIpv4,
  prefixToMaskUint32,
  uint32ToBinaryOctets,
  uint32ToIpv4,
} from './cidr-math';

describe('cidr-math unsigned 32-bit primitives', () => {
  it('parses and formats IPv4 addresses across the full unsigned 32-bit range without sign corruption', () => {
    expect(parseIpv4('0.0.0.0')).toBe(0);
    expect(parseIpv4('127.0.0.1')).toBe(2130706433);
    expect(parseIpv4('128.0.0.0')).toBe(2147483648); // high bit set — must stay positive!
    expect(parseIpv4('192.168.1.10')).toBe(3232235786);
    expect(parseIpv4('255.255.255.255')).toBe(4294967295);

    expect(uint32ToIpv4(0)).toBe('0.0.0.0');
    expect(uint32ToIpv4(2130706433)).toBe('127.0.0.1');
    expect(uint32ToIpv4(2147483648)).toBe('128.0.0.0');
    expect(uint32ToIpv4(3232235786)).toBe('192.168.1.10');
    expect(uint32ToIpv4(4294967295)).toBe('255.255.255.255');
  });

  it('formats 32-bit binary octets accurately', () => {
    expect(uint32ToBinaryOctets(parseIpv4('192.168.1.10'))).toBe(
      '11000000.10101000.00000001.00001010',
    );
    expect(uint32ToBinaryOctets(prefixToMaskUint32(12))).toBe(
      '11111111.11110000.00000000.00000000',
    );
  });

  it('computes unsigned 32-bit masks safely from /0 through /32', () => {
    expect(prefixToMaskUint32(0)).toBe(0);
    expect(uint32ToIpv4(prefixToMaskUint32(0))).toBe('0.0.0.0');
    expect(uint32ToIpv4(prefixToMaskUint32(8))).toBe('255.0.0.0');
    expect(uint32ToIpv4(prefixToMaskUint32(12))).toBe('255.240.0.0');
    expect(uint32ToIpv4(prefixToMaskUint32(16))).toBe('255.255.0.0');
    expect(uint32ToIpv4(prefixToMaskUint32(24))).toBe('255.255.255.0');
    expect(uint32ToIpv4(prefixToMaskUint32(26))).toBe('255.255.255.192');
    expect(uint32ToIpv4(prefixToMaskUint32(30))).toBe('255.255.255.252');
    expect(uint32ToIpv4(prefixToMaskUint32(31))).toBe('255.255.255.254');
    expect(prefixToMaskUint32(32)).toBe(4294967295);
    expect(uint32ToIpv4(prefixToMaskUint32(32))).toBe('255.255.255.255');
  });
});

describe('calculateCidr in standard mode across prefix boundaries', () => {
  it('computes /0 default route space without 32-bit bitshift overflow', () => {
    const r = calculateCidr('0.0.0.0', 0, 'standard');
    expect(r.normalizedCidr).toBe('0.0.0.0/0');
    expect(r.subnetMask).toBe('0.0.0.0');
    expect(r.networkAddress).toBe('0.0.0.0');
    expect(r.broadcastAddress).toBe('255.255.255.255');
    expect(r.hasDirectedBroadcast).toBe(true);
    expect(r.totalAddresses).toBe(4294967296);
    expect(r.usableHostCount).toBe(4294967294);
    expect(r.firstUsableHost).toBe('0.0.0.1');
    expect(r.lastUsableHost).toBe('255.255.255.254');
  });

  it('computes /8 private network boundaries (10.0.0.0/8)', () => {
    const r = calculateCidr('10.42.99.7', 8);
    expect(r.normalizedCidr).toBe('10.0.0.0/8');
    expect(r.subnetMask).toBe('255.0.0.0');
    expect(r.networkAddress).toBe('10.0.0.0');
    expect(r.broadcastAddress).toBe('10.255.255.255');
    expect(r.totalAddresses).toBe(16777216);
    expect(r.usableHostCount).toBe(16777214);
    expect(r.firstUsableHost).toBe('10.0.0.1');
    expect(r.lastUsableHost).toBe('10.255.255.254');
  });

  it('computes /12 mid-octet RFC 1918 boundary (172.16.0.0/12 -> 172.16.0.0..172.31.255.255)', () => {
    const r = calculateCidr('172.25.88.19', 12);
    expect(r.normalizedCidr).toBe('172.16.0.0/12');
    expect(r.subnetMask).toBe('255.240.0.0');
    expect(r.networkAddress).toBe('172.16.0.0');
    expect(r.broadcastAddress).toBe('172.31.255.255');
    expect(r.totalAddresses).toBe(1048576);
    expect(r.usableHostCount).toBe(1048574);
    expect(r.firstUsableHost).toBe('172.16.0.1');
    expect(r.lastUsableHost).toBe('172.31.255.254');
  });

  it('computes /16 block boundaries (10.0.0.0/16)', () => {
    const r = calculateCidr('10.0.200.45', 16);
    expect(r.normalizedCidr).toBe('10.0.0.0/16');
    expect(r.subnetMask).toBe('255.255.0.0');
    expect(r.networkAddress).toBe('10.0.0.0');
    expect(r.broadcastAddress).toBe('10.0.255.255');
    expect(r.totalAddresses).toBe(65536);
    expect(r.usableHostCount).toBe(65534);
    expect(r.firstUsableHost).toBe('10.0.0.1');
    expect(r.lastUsableHost).toBe('10.0.255.254');
  });

  it('computes /24 LAN boundaries (192.168.1.10/24 -> 254 usable hosts)', () => {
    const r = calculateCidr('192.168.1.10', 24);
    expect(r.normalizedCidr).toBe('192.168.1.0/24');
    expect(r.subnetMask).toBe('255.255.255.0');
    expect(r.wildcardMask).toBe('0.0.0.255');
    expect(r.networkAddress).toBe('192.168.1.0');
    expect(r.broadcastAddress).toBe('192.168.1.255');
    expect(r.hasDirectedBroadcast).toBe(true);
    expect(r.totalAddresses).toBe(256);
    expect(r.usableHostCount).toBe(254);
    expect(r.firstUsableHost).toBe('192.168.1.1');
    expect(r.lastUsableHost).toBe('192.168.1.254');
  });

  it('computes /26 fourth-octet split boundaries (64 total, 62 usable)', () => {
    const r = calculateCidr('192.168.1.130', 26);
    expect(r.normalizedCidr).toBe('192.168.1.128/26');
    expect(r.subnetMask).toBe('255.255.255.192');
    expect(r.networkAddress).toBe('192.168.1.128');
    expect(r.broadcastAddress).toBe('192.168.1.191');
    expect(r.totalAddresses).toBe(64);
    expect(r.usableHostCount).toBe(62);
    expect(r.firstUsableHost).toBe('192.168.1.129');
    expect(r.lastUsableHost).toBe('192.168.1.190');
  });

  it('computes /30 traditional point-to-point subnet (4 total, 2 usable)', () => {
    const r = calculateCidr('10.10.10.5', 30);
    expect(r.normalizedCidr).toBe('10.10.10.4/30');
    expect(r.subnetMask).toBe('255.255.255.252');
    expect(r.networkAddress).toBe('10.10.10.4');
    expect(r.broadcastAddress).toBe('10.10.10.7');
    expect(r.hasDirectedBroadcast).toBe(true);
    expect(r.totalAddresses).toBe(4);
    expect(r.usableHostCount).toBe(2);
    expect(r.firstUsableHost).toBe('10.10.10.5');
    expect(r.lastUsableHost).toBe('10.10.10.6');
  });

  it('handles RFC 3021 /31 point-to-point link with 2 usable endpoints and no broadcast', () => {
    const r = calculateCidr('10.10.10.7', 31);
    expect(r.normalizedCidr).toBe('10.10.10.6/31');
    expect(r.subnetMask).toBe('255.255.255.254');
    expect(r.networkAddress).toBe('10.10.10.6');
    expect(r.lastAddress).toBe('10.10.10.7');
    expect(r.broadcastAddress).toBeNull();
    expect(r.hasDirectedBroadcast).toBe(false);
    expect(r.totalAddresses).toBe(2);
    expect(r.usableHostCount).toBe(2);
    expect(r.firstUsableHost).toBe('10.10.10.6');
    expect(r.lastUsableHost).toBe('10.10.10.7');
    expect(r.rfcNote).toContain('RFC 3021');
  });

  it('handles /32 host route with 1 exact usable host and no broadcast', () => {
    const r = calculateCidr('192.168.1.10', 32);
    expect(r.normalizedCidr).toBe('192.168.1.10/32');
    expect(r.subnetMask).toBe('255.255.255.255');
    expect(r.networkAddress).toBe('192.168.1.10');
    expect(r.broadcastAddress).toBeNull();
    expect(r.hasDirectedBroadcast).toBe(false);
    expect(r.totalAddresses).toBe(1);
    expect(r.usableHostCount).toBe(1);
    expect(r.firstUsableHost).toBe('192.168.1.10');
    expect(r.lastUsableHost).toBe('192.168.1.10');
    expect(r.rfcNote).toContain('/32');
  });
});

describe('calculateCidr in cloud (-5 reserved IPs) modes', () => {
  it('reserves 5 IPs (+0, +1, +2, +3, last) for AWS VPC and Azure VNet when prefix <= 29', () => {
    const aws24 = calculateCidr('10.0.1.25', 24, 'aws-vpc');
    expect(aws24.totalAddresses).toBe(256);
    expect(aws24.usableHostCount).toBe(251);
    expect(aws24.firstUsableHost).toBe('10.0.1.4');
    expect(aws24.lastUsableHost).toBe('10.0.1.254');
    expect(aws24.cloudReservedIps).toHaveLength(5);
    expect(aws24.cloudReservedIps.map((item) => item.address)).toEqual([
      '10.0.1.0',
      '10.0.1.1',
      '10.0.1.2',
      '10.0.1.3',
      '10.0.1.255',
    ]);
    expect(aws24.cloudReservedIps[2]?.purpose).toContain('Amazon-provided DNS');
    expect(aws24.cloudReservedIps[3]?.purpose).toContain('AWS for future use');

    const azure29 = calculateCidr('10.0.2.8', 29, 'azure-vnet');
    expect(azure29.totalAddresses).toBe(8);
    expect(azure29.usableHostCount).toBe(3);
    expect(azure29.firstUsableHost).toBe('10.0.2.12');
    expect(azure29.lastUsableHost).toBe('10.0.2.14');
    expect(azure29.cloudReservedIps).toHaveLength(5);
    expect(azure29.cloudReservedIps[2]?.purpose).toContain('Azure DNS');
    expect(azure29.cloudReservedIps[3]?.purpose).toContain('Azure DNS');
  });

  it('returns 0 usable hosts and null first/last usable host for /30, /31, and /32 in cloud mode', () => {
    for (const prefix of [30, 31, 32]) {
      const aws = calculateCidr('10.0.1.0', prefix, 'aws-vpc');
      expect(aws.usableHostCount).toBe(0);
      expect(aws.firstUsableHost).toBeNull();
      expect(aws.lastUsableHost).toBeNull();
      expect(aws.rfcNote).toBeTruthy();

      const azure = calculateCidr('10.0.1.0', prefix, 'azure-vnet');
      expect(azure.usableHostCount).toBe(0);
      expect(azure.firstUsableHost).toBeNull();
      expect(azure.lastUsableHost).toBeNull();
      expect(azure.rfcNote).toBeTruthy();
    }
  });
});

describe('isSameSubnet, doCidrsOverlap, and invalid input handling', () => {
  it('determines whether two hosts share the same subnet across octet and non-octet boundaries', () => {
    expect(isSameSubnet('192.168.1.10', '192.168.1.250', 24)).toBe(true);
    expect(isSameSubnet('192.168.1.10', '192.168.2.10', 24)).toBe(false);

    // /26 split at .64
    expect(isSameSubnet('192.168.1.10', '192.168.1.62', 26)).toBe(true);
    expect(isSameSubnet('192.168.1.62', '192.168.1.65', 26)).toBe(false);

    // /12 RFC 1918 boundary: 172.16.0.1 and 172.31.255.254 are in /12; 172.32.0.1 is NOT!
    expect(isSameSubnet('172.16.0.1', '172.31.255.254', 12)).toBe(true);
    expect(isSameSubnet('172.16.0.1', '172.32.0.1', 12)).toBe(false);

    // Edge prefixes /0 and /32
    expect(isSameSubnet('1.1.1.1', '223.255.255.254', 0)).toBe(true);
    expect(isSameSubnet('192.168.1.10', '192.168.1.10', 32)).toBe(true);
    expect(isSameSubnet('192.168.1.10', '192.168.1.11', 32)).toBe(false);
  });

  it('detects overlapping vs non-overlapping CIDRs accurately', () => {
    expect(doCidrsOverlap('10.0.0.0/16', '10.0.1.0/24')).toBe(true);
    expect(doCidrsOverlap('10.0.1.0/24', '10.0.0.0/16')).toBe(true);
    expect(doCidrsOverlap('192.168.1.0/25', '192.168.1.128/25')).toBe(false);
    expect(doCidrsOverlap('172.16.0.0/12', '172.31.0.0/16')).toBe(true);
    expect(doCidrsOverlap('172.16.0.0/12', '172.32.0.0/16')).toBe(false);
    expect(doCidrsOverlap('0.0.0.0/0', '203.0.113.5/32')).toBe(true);
  });

  it('rejects malformed IPv4 strings, out-of-range octets, leading zeros, and bad prefixes', () => {
    expect(() => parseIpv4('')).toThrow();
    expect(() => parseIpv4('192.168.1')).toThrow();
    expect(() => parseIpv4('192.168.1.256')).toThrow();
    expect(() => parseIpv4('192.168.01.10')).toThrow();
    expect(() => parseIpv4('192.168.-1.10')).toThrow();
    expect(() => parseIpv4('192.168.1.10.5')).toThrow();

    expect(() => uint32ToIpv4(-1)).toThrow(RangeError);
    expect(() => uint32ToIpv4(4294967296)).toThrow(RangeError);
    expect(() => uint32ToIpv4(1.5)).toThrow(RangeError);

    expect(() => prefixToMaskUint32(-1)).toThrow(RangeError);
    expect(() => prefixToMaskUint32(33)).toThrow(RangeError);
    expect(() => prefixToMaskUint32(24.5)).toThrow(RangeError);

    expect(() => calculateCidr('999.0.0.1', 24)).toThrow();
    expect(() => calculateCidr('10.0.0.0', 33)).toThrow(RangeError);

    expect(() => parseCidrNotation('10.0.0.0')).toThrow();
    expect(() => parseCidrNotation('10.0.0.0/33')).toThrow(RangeError);
    expect(() => parseCidrNotation('10.0.0.0/08')).toThrow(RangeError);
    expect(() => doCidrsOverlap('10.0.0.0/24', 'bad-cidr')).toThrow();
  });
});

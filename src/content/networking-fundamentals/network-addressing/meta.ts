// Eager metadata for Category 2 (Network Addressing Fundamentals).
// Never import concept body modules, simulations, or React views from here
// (ADR-007 metadata/body split).

import type { ConceptMeta } from '../../types';

export const macIpv4AndIpv6Addressing: ConceptMeta = {
  id: 'mac-ipv4-and-ipv6-addressing',
  title: 'MAC, IPv4, and IPv6 Addressing',
  description:
    'Physical and virtual network interfaces, link-local 48-bit MAC addresses, 32-bit IPv4 public/private/special addresses, and 128-bit IPv6 fundamentals.',
  status: 'available',
  learningObjectives: [
    'Distinguish physical NICs, virtual interfaces, and the loopback interface on a host',
    'Explain 48-bit MAC addresses, OUI vendor prefixes, FF:FF:FF:FF:FF:FF broadcast, and why MAC scope stops at Layer 2',
    'Classify public IPv4 addresses, RFC 1918 private blocks (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16), 127.0.0.1 loopback, and 0.0.0.0 wildcard/unspecified semantics',
    'Read compressed 128-bit IPv6 addresses and identify ::1 loopback, fe80::/10 link-local, and global unicast scopes without broadcast',
  ],
  prerequisites: ['network-foundations-and-models'],
  relatedConcepts: ['subnets-cidr-and-gateways', 'ethernet-switches-and-arp'],
  estimatedMinutes: 60,
  lessons: [
    {
      id: 'net-mac-ipv4-and-ipv6-addressing',
      title: 'Network Interfaces, MAC Addresses, and IPv4 Fundamentals',
      kind: 'concept',
    },
    {
      id: 'net-ipv4-private-ranges-and-special-ips',
      title: 'Public vs. Private IPv4 Ranges and Special Addresses',
      kind: 'concept',
    },
    {
      id: 'net-ipv6-fundamentals',
      title: 'IPv6 Addressing, Scopes, and Multicasting Without Broadcast',
      kind: 'concept',
    },
  ],
  labs: [
    {
      id: 'net-lab-local-ip-config',
      title: 'Lab 1: Inspect Local Interfaces, IP Addresses, Gateway, and MACs',
      type: 'hands-on',
    },
  ],
};

export const subnetsCidrAndGateways: ConceptMeta = {
  id: 'subnets-cidr-and-gateways',
  title: 'Subnets, CIDR, and Default Gateways',
  description:
    'Subnet masks, CIDR prefix notation, binary bit boundaries, network and broadcast addresses, local-vs-gateway forwarding checks, /31 and /32 edge cases, and cloud IP reservations.',
  status: 'available',
  learningObjectives: [
    'Derive network address, broadcast address, and usable host ranges from binary bit boundaries rather than memorized formulas',
    'Work through concrete prefixes including /24, /16, /12, /26, /30, RFC 3021 /31 point-to-point links, and /32 host routes',
    'Trace the bitwise AND subnet check a host performs to choose direct Layer 2 delivery versus its default gateway',
    'Account for the 5 reserved IPv4 addresses per subnet in AWS VPC and Azure VNet capacity planning',
  ],
  prerequisites: ['mac-ipv4-and-ipv6-addressing'],
  relatedConcepts: ['routers-forwarding-and-hop-by-hop-delivery', 'cloud-vnets-vpcs-subnets-and-routing'],
  estimatedMinutes: 65,
  lessons: [
    {
      id: 'net-subnets-cidr-and-gateways',
      title: 'Subnet Masks, CIDR Notation, and Binary Boundaries',
      kind: 'concept',
    },
    {
      id: 'net-subnetting-gateways-and-edge-prefixes',
      title: 'Default Gateways, Edge Prefixes (/31, /32), and Cloud Reservations',
      kind: 'concept',
    },
  ],
  labs: [
    {
      id: 'net-sim-cidr-subnet-calculator',
      title: 'CIDR, Subnet Mask & Gateway Calculator',
      type: 'simulation',
    },
  ],
};

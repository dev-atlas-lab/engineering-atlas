// Eager metadata for Category 7: Network Security Fundamentals.
// Never import concept content modules or simulations here (ADR-007).

import type { ConceptMeta } from '../../types';

export const firewallsStatefulFilteringAndNacls: ConceptMeta = {
  id: 'firewalls-stateful-filtering-and-nacls',
  title: 'Firewalls, Stateful Filtering, and Network ACLs',
  description:
    'How packet filters inspect L3/L4 5-tuples, how stateful connection tracking (conntrack) permits return traffic automatically while stateless Network ACLs require explicit ephemeral return rules, and how rule priority, implicit deny, and least-privilege policies secure cloud workloads.',
  status: 'available',
  learningObjectives: [
    'Evaluate packets against 5-tuple filter criteria ({protocol, srcIP, srcPort, dstIP, dstPort}) across priority-ordered chains and implicit default-deny baselines',
    'Contrast stateful connection tracking (conntrack NEW/ESTABLISHED/INVALID state tables) with stateless Network ACLs that evaluate inbound and outbound legs independently including ephemeral return ports (1024–65535 / 49152–65535)',
    'Design inbound and outbound least-privilege policies that eliminate world-open management/database ports and detect shadowed rules',
    'Explain how cloud Security Groups / Azure NSGs (NIC-level stateful filters) and Subnet NACLs (subnet-boundary stateless filters) layer together for defense in depth',
  ],
  prerequisites: ['subnets-cidr-and-gateways', 'tcp-connections-and-reliability'],
  relatedConcepts: [
    'nat-pat-and-network-segmentation',
    'cloud-connectivity-security-and-reference-architectures',
    'network-security',
  ],
  estimatedMinutes: 60,
  lessons: [
    {
      id: 'net-firewalls-stateful-filtering-and-nacls',
      title: 'Firewalls, 5-Tuple Matching, and Stateful Connection Tracking',
      kind: 'concept',
    },
    {
      id: 'net-cloud-security-groups-nacls-and-least-privilege',
      title: 'Stateless NACLs, Rule Priority, and Least-Privilege Cloud Filtering',
      kind: 'concept',
    },
  ],
  labs: [
    {
      id: 'net-sim-firewall-rule-evaluator',
      title: 'Stateful Firewall & Stateless NACL Rule Evaluator',
      type: 'simulation',
    },
  ],
};

export const natPatAndNetworkSegmentation: ConceptMeta = {
  id: 'nat-pat-and-network-segmentation',
  title: 'NAT, PAT, VPNs, Segmentation, and Zero Trust',
  description:
    'How SNAT/PAT and DNAT rewrite L3 IP addresses, L4 ports, and transport checksums across translation tables, why NAT is address translation rather than a security firewall, and how VPN encapsulation, VLAN/subnet segmentation, DMZs, and Zero Trust architecture isolate blast radius.',
  status: 'available',
  learningObjectives: [
    'Trace outbound Source NAT / Port Address Translation (SNAT/PAT) and inbound Destination NAT (DNAT) across L3 IP headers, L4 ports, and IP/TCP/UDP checksums',
    'Explain why NAT is an address conservation and routing mechanism rather than a substitute for stateful ingress and egress firewall policies',
    'Compare encrypted VPN tunnel encapsulation (IPsec and WireGuard outer vs. inner headers and MTU impact) with private L2 VLANs and L3 subnets',
    'Contrast perimeter-centric DMZ designs with Zero Trust architecture where source IP membership inside a private subnet never grants implicit trust',
  ],
  prerequisites: [
    'routers-forwarding-and-hop-by-hop-delivery',
    'ports-sockets-and-udp',
    'firewalls-stateful-filtering-and-nacls',
  ],
  relatedConcepts: [
    'encapsulation-and-decapsulation',
    'cloud-vnets-vpcs-subnets-and-routing',
    'docker-and-container-networking',
    'connecting-networks',
  ],
  estimatedMinutes: 55,
  lessons: [
    {
      id: 'net-nat-pat-and-network-segmentation',
      title: 'NAT, PAT (Port Address Translation), and Why NAT Is Not a Firewall',
      kind: 'concept',
    },
    {
      id: 'net-vpn-dmz-and-zero-trust-architecture',
      title: 'VPN Tunnels, Network Segmentation, DMZs, and Zero Trust Architecture',
      kind: 'concept',
    },
  ],
};

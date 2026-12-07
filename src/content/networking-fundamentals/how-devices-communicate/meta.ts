// Eager metadata for this category's concepts: ids, titles, status, and
// lesson/lab ids, titles, and order. Never import concept content modules
// from here — they load per concept through ../domain-loaders.ts.

import type { ConceptMeta } from '../../types';

export const ethernetSwitchesAndArp: ConceptMeta = {
  id: 'ethernet-switches-and-arp',
  title: 'Ethernet, Switches, and ARP',
  description:
    'Ethernet II frame anatomy, NIC MAC filtering, collision vs. broadcast domains, Layer 2 switch MAC learning and forwarding, IPv4 ARP, and IPv6 Neighbor Discovery Protocol.',
  status: 'available',
  learningObjectives: [
    'Inspect Ethernet II frames (destination MAC, source MAC, EtherType, payload, FCS) and distinguish collision domains from broadcast domains',
    'Trace how a Layer 2 switch populates its MAC address table from ingress source MACs and handles unknown unicast, known unicast, and broadcast frames',
    'Explain why IPv4 hosts on Ethernet need ARP to map an IP address to a MAC address, and contrast broadcast ARP with IPv6 Neighbor Discovery Protocol (NDP) over multicast',
  ],
  prerequisites: ['mac-ipv4-and-ipv6-addressing', 'network-topologies-and-performance'],
  relatedConcepts: ['routers-forwarding-and-hop-by-hop-delivery', 'docker-and-container-networking'],
  estimatedMinutes: 60,
  lessons: [
    {
      id: 'net-ethernet-switches-and-arp',
      title: 'Ethernet Frames, Collision Domains, and Broadcast Domains',
      kind: 'concept',
    },
    {
      id: 'net-layer2-switching-and-mac-tables',
      title: 'Layer 2 Switching and MAC Address Table Learning',
      kind: 'concept',
    },
    {
      id: 'net-arp-and-ipv6-neighbor-discovery',
      title: 'ARP and IPv6 Neighbor Discovery Protocol (NDP)',
      kind: 'concept',
    },
  ],
};

export const routersForwardingAndHopByHopDelivery: ConceptMeta = {
  id: 'routers-forwarding-and-hop-by-hop-delivery',
  title: 'Routers, Forwarding, and Hop-by-Hop Delivery',
  description:
    'Routing tables, longest-prefix match, IPv4 TTL / IPv6 Hop Limit loop protection, Layer 2 header rewriting at every Layer 3 hop, and same-subnet vs. cross-subnet packet delivery.',
  status: 'available',
  learningObjectives: [
    'Evaluate routing tables using longest-prefix match (LPM) across directly connected, static, dynamic, and default (0.0.0.0/0) routes',
    'Explain how IPv4 TTL and IPv6 Hop Limit decrement at every router hop and generate ICMP Time Exceeded to stop routing loops',
    'Trace srcMAC, dstMAC, srcIP, dstIP, and nextHop across same-subnet and cross-subnet paths, explaining why routers strip and rewrite Layer 2 headers while preserving end-to-end IP addresses',
  ],
  prerequisites: ['subnets-cidr-and-gateways', 'ethernet-switches-and-arp'],
  relatedConcepts: ['encapsulation-and-decapsulation', 'network-diagnostic-toolkit'],
  estimatedMinutes: 65,
  lessons: [
    {
      id: 'net-routers-forwarding-and-hop-by-hop-delivery',
      title: 'Routers, Longest-Prefix Match, and TTL Loop Protection',
      kind: 'concept',
    },
    {
      id: 'net-same-subnet-vs-cross-subnet-walkthrough',
      title: 'Same-Subnet vs. Cross-Subnet Hop-by-Hop Walkthrough',
      kind: 'concept',
    },
  ],
  labs: [
    {
      id: 'net-sim-arp-packet-forwarding',
      title: 'ARP, Switch & Router Packet Forwarding Simulator',
      type: 'simulation',
    },
  ],
};

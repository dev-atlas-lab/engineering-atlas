// Eager metadata for Understanding Computer Networks: ids, titles, status, and
// lesson/lab outlines only. Never import concept content or simulation modules
// from here — they load lazily per concept through ../concept-loaders.ts.

import type { ConceptMeta } from '../../types';

export const networkFoundationsAndModels: ConceptMeta = {
  id: 'network-foundations-and-models',
  title: 'Network Foundations and Models',
  description:
    'What a computer network is, how hosts, NICs, switches, and routers forward packets across links, and how client-server, peer-to-peer, LAN, WAN, home, and enterprise networks fit together.',
  status: 'available',
  learningObjectives: [
    'Explain how hosts, network interface cards (NICs), links, switches, and routers cooperate to move packets between machines',
    'Distinguish packet switching from circuit switching and trace what happens end-to-end when two computers communicate',
    'Compare client-server and peer-to-peer (P2P) communication models and identify their operational trade-offs',
    'Contrast LANs, WANs, and the Internet (autonomous systems), and explain why home networks bundle roles that enterprise networks separate',
  ],
  prerequisites: [],
  relatedConcepts: ['network-topologies-and-performance', 'why-layered-network-models-exist'],
  estimatedMinutes: 45,
  lessons: [
    {
      id: 'net-network-foundations-and-models',
      title: 'What Computer Networks Are and How Devices Connect',
      kind: 'concept',
    },
    {
      id: 'net-client-server-lan-wan-internet',
      title: 'Communication Patterns, LANs, WANs, and the Internet',
      kind: 'concept',
    },
  ],
};

export const networkTopologiesAndPerformance: ConceptMeta = {
  id: 'network-topologies-and-performance',
  title: 'Network Topologies and Performance',
  description:
    'Physical and logical topologies from star and mesh to datacenter leaf-spine fabrics, single points of failure, and the physics of bandwidth, throughput, latency, packet loss, and jitter.',
  status: 'available',
  learningObjectives: [
    'Distinguish physical wiring topology from logical traffic flow across star, mesh, bus, ring, and leaf-spine datacenter fabrics',
    'Evaluate link-scaling formulas, single points of failure (SPOFs), and failure blast radius under link or switch outages',
    'Separate link bandwidth, achieved throughput (goodput), and latency (propagation, serialization, queuing, and processing delay) without conflating capacity and speed',
    'Analyze how packet loss and jitter affect chatty APIs, synchronous databases, bulk transfers, and real-time media streams',
  ],
  prerequisites: ['network-foundations-and-models'],
  relatedConcepts: ['ethernet-switches-and-arp', 'proxies-load-balancers-and-cdns'],
  estimatedMinutes: 55,
  lessons: [
    {
      id: 'net-network-topologies-and-performance',
      title: 'Physical and Logical Topologies, Leaf-Spine, and Blast Radius',
      kind: 'concept',
    },
    {
      id: 'net-bandwidth-throughput-latency-jitter',
      title: 'Bandwidth, Throughput, Latency, Packet Loss, and Jitter',
      kind: 'concept',
    },
  ],
  labs: [
    {
      id: 'net-sim-topology-explorer',
      title: 'Network Topology & Performance Explorer',
      type: 'simulation',
    },
  ],
};

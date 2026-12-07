import type { ConceptMeta } from '../../types';

export const whyLayeredNetworkModelsExist: ConceptMeta = {
  id: 'why-layered-network-models-exist',
  title: 'Why Layered Network Models Exist & OSI vs. TCP/IP',
  description:
    'Why networking protocols are organized into modular layers, how the 4-layer TCP/IP stack compares to the 7-layer OSI reference model, and where real-world protocols blur layer boundaries.',
  status: 'available',
  learningObjectives: [
    'Explain how layered network architecture enables separation of concerns, abstraction, and multi-vendor interoperability',
    'Explain why engineers use OSI layer numbers (L2, L3, L4, L7) when debugging even though real OS kernels implement the TCP/IP stack',
    'Map all 7 OSI layers to the 4 TCP/IP layers along with their responsibilities, example protocols, and Protocol Data Units (PDUs)',
    'Identify where real protocols such as ARP, TLS, and MPLS span or blur theoretical layer boundaries',
  ],
  prerequisites: ['network-foundations-and-models'],
  relatedConcepts: ['osi-seven-layers-deep-dive', 'osi-troubleshooting-mental-model'],
  estimatedMinutes: 25,
  lessons: [
    {
      id: 'net-why-layered-network-models-exist',
      title: 'Why Layered Network Models Exist',
      kind: 'concept',
    },
    {
      id: 'net-tcp-ip-four-layer-model-and-osi-comparison',
      title: 'The TCP/IP Four-Layer Model vs. OSI',
      kind: 'comparison',
    },
  ],
};

export const osiSevenLayersDeepDive: ConceptMeta = {
  id: 'osi-seven-layers-deep-dive',
  title: 'The Seven OSI Layers: Deep Dive',
  description:
    'A layer-by-layer engineering tour from Layer 1 (Physical) through Layer 7 (Application) — covering responsibilities, PDUs, protocols, devices, role in an HTTP request, failure modes, and diagnostics.',
  status: 'available',
  learningObjectives: [
    'Analyze Layers 1, 2, and 3 (Physical, Data Link, Network) across responsibilities, PDUs, protocols, hardware/kernel components, failure modes, and diagnostics',
    'Analyze Layers 4, 5, 6, and 7 (Transport, Session, Presentation, Application) and explain how modern operating systems and libraries fold L5–L7 into user-space applications',
    'Trace the exact job each of the seven layers performs during a single real-world HTTPS request',
    'Recognize the structural limitations of the OSI reference model when applied to overlays, tunnels, and QUIC/HTTP/3',
  ],
  prerequisites: ['why-layered-network-models-exist', 'routers-forwarding-and-hop-by-hop-delivery'],
  relatedConcepts: ['encapsulation-and-decapsulation', 'osi-troubleshooting-mental-model'],
  estimatedMinutes: 40,
  lessons: [
    {
      id: 'net-osi-seven-layers-deep-dive',
      title: 'Lower Layers (L1–L3): Physical, Data Link, and Network',
      kind: 'concept',
    },
    {
      id: 'net-osi-upper-layers-transport-to-application',
      title: 'Upper Layers (L4–L7): Transport, Session, Presentation, and Application',
      kind: 'concept',
    },
  ],
};

export const encapsulationAndDecapsulation: ConceptMeta = {
  id: 'encapsulation-and-decapsulation',
  title: 'Encapsulation, Decapsulation, and Addressing Layers',
  description:
    'How headers and trailers wrap application bytes on the way down the sender stack, what changes vs. stays intact across router hops, how receivers decapsulate upward, and why MAC, IP, and port all exist.',
  status: 'available',
  learningObjectives: [
    'Trace downward encapsulation from Application Data through Transport Segment/Datagram, IP Packet, Ethernet Frame (header + FCS trailer), to Physical Bits',
    'Trace how intermediate routers rewrite Layer 2 frame headers and decrement IPv4 TTL/IPv6 Hop Limit while keeping end-to-end IP and Transport headers intact',
    'Explain why MAC addresses (link-local hop), IP addresses (routable network identity), and port numbers (socket demultiplexing) are distinct and non-interchangeable',
    'Diagnose MTU exhaustion and ICMP Fragmentation Needed (Path MTU Discovery) failures caused by header overhead',
  ],
  prerequisites: ['osi-seven-layers-deep-dive'],
  relatedConcepts: ['http-https-request-packet-journey', 'tcp-connections-and-reliability'],
  estimatedMinutes: 35,
  lessons: [
    {
      id: 'net-encapsulation-and-decapsulation',
      title: 'Encapsulation Down the Stack and Decapsulation Up the Stack',
      kind: 'concept',
    },
    {
      id: 'net-why-mac-ip-and-port-all-exist',
      title: 'Why MAC Address, IP Address, and Port Number All Exist',
      kind: 'concept',
    },
  ],
  labs: [
    {
      id: 'net-sim-encapsulation-inspector',
      title: 'OSI & TCP/IP Encapsulation Inspector',
      type: 'simulation',
    },
  ],
};

export const httpHttpsRequestPacketJourney: ConceptMeta = {
  id: 'http-https-request-packet-journey',
  title: 'End-to-End HTTP/HTTPS Request Packet Journey',
  description:
    'Follow a single HTTPS request chronologically on the wire — DNS resolution, gateway ARP, TCP 3-way handshake, TLS 1.3 key exchange, HTTP GET encapsulation, router forwarding, server decapsulation, and response.',
  status: 'available',
  learningObjectives: [
    'Order every network exchange required before the first byte of an HTTPS GET request leaves the client application',
    'Inspect how DNS, ARP, TCP, TLS 1.3, and HTTP interact across Layers 1–7 during an end-to-end request/response cycle',
    'Explain why ARP resolves the local default gateway MAC rather than the remote web server MAC',
    'Distinguish clean conceptual packet walkthroughs from real-world wire captures (pcap) involving TCP segmentation, TLS record encryption, and connection reuse',
  ],
  prerequisites: ['encapsulation-and-decapsulation'],
  relatedConcepts: ['dns-and-dhcp-fundamentals', 'http-https-tls-and-websockets'],
  estimatedMinutes: 35,
  lessons: [
    {
      id: 'net-http-https-request-packet-journey',
      title: 'Chronological Packet Journey of an HTTPS Request',
      kind: 'concept',
    },
    {
      id: 'net-conceptual-journey-vs-wire-captures',
      title: 'Conceptual Walkthrough vs. Real Packet Captures (pcap)',
      kind: 'practical',
    },
  ],
  labs: [
    {
      id: 'net-sim-http-request-lifecycle',
      title: 'End-to-End HTTP/HTTPS Request Packet Walkthrough',
      type: 'simulation',
    },
  ],
};

export const osiTroubleshootingMentalModel: ConceptMeta = {
  id: 'osi-troubleshooting-mental-model',
  title: 'OSI Layer Troubleshooting Mental Model',
  description:
    'A systematic engineering framework for isolating physical link drops, ARP/VLAN mismatches, IP routing black holes, TCP resets/timeouts, DNS failures, TLS handshake errors, and HTTP 5xx faults.',
  status: 'available',
  learningObjectives: [
    'Map concrete symptoms across physical links, Ethernet/ARP, IP routing, TCP connections, DNS, TLS, and HTTP to their originating layers',
    'Compare bottom-up, top-down, and divide-and-conquer troubleshooting strategies and choose the fastest starting point for a given outage',
    'Explain how lower-layer faults masquerade as upper-layer application timeouts or TLS stalls',
    'Select targeted diagnostic tools (ethtool, ip neigh, ip route, ping, ss, dig, openssl s_client, curl) to prove or rule out each layer',
  ],
  prerequisites: ['osi-seven-layers-deep-dive', 'encapsulation-and-decapsulation'],
  relatedConcepts: ['network-diagnostic-toolkit', 'diagnosing-real-world-network-failures'],
  estimatedMinutes: 30,
  lessons: [
    {
      id: 'net-osi-troubleshooting-mental-model',
      title: 'Mapping Network Failures Across Layers L1–L7',
      kind: 'troubleshooting',
    },
    {
      id: 'net-multi-layer-failure-interactions',
      title: 'Cross-Layer Interactions and Structured Triage',
      kind: 'troubleshooting',
    },
  ],
};

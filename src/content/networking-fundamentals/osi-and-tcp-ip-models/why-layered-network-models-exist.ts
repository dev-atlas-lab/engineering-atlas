import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const modularLayerSwapScene: SceneDefinition = {
  id: 'net-scene-why-layers-modular-swap',
  type: 'topology',
  title: 'Protocol Independence: Swapping Lower Media Without Rewriting Upper Layers',
  description:
    'An identical HTTP/TLS/TCP/IP conversation crosses laptop Wi-Fi, campus Ethernet, and ISP fiber-optic links without modifying a single byte of the application or transport code.',
  nodes: [
    {
      id: 'app-client',
      type: 'client',
      label: 'Browser (HTTP + TLS + TCP/IP)',
      position: { x: 80, y: 60 },
      data: { UpperStack: 'HTTP/2 · TLS 1.3 · TCP · IPv4', ChangesPerLink: 'No' },
      status: 'active',
    },
    {
      id: 'wifi-link',
      type: 'network',
      label: '802.11ax Wi-Fi (L1–L2)',
      position: { x: 80, y: 220 },
      data: { Media: '5 GHz Radio OFDM', Frame: '802.11 Frame' },
      status: 'active',
    },
    {
      id: 'eth-switch',
      type: 'gateway',
      label: 'Campus Router / Ethernet (L1–L3)',
      position: { x: 340, y: 220 },
      data: { Media: 'Cat6A Copper 10GBASE-T', Frame: 'Ethernet II Frame' },
      status: 'active',
    },
    {
      id: 'wan-fiber',
      type: 'network',
      label: 'ISP DWDM Fiber (L1–L3)',
      position: { x: 600, y: 220 },
      data: { Media: 'Single-mode Laser Optics', Frame: '100G Ethernet / MPLS' },
      status: 'active',
    },
    {
      id: 'app-server',
      type: 'server',
      label: 'API Server (HTTP + TLS + TCP/IP)',
      position: { x: 600, y: 60 },
      data: { UpperStack: 'HTTP/2 · TLS 1.3 · TCP · IPv4', ChangesPerLink: 'No' },
      status: 'active',
    },
  ],
  edges: [
    { id: 'c-wifi', source: 'app-client', target: 'wifi-link', edgeType: 'data', label: 'IP Packet handed to NIC', flow: 'allow' },
    { id: 'wifi-eth', source: 'wifi-link', target: 'eth-switch', edgeType: 'network', label: 'Swap L1/L2 to Copper', flow: 'allow' },
    { id: 'eth-fiber', source: 'eth-switch', target: 'wan-fiber', edgeType: 'network', label: 'Swap L1/L2 to Optics', flow: 'allow' },
    { id: 'fiber-srv', source: 'wan-fiber', target: 'app-server', edgeType: 'data', label: 'Same IP/TCP/TLS delivered', flow: 'allow' },
  ],
  boundaries: [
    { id: 'upper-contract', label: 'End-to-End Logical Contract (L3–L7)', kind: 'scope', nodeIds: ['app-client', 'app-server'] },
    { id: 'lower-media', label: 'Hop-by-Hop Physical & Link Media (L1–L2)', kind: 'network', nodeIds: ['wifi-link', 'eth-switch', 'wan-fiber'] },
  ],
  states: [
    {
      id: 'overview',
      label: 'Clean contract boundaries',
      description:
        'Each layer exposes a narrow service contract to the layer above it. The browser speaks HTTP over a TCP socket without knowing whether bits leave over Wi-Fi radio waves, copper voltage, or laser pulses.',
    },
    {
      id: 'media-transitions',
      label: 'Three physical media, one TCP/IP flow',
      description:
        'As the packet crosses Wi-Fi, campus copper Ethernet, and ISP optical fiber, Layer 1 and Layer 2 implementations change completely at every hop while the IP destination and TCP stream remain intact.',
      edgeOverrides: {
        'c-wifi': { animated: true },
        'wifi-eth': { animated: true },
        'eth-fiber': { animated: true },
        'fiber-srv': { animated: true },
      },
    },
  ],
};

const osiVsTcpIpBoundaryScene: SceneDefinition = {
  id: 'net-scene-osi-vs-tcpip-boundaries',
  type: 'topology',
  title: 'OSI 7-Layer Reference vs. Real OS TCP/IP Implementation & Boundary Spanners',
  description:
    'Real operating systems implement Application processes in user space, Transport + Internet in the kernel, and Link/Physical in NIC drivers and hardware, while protocols like ARP, TLS, and MPLS straddle classic boundaries.',
  nodes: [
    {
      id: 'user-space',
      type: 'client',
      label: 'User Space: TCP/IP Application (OSI L5–L7)',
      position: { x: 100, y: 50 },
      data: { Protocols: 'HTTP, gRPC, DNS, SSH', LibraryBoundary: 'TLS 1.3 (OpenSSL/BoringSSL)' },
      status: 'active',
    },
    {
      id: 'kernel-l4',
      type: 'server',
      label: 'OS Kernel: Transport (OSI L4)',
      position: { x: 100, y: 170 },
      data: { Protocols: 'TCP, UDP', Abstraction: 'Sockets & Ports' },
      status: 'active',
    },
    {
      id: 'kernel-l3',
      type: 'gateway',
      label: 'OS Kernel: Internet (OSI L3)',
      position: { x: 100, y: 290 },
      data: { Protocols: 'IPv4, IPv6, ICMP', Abstraction: 'Routing & Logical IPs' },
      status: 'active',
    },
    {
      id: 'nic-link',
      type: 'network',
      label: 'NIC Driver + PHY: Link (OSI L1–L2)',
      position: { x: 100, y: 410 },
      data: { Protocols: 'Ethernet, 802.11, Optics', Abstraction: 'MAC Frames & Wire Bits' },
      status: 'active',
    },
    {
      id: 'tls-span',
      type: 'key',
      label: 'TLS 1.3 (Spans L5–L6 / App)',
      position: { x: 470, y: 100 },
      data: { WhyBlurred: 'Negotiates sessions (L5) + encrypts bytes (L6) inside user-space libs' },
    },
    {
      id: 'arp-span',
      type: 'policy',
      label: 'ARP ("Layer 2.5" Glue)',
      position: { x: 470, y: 290 },
      data: { WhyBlurred: 'Carried in Ethernet frames (L2) to resolve IPv4 addresses (L3)' },
    },
    {
      id: 'mpls-span',
      type: 'loadbalancer',
      label: 'MPLS ("Layer 2.5" Shim)',
      position: { x: 470, y: 410 },
      data: { WhyBlurred: '32-bit label inserted directly between Ethernet L2 and IP L3 headers' },
    },
  ],
  edges: [
    { id: 'u-l4', source: 'user-space', target: 'kernel-l4', edgeType: 'data', label: 'Socket syscall', flow: 'allow' },
    { id: 'l4-l3', source: 'kernel-l4', target: 'kernel-l3', edgeType: 'data', label: 'Segment/Datagram', flow: 'allow' },
    { id: 'l3-nic', source: 'kernel-l3', target: 'nic-link', edgeType: 'data', label: 'IP Packet', flow: 'allow' },
    { id: 'tls-link', source: 'tls-span', target: 'user-space', edgeType: 'dependency', label: 'Linked into app' },
    { id: 'arp-link', source: 'arp-span', target: 'kernel-l3', edgeType: 'dependency', label: 'Maps IP → MAC' },
    { id: 'mpls-link', source: 'mpls-span', target: 'nic-link', edgeType: 'dependency', label: 'Between L2 & L3' },
  ],
  boundaries: [
    { id: 'os-stack', label: 'Actual Host Implementation Stack', kind: 'zone', nodeIds: ['user-space', 'kernel-l4', 'kernel-l3', 'nic-link'] },
    { id: 'blur-zone', label: 'Protocols That Blur Strict OSI Boxes', kind: 'scope', nodeIds: ['tls-span', 'arp-span', 'mpls-span'] },
  ],
  states: [
    {
      id: 'host-reality',
      label: '4 execution tiers in a real OS',
      description:
        'A Linux, Windows, or macOS machine does not run seven separate daemons. Applications + TLS live in user space, TCP/UDP + IP live in the OS kernel, and Ethernet framing + signal modulation live in the NIC driver and hardware.',
    },
    {
      id: 'boundary-spanners',
      label: 'Protocols that straddle boundaries',
      description:
        'Real-world engineering protocols solve practical problems rather than obeying textbook boxes: TLS spans L5/L6/L7, ARP glues L3 IP lookup onto L2 Ethernet frames, and MPLS inserts a forwarding label at "Layer 2.5".',
      nodeOverrides: {
        'tls-span': { status: 'active' },
        'arp-span': { status: 'active' },
        'mpls-span': { status: 'active' },
      },
      edgeOverrides: {
        'tls-link': { animated: true },
        'arp-link': { animated: true },
        'mpls-link': { animated: true },
      },
    },
  ],
};

const whyLayeredModelsExistLesson: LessonBody = {
  learningObjectives: [
    'Explain what happens when a communication system lacks layered separation of concerns',
    'Describe how strict interfaces between layers enable independent evolution and multi-vendor interoperability',
    'Explain why engineers speak in OSI layer numbers ("L4 load balancer", "L2 loop") while deploying the TCP/IP protocol suite',
  ],
  analogy:
    'Think of international air freight: the warehouse team packs an item into a sealed SKU box, the courier labels the street address on the carton, and the airline loads standardized cargo pallets onto either a Boeing or Airbus jet. Changing aircraft models never requires the warehouse to redesign its SKU boxes.',
  sections: [
    {
      heading: 'What Problem Do Layered Network Models Solve?',
      blocks: [
        {
          type: 'paragraph',
          text: 'Sending an API response from a server in Frankfurt to a phone in Tokyo requires solving dozens of wildly different physics and computer science problems simultaneously: modulating microwave and laser signals, detecting bit flips on noisy links, arbitrating access to shared Wi-Fi channels, routing across thousands of independent ISP networks, recovering dropped packets in order, encrypting secrets, and parsing JSON.',
        },
        {
          type: 'paragraph',
          text: 'Early 1970s proprietary network stacks (such as IBM SNA or DECnet) tightly coupled hardware framing, routing, and application semantics inside a single vendor vertical. Upgrading from coaxial cable to twisted-pair Ethernet or switching server vendors meant rewriting application networking code from scratch. **Layered network models** exist to break this monolithic coupling into horizontal tiers with narrow, standardized contracts.',
        },
        {
          type: 'list',
          items: [
            '**Separation of responsibilities:** Each layer solves exactly one class of problem — Physical handles raw bit signaling, Data Link handles local hop delivery, Network handles cross-network routing, Transport handles process-to-process reliability/multiplexing, and Application handles domain semantics.',
            '**Upward and downward abstraction:** An HTTP server calls `write(socket_fd, buf, len)` without caring whether the host NIC is 802.11ax Wi-Fi, 25GbE copper, or AWS Nitro virtual Ethernet. Conversely, an Ethernet switch forwards frames without caring whether they carry IPv4, IPv6, TCP, or QUIC.',
            '**Multi-vendor interoperability:** Because interfaces and wire formats at each layer are specified in public IETF RFCs and IEEE standards, an Apple iPhone chip, a Cisco Catalyst switch, a Juniper core router, and a Linux kernel on AMD EPYC interoperate out of the box.',
            '**Independent innovation velocity:** Engineers deployed HTTP/2, TLS 1.3, and Wi-Fi 7 on completely independent timelines because none of those upgrades required replacing IPv4/IPv6 routers in the middle of the Internet.',
          ],
        },
      ],
    },
    {
      heading: 'Why Engineers Debug with OSI Numbers When OS Kernels Run TCP/IP',
      blocks: [
        {
          type: 'paragraph',
          text: 'New engineers quickly notice an apparent contradiction: the Internet runs the **TCP/IP protocol suite** (standardized by the IETF), not the ISO/OSI protocol suite — yet production incident channels, cloud documentation, and architecture reviews constantly refer to **"L2 VLANs"**, **"L3 routing"**, **"L4 NLB"**, and **"L7 Ingress / WAF"**.',
        },
        {
          type: 'paragraph',
          text: 'The reason is **diagnostic precision**. TCP/IP groups Physical and Data Link together into a single "Link" layer, and folds Session, Presentation, and Application together into a single "Application" layer. When an outage hits, saying "the Link layer is broken" is too coarse: you must distinguish a dead fiber transceiver (**OSI Layer 1**) from a misconfigured VLAN tag or MAC table issue (**OSI Layer 2**). Similarly, saying "the Application layer failed" obscures whether a TLS certificate expired (**OSI Layer 6 concept**) or an upstream endpoint returned HTTP 500 (**OSI Layer 7**).',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: When you configure timeouts in an HTTP client library, OSI numbering tells you which failure each timeout catches — `connectTimeout` bounds L3/L4 TCP handshake completion, `tlsHandshakeTimeout` bounds L6 cryptographic negotiation, and `responseHeaderTimeout` bounds L7 server execution.',
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Cloud Engineer & DevOps Perspective: Cloud load balancers and Kubernetes networking primitives are named directly after OSI layers — AWS Network Load Balancer (L4 TCP/UDP), Application Load Balancer (L7 HTTP/gRPC), Kubernetes `Service` (L4), and Kubernetes `Ingress` / Gateway API `HTTPRoute` (L7). Knowing exact layer boundaries tells you immediately whether a proxy can inspect HTTP headers or preserve client TCP state.',
        },
      ],
    },
  ],
  visualization: modularLayerSwapScene,
  knowledgeCheck: [
    {
      id: 'net-kc-why-layered-network-models-exist-1',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective:
        'Explain how layered network architecture enables independent evolution across layers',
      prompt:
        'An enterprise upgrades its office access network from Wi-Fi 5 to Wi-Fi 6E and replaces 1G copper uplinks with 10G fiber, without changing a single line of code in its internal HTTPS microservices. Which architectural property of layered networking makes this possible?',
      options: [
        {
          id: 'a',
          label: 'Modern enterprise switches automatically translate HTTP and TLS payload formats to match upgraded physical media at Layer 7',
          correct: false,
          explanation:
            'Access switches forward Layer 2 frames and routers forward Layer 3 packets; neither inspects or rewrites Layer 7 HTTP semantics when physical media change.',
        },
        {
          id: 'b',
          label: 'Ethernet and Wi-Fi chips embed identical Layer 2 frame headers and radio timings so upper stacks see one shared wire format',
          correct: false,
          explanation:
            'Wi-Fi (802.11) and Ethernet (802.3) use completely different Layer 2 headers and physical signaling; NIC drivers abstract those differences beneath IP.',
        },
        {
          id: 'c',
          label: 'The OS kernel compiles separate vendor-specific microservice binaries whenever a new optical or wireless NIC driver is loaded',
          correct: false,
          explanation:
            'Applications bind standard OS sockets once and never recompile when hardware changes; the socket and IP interface isolates them from driver internals.',
        },
        {
          id: 'd',
          label: 'Upper layers rely only on abstract socket and packet interfaces, isolating IP, TCP, and HTTP from L1/L2 changes',
          correct: true,
          explanation:
            'Correct. Layering isolates L1/L2 physical signaling and link framing behind narrow service contracts so IP, TCP, TLS, and HTTP remain completely unchanged when media upgrades occur.',
        },
      ],
    },
    {
      id: 'net-kc-why-layered-network-models-exist-2',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Explain why engineers use OSI layer numbers when debugging TCP/IP systems',
      prompt:
        'During an incident, a colleague asks why your team distinguishes "L1 down" from "L2 down" when Linux implements the 4-layer TCP/IP stack that combines both into the Link layer. What is the best engineering explanation?',
      options: [
        {
          id: 'a',
          label: 'Splitting L1 (optics, cabling, carrier) from L2 (VLANs, STP, MAC framing) isolates distinct root causes and tools',
          correct: true,
          explanation:
            'Correct. An L1 failure (`NO-CARRIER`, unplugged cable, bad SFP) requires physical or optical remediation, whereas an L2 failure (link up, wrong VLAN ID, ARP failure, or blocked STP port) requires switch or interface configuration fixes.',
        },
        {
          id: 'b',
          label: 'The Linux kernel actually ships separate ISO OSI reference daemons that override TCP/IP Link drivers during diagnostic checks',
          correct: false,
          explanation:
            'Linux runs the TCP/IP stack in kernel space and NIC drivers, not separate ISO OSI daemons; engineers borrow OSI numbering strictly because its finer granularity sharpens troubleshooting.',
        },
        {
          id: 'c',
          label: 'TCP/IP defines Layer 1 optical transceivers inside the Internet layer, so Link-layer metrics only inspect Ethernet switching',
          correct: false,
          explanation:
            'In the 4-layer TCP/IP model, both Physical signaling and Data Link framing belong to the Link (Network Access) layer, not the Internet layer.',
        },
        {
          id: 'd',
          label: 'RFC 1122 forbids querying physical transceiver power or link CRC errors unless the interface is configured in OSI 7-layer mode',
          correct: false,
          explanation:
            'Standard Linux tools like `ethtool` and `ip link` expose physical carrier, optical DOM power, and Layer 2 frame counters natively without any special OS mode.',
        },
      ],
    },
  ],
};

const tcpIpComparisonLesson: LessonBody = {
  learningObjectives: [
    'Describe all four layers of the TCP/IP model (Link, Internet, Transport, Application) and map each to the 7-layer OSI model',
    'Match each layer to its core responsibility, example protocols, and Protocol Data Unit (PDU)',
    'Explain why OSI and TCP/IP are conceptual mental models rather than rigid physical boxes, using ARP, TLS, MPLS, and QUIC as concrete examples',
  ],
  sections: [
    {
      heading: 'The 4-Layer TCP/IP Model Mapped Against the 7-Layer OSI Model',
      blocks: [
        {
          type: 'paragraph',
          text: 'The **OSI (Open Systems Interconnection)** model was created in the late 1970s and early 1980s by ISO as a comprehensive **7-layer theoretical reference framework**. Around the same time, DARPA and the IETF built and deployed the working **4-layer TCP/IP architecture** (documented in RFC 1122) that powers the modern Internet. TCP/IP intentionally leaves physical/link specifics flexible at the bottom ("IP over everything") and leaves session/encoding details up to applications at the top.',
        },
        {
          type: 'comparisonTable',
          headers: [
            'OSI Layer',
            'TCP/IP Layer',
            'Primary Responsibility',
            'Example Protocols & Tech',
            'PDU Name',
          ],
          rows: [
            [
              '7 · Application',
              '4 · Application',
              'Application-specific semantics, resource verbs, status codes, naming',
              'HTTP/1.1, HTTP/2, HTTP/3, DNS, DHCP, SSH, SMTP, BGP',
              'Data (Message)',
            ],
            [
              '6 · Presentation',
              '4 · Application',
              'Data serialization, character encoding, compression, encryption/AEAD',
              'TLS 1.3 record crypto, JSON, Protobuf, UTF-8, gzip/Brotli',
              'Data',
            ],
            [
              '5 · Session',
              '4 · Application',
              'Session establishment, resumption tickets, RPC stream lifecycles',
              'TLS session resumption, HTTP cookies/sessions, gRPC streams, SMB',
              'Data',
            ],
            [
              '4 · Transport',
              '3 · Transport',
              'Host-to-host process demultiplexing (ports), reliability, flow/congestion control',
              'TCP, UDP, QUIC (over UDP), SCTP',
              'Segment (TCP) / Datagram (UDP)',
            ],
            [
              '3 · Network',
              '2 · Internet',
              'Logical addressing, subnetting, longest-prefix routing across networks',
              'IPv4, IPv6, ICMP, ICMPv6, OSPF, IPsec',
              'Packet',
            ],
            [
              '2 · Data Link',
              '1 · Link (Network Access)',
              'Adjacent-node framing, MAC addressing, VLAN tagging, link CRC error detection',
              'Ethernet (IEEE 802.3), Wi-Fi (802.11), 802.1Q VLAN, PPP, LACP',
              'Frame',
            ],
            [
              '1 · Physical',
              '1 · Link (Network Access)',
              'Bit-to-signal modulation over copper, optical fiber, or radio spectrum',
              '10GBASE-T, 100GBASE-LR4 optics, 5G NR / OFDM PHY, PCIe/SerDes',
              'Bits (Symbols)',
            ],
          ],
        },
      ],
    },
    {
      heading: 'Conceptual Models vs. Wire Reality: Where Protocols Blur Layer Boundaries',
      blocks: [
        {
          type: 'paragraph',
          text: 'A classic beginner trap is treating OSI or TCP/IP as seven or four rigid physical boxes welded inside a server. **Both models are maps, not the territory.** Real protocols were designed by pragmatic engineers optimizing latency, deployability, and middlebox compatibility — so many critical protocols intentionally span or sit between textbook layers:',
        },
        {
          type: 'list',
          items: [
            '**ARP (Address Resolution Protocol) — between L2 and L3:** ARP packets are encapsulated directly inside Ethernet frames (`EtherType 0x0806`) with no IP header, so they never get routed across L3 hops. Yet ARP exists solely to serve IPv4 (L3) by translating a next-hop IPv4 address into a 48-bit MAC address.',
            '**TLS 1.3 — spans L5, L6, and L7:** Textbooks often place TLS in L6 (encryption) and L5 (session state/resumption), while in TCP/IP it is linked as a user-space library right above the L4 TCP socket and negotiates L7 protocols via ALPN (`h2`, `http/1.1`).',
            '**MPLS (Multiprotocol Label Switching) — "Layer 2.5":** Service providers insert a 32-bit MPLS shim header directly after the L2 Ethernet header and before the L3 IP header so core routers can switch traffic at hardware speed using labels.',
            '**QUIC & HTTP/3 — merges L4 Transport and L6 Crypto over UDP:** Because ossified network middleboxes dropped unfamiliar L4 protocols, QUIC runs inside ordinary L4 UDP datagrams in user space, integrating stream multiplexing, congestion control, and TLS 1.3 encryption into a single unified protocol.',
            '**VXLAN / Geneve Overlays — L2 frames inside L4 UDP:** Cloud VPCs and Kubernetes CNIs (Cilium, Flannel, Calico VXLAN) wrap an entire inner L2 Ethernet + L3 Pod IP packet inside an outer L4 UDP datagram + outer L3 Node IP header — stacking two full layer models on top of each other!',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Reality Check: Never waste incident minutes arguing whether ARP is "truly Layer 2 or Layer 3" or whether TLS is "Layer 5 or Layer 6". Use layers to isolate dependencies: "Did L2 neighbor resolution succeed? Did the L4 TCP handshake complete? Did TLS fail before HTTP bytes flowed?"',
        },
      ],
    },
  ],
  visualization: osiVsTcpIpBoundaryScene,
  knowledgeCheck: [
    {
      id: 'net-kc-why-layered-network-models-exist-3',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective:
        'Map OSI layers to TCP/IP layers and their corresponding Protocol Data Units',
      prompt:
        'In the 4-layer TCP/IP model, which single layer consolidates OSI Layer 5 (Session), Layer 6 (Presentation), and Layer 7 (Application), and what is its Protocol Data Unit (PDU) called?',
      options: [
        {
          id: 'a',
          label: 'The Transport layer — PDU: Encrypted Session Frame',
          correct: false,
          explanation:
            'Transport corresponds to OSI Layer 4 (PDU: Segment for TCP or Datagram for UDP), whereas Frame is the Layer 2 Data Link PDU.',
        },
        {
          id: 'b',
          label: 'The Internet layer — PDU: Session-Encoded Packet',
          correct: false,
          explanation:
            'The Internet layer corresponds to OSI Layer 3 (Network), responsible for IP addressing and routing of Packets.',
        },
        {
          id: 'c',
          label: 'The Application layer — PDU: Data (or Message)',
          correct: true,
          explanation:
            'Correct. TCP/IP RFC 1122 intentionally groups session management, encoding/encryption (such as TLS), and application protocols (such as HTTP and DNS) into the Application layer, whose PDU is Data/Message.',
        },
        {
          id: 'd',
          label: 'The Network Access (Link) layer — PDU: Wire Bits',
          correct: false,
          explanation:
            'The Link (Network Access) layer consolidates OSI Layers 1 and 2 (Physical and Data Link, whose PDUs are Bits and Frames), not Layers 5–7.',
        },
      ],
    },
    {
      id: 'net-kc-why-layered-network-models-exist-4',
      type: 'multi-select',
      difficulty: 'intermediate',
      learningObjective:
        'Identify where real protocols such as ARP, TLS, MPLS, and VXLAN blur strict OSI boundaries',
      prompt:
        'Which TWO statements accurately describe how real-world networking protocols relate to theoretical OSI boundaries?',
      options: [
        {
          id: 'a',
          label: 'ARP rides directly inside Ethernet frames without an IP header to bridge Layer 3 IPv4 and Layer 2 MACs',
          correct: true,
          explanation:
            'Correct. ARP uses EtherType 0x0806 directly inside L2 Ethernet frames without an IP header to map an L3 IPv4 next-hop address to a hardware MAC address.',
        },
        {
          id: 'b',
          label: 'Overlay protocols like VXLAN wrap an inner L2/L3 packet inside outer L4 UDP, nesting one stack inside another',
          correct: true,
          explanation:
            'Correct. Cloud VPCs and Kubernetes CNIs regularly tunnel L2/L3 traffic inside UDP datagrams, showing that layers are composable abstractions rather than a single fixed sequence.',
        },
        {
          id: 'c',
          label: 'Linux kernels enforce seven separate process context switches—one per OSI layer—whenever a NIC receives an incoming packet',
          correct: false,
          explanation:
            'Linux processes L1–L2 in the NIC/driver, L3–L4 inside kernel softirq context, and L5–L7 inside the user-space process — never seven separate process switches.',
        },
        {
          id: 'd',
          label: 'Every IETF RFC requires protocols to fit exclusively within one numbered OSI layer before deployment on the public Internet',
          correct: false,
          explanation:
            'IETF designs protocols around practical interoperability and security (e.g., QUIC combining transport and TLS 1.3), not strict OSI box purity.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-why-layered-network-models-exist': whyLayeredModelsExistLesson,
    'net-tcp-ip-four-layer-model-and-osi-comparison': tcpIpComparisonLesson,
  },
  labs: {},
  simulations: {},
};

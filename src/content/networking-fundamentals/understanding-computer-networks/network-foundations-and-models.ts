import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const endToEndPacketScene: SceneDefinition = {
  id: 'net-end-to-end-packet-flow',
  type: 'topology',
  title: 'End-to-end packet switching across hosts, switches, and routers',
  description:
    'A client host transmits packets through its local access switch and edge router across a transit network to a destination router, switch, and server.',
  nodes: [
    {
      id: 'clientHost',
      type: 'client',
      label: 'Client Host · NIC',
      position: { x: 20, y: 120 },
      data: {
        Role: 'Originating endpoint',
        'NIC IP': '192.168.10.25/24',
        'MTU': '1500 bytes',
      },
      status: 'active',
    },
    {
      id: 'lanSwitchA',
      type: 'network',
      label: 'Access Switch A',
      position: { x: 170, y: 120 },
      data: {
        Role: 'Layer 2 local frame forwarding',
        'Lookup table': 'MAC address table',
      },
      status: 'active',
    },
    {
      id: 'edgeRouterA',
      type: 'gateway',
      label: 'Router A (Default Gateway)',
      position: { x: 320, y: 120 },
      data: {
        Role: 'Layer 3 inter-network routing',
        'LAN interface': '192.168.10.1/24',
        'Lookup table': 'IP routing table',
      },
      status: 'active',
    },
    {
      id: 'transitCore',
      type: 'network',
      label: 'Transit WAN Routers',
      position: { x: 470, y: 30 },
      data: {
        Role: 'Store-and-forward packet core',
        Multiplexing: 'Statistical packet switching',
      },
      status: 'active',
    },
    {
      id: 'edgeRouterB',
      type: 'gateway',
      label: 'Router B (Server Edge)',
      position: { x: 470, y: 210 },
      data: {
        Role: 'Destination network gateway',
        'LAN interface': '10.40.2.1/24',
      },
      status: 'active',
    },
    {
      id: 'lanSwitchB',
      type: 'network',
      label: 'Access Switch B',
      position: { x: 610, y: 210 },
      data: {
        Role: 'Datacenter rack switch',
        'Lookup table': 'MAC address table',
      },
      status: 'active',
    },
    {
      id: 'appServer',
      type: 'server',
      label: 'API Server · NIC',
      position: { x: 610, y: 50 },
      data: {
        Role: 'Listening endpoint',
        'NIC IP': '10.40.2.80/24',
        'Listening socket': 'TCP 443',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'client-swA',
      source: 'clientHost',
      target: 'lanSwitchA',
      edgeType: 'data',
      label: 'Cat6 access link',
      flow: 'allow',
    },
    {
      id: 'swA-rtrA',
      source: 'lanSwitchA',
      target: 'edgeRouterA',
      edgeType: 'data',
      label: 'LAN frame to gateway',
      flow: 'allow',
    },
    {
      id: 'rtrA-transit',
      source: 'edgeRouterA',
      target: 'transitCore',
      edgeType: 'network',
      label: 'Fiber uplink',
      flow: 'allow',
    },
    {
      id: 'transit-rtrB',
      source: 'transitCore',
      target: 'edgeRouterB',
      edgeType: 'network',
      label: 'Hop-by-hop routing',
      flow: 'allow',
    },
    {
      id: 'rtrB-swB',
      source: 'edgeRouterB',
      target: 'lanSwitchB',
      edgeType: 'data',
      label: 'Target subnet delivery',
      flow: 'allow',
    },
    {
      id: 'swB-server',
      source: 'lanSwitchB',
      target: 'appServer',
      edgeType: 'request',
      label: 'Reassembled stream',
      flow: 'allow',
    },
  ],
  boundaries: [
    {
      id: 'clientLanBoundary',
      label: 'Client Local Area Network (192.168.10.0/24)',
      kind: 'network',
      nodeIds: ['clientHost', 'lanSwitchA', 'edgeRouterA'],
    },
    {
      id: 'serverLanBoundary',
      label: 'Server Datacenter LAN (10.40.2.0/24)',
      kind: 'network',
      nodeIds: ['edgeRouterB', 'lanSwitchB', 'appServer'],
    },
  ],
  states: [
    {
      id: 'serialize-local',
      label: '1. Host segmentation & NIC serialization',
      description:
        'The client OS splits application data into bounded packets (up to the 1500-byte Ethernet MTU), wraps each packet in headers, and streams bits out of its NIC onto the local copper or Wi-Fi link to Access Switch A.',
      edgeOverrides: {
        'client-swA': { animated: true, label: '1500 B frame serialized' },
      },
    },
    {
      id: 'switch-to-gateway',
      label: '2. Local switching vs. default gateway handoff',
      description:
        'Because destination IP 10.40.2.80 lies outside 192.168.10.0/24, the client addresses the local frame to Router A. Access Switch A forwards the frame within the local LAN without inspecting or rewriting the IP header.',
      edgeOverrides: {
        'swA-rtrA': { animated: true, label: 'Switched by MAC' },
      },
    },
    {
      id: 'wan-packet-switching',
      label: '3. Store-and-forward routing across shared WAN links',
      description:
        'Router A strips the local frame header, consults its IP routing table, decrements TTL, and forwards the packet onto shared fiber trunks. Transit routers statistically multiplex packets from thousands of independent flows.',
      edgeOverrides: {
        'rtrA-transit': { animated: true },
        'transit-rtrB': { animated: true },
      },
    },
    {
      id: 'destination-delivery',
      label: '4. Final LAN delivery & kernel socket handoff',
      description:
        'Router B recognizes 10.40.2.80 as directly attached, encapsulates the packet for the API Server NIC via Switch B, and the server kernel places the verified payload bytes into the application receive buffer.',
      edgeOverrides: {
        'rtrB-swB': { animated: true },
        'swB-server': { animated: true, label: 'Delivered to TCP 443' },
      },
    },
    {
      id: 'congestion-drop',
      label: '5. Failure mode: router queue exhaustion',
      description:
        'Under a traffic microburst, a transit router output buffer fills completely and tail-drops newly arriving packets. Unlike a broken phone circuit, neighboring flows survive and endpoints retransmit only the lost packets.',
      nodeOverrides: {
        transitCore: {
          status: 'error',
          data: { 'Output queue': '100% full — tail drop active' },
        },
      },
      edgeOverrides: {
        'transit-rtrB': {
          flow: 'blocked',
          label: 'dropped: buffer full',
        },
      },
    },
  ],
};

const networkScalesAndModelsScene: SceneDefinition = {
  id: 'net-home-vs-enterprise-internet',
  type: 'topology',
  title: 'Home all-in-one gateway, Internet autonomous systems, and segmented enterprise networks',
  description:
    'Comparison of a home LAN using a single integrated gateway box connected across ISP autonomous systems to a tiered enterprise network with dedicated firewall, core switch, and redundant uplinks.',
  nodes: [
    {
      id: 'homeLaptop',
      type: 'client',
      label: 'Home Laptop',
      position: { x: 20, y: 60 },
      data: {
        Role: 'Client / P2P peer',
        'Private IP': '192.168.1.42',
      },
      status: 'active',
    },
    {
      id: 'homeGateway',
      type: 'gateway',
      label: 'Home All-in-One Box',
      position: { x: 180, y: 60 },
      data: {
        BundledRoles: 'Modem + Router + NAT + Firewall + Switch + Wi-Fi AP',
        'Failure domain': 'Single chassis SPOF',
      },
      status: 'active',
    },
    {
      id: 'ispAs',
      type: 'network',
      label: 'Consumer ISP (AS 64501)',
      position: { x: 350, y: 60 },
      data: {
        Role: 'Regional access autonomous system',
        Peering: 'IXP + transit BGP',
      },
      status: 'active',
    },
    {
      id: 'transitIxp',
      type: 'network',
      label: 'IXP / Tier-1 Transit (AS 64502)',
      position: { x: 350, y: 220 },
      data: {
        Role: 'Inter-AS BGP exchange',
        Ownership: 'Independent federation',
      },
      status: 'active',
    },
    {
      id: 'entEdge',
      type: 'gateway',
      label: 'Enterprise Edge Routers',
      position: { x: 520, y: 220 },
      data: {
        Role: 'Dual-ISP WAN termination',
        Redundancy: 'Active/active BGP uplinks',
      },
      status: 'active',
    },
    {
      id: 'entFirewall',
      type: 'firewall',
      label: 'Stateful Perimeter Firewall',
      position: { x: 520, y: 80 },
      data: {
        Role: 'Policy enforcement & DMZ isolation',
        Rule: 'Allow TCP 443 to web tier only',
      },
      status: 'active',
    },
    {
      id: 'entServer',
      type: 'server',
      label: 'Enterprise Service Cluster',
      position: { x: 680, y: 80 },
      data: {
        Role: 'Dedicated server VLAN',
        Uplink: 'Redundant core switches',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'laptop-homeGw',
      source: 'homeLaptop',
      target: 'homeGateway',
      edgeType: 'request',
      label: 'Wi-Fi / LAN',
      flow: 'allow',
    },
    {
      id: 'homeGw-isp',
      source: 'homeGateway',
      target: 'ispAs',
      edgeType: 'network',
      label: 'NAT public IP',
      flow: 'allow',
    },
    {
      id: 'isp-ixp',
      source: 'ispAs',
      target: 'transitIxp',
      edgeType: 'network',
      label: 'Inter-AS peering',
      flow: 'allow',
    },
    {
      id: 'ixp-entEdge',
      source: 'transitIxp',
      target: 'entEdge',
      edgeType: 'network',
      label: 'Primary WAN fiber',
      flow: 'allow',
    },
    {
      id: 'isp-entEdgeBackup',
      source: 'ispAs',
      target: 'entEdge',
      edgeType: 'network',
      label: 'Direct peering / secondary WAN',
      flow: 'allow',
    },
    {
      id: 'entEdge-fw',
      source: 'entEdge',
      target: 'entFirewall',
      edgeType: 'request',
      label: 'Inspected ingress',
      flow: 'allow',
    },
    {
      id: 'fw-entServer',
      source: 'entFirewall',
      target: 'entServer',
      edgeType: 'request',
      label: 'TCP 443 allowed',
      flow: 'allow',
    },
  ],
  boundaries: [
    {
      id: 'homeLan',
      label: 'Home LAN (Single Box)',
      kind: 'network',
      nodeIds: ['homeLaptop', 'homeGateway'],
    },
    {
      id: 'entCampus',
      label: 'Enterprise Network (Disaggregated Tiers)',
      kind: 'trust',
      nodeIds: ['entEdge', 'entFirewall', 'entServer'],
    },
  ],
  states: [
    {
      id: 'client-server-path',
      label: '1. Client-server request across Autonomous Systems',
      description:
        'The home laptop initiates an HTTPS connection. Its all-in-one gateway translates private IP 192.168.1.42 via NAT, and independent Autonomous Systems forward packets across an IXP to the enterprise edge, firewall, and server tier.',
      edgeOverrides: {
        'laptop-homeGw': { animated: true },
        'homeGw-isp': { animated: true },
        'isp-ixp': { animated: true },
        'ixp-entEdge': { animated: true },
        'entEdge-fw': { animated: true },
        'fw-entServer': { animated: true },
      },
    },
    {
      id: 'unsolicited-inbound-nat-drop',
      label: '2. Why unsolicited inbound P2P fails at home NAT',
      description:
        'When an external peer attempts to initiate a direct connection back to the home laptop without prior NAT state or port forwarding, the home gateway stateful firewall/NAT has no translation entry and drops the inbound packet.',
      edgeOverrides: {
        'homeGw-isp': {
          flow: 'deny',
          label: 'denied: unsolicited inbound to NAT',
        },
      },
    },
    {
      id: 'enterprise-wan-failover',
      label: '3. Enterprise resiliency vs. home single-box blast radius',
      description:
        'If the IXP primary WAN circuit goes down, the enterprise edge routers withdraw the dead BGP path and shift traffic onto their secondary WAN peering without dropping internal VLAN switching — whereas rebooting the home gateway severs Wi-Fi, wired LAN switching, NAT, and internet simultaneously.',
      nodeOverrides: {
        transitIxp: { status: 'error' },
      },
      edgeOverrides: {
        'ixp-entEdge': { flow: 'blocked', label: 'severed: fiber cut' },
        'isp-entEdgeBackup': { animated: true, label: 'BGP failover active' },
        'entEdge-fw': { animated: true },
        'fw-entServer': { animated: true },
      },
    },
  ],
};

const foundationsLesson: LessonBody = {
  learningObjectives: [
    'Identify the distinct engineering responsibilities of hosts, NICs, physical links, switches, and routers',
    'Explain why modern computer networks use statistical packet switching rather than dedicated circuit switching',
    'Trace the end-to-end journey of bytes from an application socket write across local switching and inter-network routing to a remote server',
  ],
  analogy:
    'Circuit switching is like reserving a private railway track exclusively between two cities for an entire conversation, even while no trains are moving. Packet switching is like breaking cargo into labeled shipping containers that share highways, interchanges, and sorting hubs alongside thousands of other shipments — rerouting around roadblocks without reserving empty asphalt.',
  sections: [
    {
      heading: 'Why Isolated Computers Need Networks — and What a Network Actually Is',
      blocks: [
        {
          type: 'paragraph',
          text: 'An isolated computer can execute instructions at billions of cycles per second in RAM and local NVMe storage, yet modern software almost never lives inside one chassis. User interfaces run on phones and browsers thousands of kilometers away from application APIs, stateful databases replicate commits across availability zones to survive hardware failure, and distributed worker pools divide computation that no single machine could finish in time. A computer network is the engineered system of hardware interfaces, physical transmission media, forwarding devices, and deterministic protocols that moves digital data reliably between autonomous machines.',
        },
        {
          type: 'paragraph',
          text: 'Strip away vendor marketing and cloud abstractions, and every computer network is built from five physical or virtualized building blocks working in concert:',
        },
        {
          type: 'comparisonTable',
          headers: ['Building Block', 'Primary Responsibility', 'What It Inspects / Operates On'],
          rows: [
            [
              'Host (Endpoint)',
              'Runs applications and an OS network stack (laptop, server, VM, container, phone, IoT sensor) that originates or consumes data.',
              'Application byte streams, sockets, IP addresses, and port numbers.',
            ],
            [
              'Network Interface Card (NIC)',
              'Bridges the host OS kernel memory (via DMA ring buffers) to a physical or virtual wire, converting binary frames into electrical voltages, laser pulses, or radio waves.',
              'Link-layer frames, hardware CRC checksums, and burned-in/assigned MAC addresses.',
            ],
            [
              'Link (Transmission Medium)',
              'Carries physical signals across space — twisted-pair copper (Cat6), single-mode or multi-mode optical fiber, or wireless RF spectrum (Wi-Fi, 5G).',
              'Raw physical symbols (volts, photons, electromagnetic carrier waves).',
            ],
            [
              'Switch',
              'Connects multiple hosts within the same local network (LAN), learning which MAC address lives on which port so frames go only to the intended recipient port.',
              'Layer 2 frame headers (destination and source MAC addresses, VLAN tags).',
            ],
            [
              'Router (Gateway)',
              'Connects distinct IP networks together, choosing the best next-hop path across local and wide-area links and isolating local broadcast traffic.',
              'Layer 3 packet headers (destination IP address via longest-prefix match, TTL).',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Virtualized cloud networks (AWS VPC, Azure Virtual Network) do not eliminate NICs, switches, or routers — they implement them in hypervisor software and SmartNIC silicon (such as AWS Nitro). An AWS Elastic Network Interface (ENI) is a virtual NIC with its own MAC and private IP addresses, attached to a software-defined switch and subnet router.',
        },
      ],
    },
    {
      heading: 'Packet Switching: How Shared Links Carry Millions of Concurrent Flows',
      blocks: [
        {
          type: 'paragraph',
          text: 'Early telephone networks used circuit switching: placing a call physically reserved dedicated bandwidth end-to-end across intermediate switches for the duration of the call. Circuit switching guarantees predictable delay, but it is catastrophic for bursty computer traffic. When a web browser finishes downloading a page and the user reads for forty seconds, a dedicated circuit sits 100% idle while denying that capacity to every other user.',
        },
        {
          type: 'paragraph',
          text: 'Computer networks solve this with packet switching and statistical multiplexing. Instead of reserving a continuous pipe, the sending host slices a large message (such as a 4 MB image or a JSON API response) into discrete, bounded chunks called packets — typically capped at a 1,500-byte Maximum Transmission Unit (MTU) on standard Ethernet. Every packet carries its own control header (source IP, destination IP, protocol, sequence metadata) alongside its slice of payload.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'Store-and-forward transmission: Each switch or router receives an entire frame/packet into high-speed memory buffers, verifies frame integrity (FCS/CRC), looks up the outgoing interface, and serializes the packet onto the next link.',
            'Statistical multiplexing: Packets from hundreds of unrelated applications interleave dynamically on the same fiber trunk on a demand basis, maximizing link utilization.',
            'Queueing and congestion behavior: When instantaneous arrival rates exceed an outgoing link capacity (a microburst), packets wait in a finite output queue. If the queue fills completely, the router drops excess packets — relying on endpoint protocols like TCP or QUIC to detect loss, retransmit missing segments, and pace their sending rate.',
            'Independent per-packet forwarding: Because each packet carries full destination addressing, routers can steer subsequent packets around a failed fiber trunk mid-connection without tearing down the logical session.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Developer Perspective: When write() or send() returns success in your application code, it does NOT mean the remote server received your message. It means your OS kernel copied those bytes into the local socket send buffer. Between that buffer and the remote process lie NIC queues, switches, router buffers that can tail-drop packets, and physical cables that can sever — which is why production code requires explicit timeouts, idempotency keys, and application-level acknowledgments.',
        },
      ],
    },
    {
      heading: 'End-to-End Walkthrough: What Happens When Two Computers Communicate',
      blocks: [
        {
          type: 'paragraph',
          text: 'Trace what physically happens when a client workstation (`192.168.10.25/24`) sends an HTTPS API request to a backend server (`10.40.2.80/24`) in a remote datacenter (step through the interactive diagram below to inspect each hop):',
        },
        {
          type: 'code',
          language: 'text',
          code: '[App Process]   write("POST /v1/orders ...") -> OS Socket Buffer\n[OS Kernel]     Segment into <= 1460 B chunks -> add TCP + IPv4 headers (192.168.10.25 -> 10.40.2.80)\n[Route Check]   10.40.2.80 not in local 192.168.10.0/24 -> next hop is Default Gateway 192.168.10.1\n[Client NIC]    Wrap packet in Ethernet frame (Dst MAC = Router A) -> serialize bits onto Cat6 cable\n[Access Switch] Inspect Dst MAC -> forward out port 24 to Router A (IP header untouched)\n[Router A]      Strip L2 frame, verify IP header, decrement TTL, match route -> wrap in new L2 header for WAN\n[Transit Core]  Hop-by-hop router lookups across fiber links toward 10.40.2.0/24\n[Server NIC/OS] Verify CRC, strip headers, reassemble ordered TCP stream -> wake API server process',
          caption: 'End-to-end division of labor: IP addresses stay end-to-end (barring NAT), while link-layer frame headers are replaced at every router hop.',
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'DevOps Engineer Perspective: When debugging "the network is down," separate local Layer 2 reachability from Layer 3 routing immediately. If a host cannot reach a neighbor IP in its own subnet, check NIC link state, VLAN tags, and local switch ports. If local neighbors work but remote subnets fail, check the host default gateway route, router interfaces, and intermediate firewall policies.',
        },
      ],
    },
    {
      heading: 'Common Misconceptions and Real-World Failure Modes',
      blocks: [
        {
          type: 'list',
          items: [
            'Misconception — "Switches and routers are interchangeable port splitters": A switch connects devices inside ONE IP subnet using MAC addresses and floods unknown/broadcast frames across that subnet. A router sits BETWEEN IP subnets, terminates broadcast domains, decrements packet Time-To-Live (TTL) to prevent infinite loops, and routes across wide-area topologies.',
            'Misconception — "Bytes travel as one continuous stream from app to app": Even when TCP exposes a clean byte-stream abstraction to code, the underlying network only carries discrete packets that may queue, fragment/drop if larger than link MTU, or arrive out of order.',
            'Failure mode — MTU black holes: If a host sends a 1,500-byte packet marked Do-Not-Fragment (DF) into a VPN or overlay tunnel whose encapsulation reduces usable payload MTU to 1,400 bytes, and an overzealous firewall blocks ICMP "Fragmentation Needed" control messages, small pings succeed while large TLS handshakes or API payloads silently hang.',
            'Failure mode — NIC ring-buffer and router microburst drops: Average 5-minute interface utilization charts can show a calm 15% load while sub-second 10 Gbps bursts overflow a 4 MB switch buffer, causing intermittent tail-latency spikes.',
          ],
        },
      ],
    },
  ],
  visualization: endToEndPacketScene,
  knowledgeCheck: [
    {
      id: 'net-kc-network-foundations-and-models-1',
      type: 'single-choice',
      prompt:
        'A workstation at 192.168.10.25/24 sends an HTTPS request to a server at 10.40.2.80/24 across three intermediate routers. Assuming no NAT is in the path, what changes at each router hop and what stays constant?',
      difficulty: 'beginner',
      learningObjective:
        'Trace the end-to-end journey of bytes from an application socket write across local switching and inter-network routing to a remote server',
      options: [
        {
          id: 'a',
          label:
            'Layer 2 MAC addresses are rewritten and IP TTL decrements at every router hop, while source and destination IP addresses remain unchanged.',
          correct: true,
          explanation:
            'Correct. Link-layer (MAC) addressing only has local-link significance between adjacent interfaces, whereas the IP header carries end-to-end source and destination identity (192.168.10.25 and 10.40.2.80), with TTL decremented at each router to guard against routing loops.',
        },
        {
          id: 'b',
          label:
            'Each router replaces the destination IP address with the next router’s interface IP while keeping the original client and server MAC addresses end-to-end.',
          correct: false,
          explanation:
            'This reverses Layer 2 and Layer 3 roles. If routers overwrote the destination IP with the next router IP, the final destination identity (10.40.2.80) would be lost at the very first hop.',
        },
        {
          id: 'c',
          label:
            'Access switches rewrite the destination IP address for local delivery, whereas routers forward frames purely by MAC address without modifying headers.',
          correct: false,
          explanation:
            'Standard Layer 2 switches forward frames based on destination MAC addresses without modifying IP headers; routers perform Layer 3 IP forwarding and rewrite Layer 2 headers for the egress link.',
        },
        {
          id: 'd',
          label:
            'Routers reserve a dedicated physical fiber circuit between 192.168.10.25 and 10.40.2.80 before payload bits depart, keeping headers fixed end-to-end.',
          correct: false,
          explanation:
            'IP networks use packet switching, not circuit switching; packets are forwarded hop-by-hop over statistically shared links without pre-reserving physical circuits.',
        },
      ],
    },
    {
      id: 'net-kc-network-foundations-and-models-2',
      type: 'multi-select',
      prompt:
        'Which two statements accurately explain why packet switching replaced circuit switching as the foundation of computer networking?',
      difficulty: 'intermediate',
      learningObjective:
        'Explain why modern computer networks use statistical packet switching rather than dedicated circuit switching',
      options: [
        {
          id: 'a',
          label:
            'Statistical multiplexing lets bursty traffic from many hosts share physical links dynamically instead of holding idle reserved circuits.',
          correct: true,
          explanation:
            'Correct. Most application traffic is bursty; sharing links dynamically per packet achieves vastly higher aggregate link utilization than dedicated circuits without leaving capacity idle between bursts.',
        },
        {
          id: 'b',
          label:
            'Self-contained packet headers let transit routers steer subsequent packets around a failed link mid-session without tearing down the connection.',
          correct: true,
          explanation:
            'Correct. Hop-by-hop routing tables allow transit routers to converge onto surviving paths when an intermediate trunk fails, without requiring new physical wiring.',
        },
        {
          id: 'c',
          label:
            'Routers pre-allocate dedicated bandwidth slots per TCP socket at setup, guaranteeing zero queuing delay and zero packet drops under load.',
          correct: false,
          explanation:
            'The trade-off of statistical multiplexing is contention: packet switching does not reserve per-flow bandwidth, so simultaneous bursts can fill router queues, introducing variable queuing delay and potential tail-drop packet loss.',
        },
        {
          id: 'd',
          label:
            'Every transit router buffers and reassembles an entire multi-megabyte application message before forwarding the complete stream to the next hop.',
          correct: false,
          explanation:
            'Packet switching breaks messages into bounded packets (typically up to a 1,500-byte MTU) and forwards each packet independently rather than buffering whole multi-megabyte files at every intermediate router.',
        },
      ],
    },
    {
      id: 'net-kc-network-foundations-and-models-3',
      type: 'scenario',
      prompt:
        'A backend service logs "Order confirmation written to socket (2,048 bytes)" right before a transit router along the WAN path suffers a severe microburst and drops two packets. What actually happened to the message?',
      difficulty: 'intermediate',
      learningObjective:
        'Identify the distinct engineering responsibilities of hosts, NICs, physical links, switches, and routers',
      options: [
        {
          id: 'a',
          label:
            'The write succeeded locally into the OS kernel send buffer, leaving transport protocols like TCP to detect and retransmit the dropped segments.',
          correct: true,
          explanation:
            'Correct. A local socket write returns once the host OS kernel buffers the data; packet loss further down the WAN happens asynchronously and requires transport retransmission (and application-level timeouts if the path stays broken).',
        },
        {
          id: 'b',
          label:
            'The write() system call blocked until the remote kernel acknowledged receipt of all 2,048 bytes into the destination server’s application socket.',
          correct: false,
          explanation:
            'Standard socket writes return as soon as bytes fit into the local kernel send buffer — long before packets finish traversing switches and routers.',
        },
        {
          id: 'c',
          label:
            'The local Layer 2 access switch detects the downstream WAN drop and replays the missing 2,048-byte Ethernet frames from its hardware buffer.',
          correct: false,
          explanation:
            'Layer 2 switches forward individual frames in microseconds and immediately free buffer memory; end-to-end reliability and retransmission live in host transport/application layers, not access switches.',
        },
      ],
    },
  ],
};

const scalesAndModelsLesson: LessonBody = {
  learningObjectives: [
    'Contrast client-server and peer-to-peer (P2P) communication architectures across connection initiation, scaling, trust, and NAT traversal',
    'Distinguish Local Area Networks (LANs), Wide Area Networks (WANs), and the global Internet as an interconnected federation of Autonomous Systems (ASes)',
    'Explain why a home consumer "router" combines five distinct networking devices into one chassis whereas enterprise networks disaggregate them for scale and fault isolation',
  ],
  analogy:
    'A LAN is the hallway wiring inside one office building you own and maintain. A WAN is the leased highway corridor connecting your New York and Tokyo buildings. The Internet is the entire global transportation federation — thousands of independent regional rail, port, and highway authorities (Autonomous Systems) honoring shared addressing and customs treaties at border exchanges (IXPs) with no single world mayor.',
  sections: [
    {
      heading: 'Client-Server vs. Peer-to-Peer (P2P) Communication Models',
      blocks: [
        {
          type: 'paragraph',
          text: 'Once packets can move between any two IP endpoints, software architects must decide how participating processes coordinate roles. Nearly all distributed systems fall into one of two communication models — or a deliberate hybrid of both:',
        },
        {
          type: 'comparisonTable',
          headers: ['Dimension', 'Client-Server Architecture', 'Peer-to-Peer (P2P) Architecture'],
          rows: [
            [
              'Role symmetry',
              'Asymmetric: servers listen passively on stable, well-known IPs/ports (e.g., TCP 443); clients initiate requests from ephemeral ports.',
              'Symmetric: every participating node acts as both client (requesting chunks/state) and server (serving data to other peers).',
            ],
            [
              'Scaling dynamic',
              'Every additional client consumes server bandwidth and CPU; scaling requires load balancers, Horizontal Pod Autoscalers, and CDNs.',
              'Self-scaling capacity: every joining peer brings its own upload link and storage, increasing aggregate swarm bandwidth as demand spikes.',
            ],
            [
              'Security & source of truth',
              'Centralized authentication, authorization, TLS termination, and ACID state validation.',
              'Decentralized trust requires cryptographic content hashes (e.g., SHA-256 chunk verification), gossip consensus, and Sybil/poisoning defenses.',
            ],
            [
              'Firewall & NAT behavior',
              'Works seamlessly from behind home/corporate NAT because clients initiate outbound connections to public server IPs.',
              'Challenging when both peers sit behind stateful NATs/firewalls; requires signaling servers, STUN hole-punching, or TURN relays.',
            ],
            [
              'Production examples',
              'HTTPS web/REST/gRPC APIs, PostgreSQL, DNS queries, S3 object storage.',
              'BitTorrent distribution, WebRTC voice/video media paths, HashiCorp Serf/Consul cluster gossip, IPFS/blockchain nodes.',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Even "pure" P2P applications like WebRTC video calls rely on a client-server control plane first. Two browsers behind home NATs exchange session metadata through a central HTTPS/WebSocket signaling server and query a STUN server to discover their public IP:port mappings before establishing a direct low-latency UDP P2P media stream (falling back to a TURN relay server when strict corporate firewalls block UDP hole-punching).',
        },
      ],
    },
    {
      heading: 'LAN, WAN, and the Internet: Scope, Ownership, and Autonomous Systems',
      blocks: [
        {
          type: 'paragraph',
          text: 'Engineers classify networks as LAN, WAN, or Internet not merely by kilometer radius, but by administrative ownership, link economics, and failure physics:',
        },
        {
          type: 'list',
          items: [
            'Local Area Network (LAN): A privately owned network confined to a single home, office floor, campus building, or datacenter hall. Because the operator owns the physical conduits, LAN links offer abundant low-cost bandwidth (1 Gbps to 400 Gbps Ethernet, Wi-Fi 6/7) and sub-millisecond round-trip latency (< 0.5 ms).',
            'Wide Area Network (WAN): A network connecting geographically separated LANs across cities, countries, or cloud regions (for example, linking retail branch LANs to a corporate HQ and an AWS VPC). Organizations rarely dig cross-country trenches themselves; WANs ride over telecom carrier circuits, leased wavelength fiber, MPLS, or encrypted IPsec/SD-WAN overlays, where recurring cost scales per Mbps and speed-of-light latency (roughly 5 ms per 1,000 km one-way in fiber) cannot be engineered away.',
            'The Internet ("a network of networks"): Not a single cloud or centrally managed mesh, but a global federation of more than 75,000 independently operated networks called Autonomous Systems (ASes) — residential ISPs, Tier-1 Submarine Fiber Backbones, cloud hyperscalers, CDNs, and universities. Each AS holds a globally unique ASN (Autonomous System Number) and exchanges reachability routes with neighboring ASes at physical Internet Exchange Points (IXPs) using the Border Gateway Protocol (BGP).',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer Perspective: Traffic between two cloud regions (or from user to cloud) only stays off the public Internet if it traverses the provider’s private global WAN backbone (such as AWS Cloud WAN / Inter-Region VPC Peering or Azure Global VNet Peering). Plain public IP endpoints cross multiple third-party ISP Autonomous Systems whose peering congestion or BGP route leaks are outside your cloud SLA.',
        },
      ],
    },
    {
      heading: 'Home Networks vs. Enterprise Networks: Why One Box Becomes Five Tiers',
      blocks: [
        {
          type: 'paragraph',
          text: 'Many engineers build faulty mental models of networking because consumer hardware calls a single plastic box on a bookshelf a "Wi-Fi router." In reality, a home gateway consolidates five distinct networking functions onto one system-on-chip:',
        },
        {
          type: 'comparisonTable',
          headers: ['Logical Function', 'Inside a Home Network', 'Inside an Enterprise / Datacenter Network'],
          rows: [
            [
              'WAN Termination / Modem',
              'Built-in DOCSIS cable modem or fiber ONT port terminating a single residential ISP drop.',
              'Dedicated dual edge routers terminating geographically diverse fiber circuits from two independent ISPs.',
            ],
            [
              'Layer 3 IP Routing',
              'Routes between one flat `/24` LAN (`192.168.1.0/24`) and one upstream ISP default gateway.',
              'Redundant core/distribution Layer 3 switches routing across dozens of segmented VLANs (prod, corp, guest, IoT, management) using OSPF or BGP.',
            ],
            [
              'NAT & Stateful Firewall',
              'Shares a single residential public IPv4 via Port Address Translation (PAT) and blocks unsolicited inbound packets.',
              'Dedicated high-throughput firewall clusters enforcing granular zone-to-zone policies, IDS/IPS inspection, and dedicated NAT pools.',
            ],
            [
              'Layer 2 Ethernet Switching',
              '4-port integrated switch ASIC on the back panel.',
              'Stackable 48-port PoE+ access switches in wiring closets or Top-of-Rack datacenter switches with dual uplinks.',
            ],
            [
              'Wireless Access (Wi-Fi) & Services',
              '2–6 internal antennas plus embedded DHCP/DNS forwarder.',
              'Dozens or hundreds of ceiling-mounted thin Access Points managed by a central controller, backed by redundant DHCP, DNS, and 802.1X RADIUS servers.',
            ],
          ],
        },
        {
          type: 'paragraph',
          text: 'Consolidating five roles into a $90 appliance is ideal for ten household devices, but in an enterprise or production datacenter it would create an unacceptable blast radius: a firmware reboot or power-brick failure would simultaneously sever local wired switching, Wi-Fi, internal routing, DHCP, and internet egress, while a single flat `/24` subnet would allow a compromised smart printer to scan production database servers directly.',
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'DevOps Engineer Perspective: Understanding the 5-in-1 home box explains classic remote-work and homelab bugs immediately — such as "Double NAT" when someone plugs a mesh Wi-Fi router (running its own NAT + DHCP) behind an ISP gateway (also running NAT + DHCP), breaking inbound VPNs, P2P gaming/WebRTC hole-punching, and local mDNS service discovery between the two private subnets.',
        },
      ],
    },
    {
      heading: 'Common Misconceptions and Failure Modes',
      blocks: [
        {
          type: 'list',
          items: [
            'Misconception — "Wi-Fi IS the Internet": Wi-Fi (IEEE 802.11) is strictly a wireless Layer 1/Layer 2 local access link replacing an Ethernet cable between your device and an Access Point. You can have five bars of blazing-fast Wi-Fi LAN connectivity while the upstream WAN fiber to your ISP is completely severed.',
            'Misconception — "Wireless satellites carry most international Internet traffic": Over 99% of intercontinental Internet data traverses hair-thin undersea fiber-optic cables laid on the ocean floor because optical fiber offers orders-of-magnitude higher bandwidth and far lower latency than geostationary satellites.',
            'Failure mode — BGP route leaks and IXP congestion: Because the Internet relies on trust and policy filters between Autonomous Systems, a misconfigured ISP advertising routes it shouldn’t carry can briefly detour continental traffic through under-provisioned links, spiking latency and packet loss between healthy endpoints.',
          ],
        },
      ],
    },
  ],
  visualization: networkScalesAndModelsScene,
  knowledgeCheck: [
    {
      id: 'net-kc-network-foundations-and-models-4',
      type: 'scenario',
      prompt:
        'A laptop in an office shows "Connected to Corp-WiFi (Signal: Excellent)" and can print to a local network printer at 10.10.4.50, yet every request to external HTTPS APIs and 8.8.8.8 times out. Which layer of the network architecture has failed?',
      difficulty: 'beginner',
      learningObjective:
        'Distinguish Local Area Networks (LANs), Wide Area Networks (WANs), and the global Internet as an interconnected federation of Autonomous Systems (ASes)',
      options: [
        {
          id: 'a',
          label:
            'The Wi-Fi Access Point radio or local office switch has failed, blocking frames from reaching IP destinations.',
          correct: false,
          explanation:
            'If the Wi-Fi radio or local switch had failed, Layer 2 frames could not reach the local printer at 10.10.4.50 either.',
        },
        {
          id: 'b',
          label:
            'Inter-network routing or policy at or beyond the default gateway, perimeter firewall, or ISP WAN uplink.',
          correct: true,
          explanation:
            'Correct. Successful communication with 10.10.4.50 proves the laptop NIC, Wi-Fi Access Point, and local Layer 2 LAN work; the fault isolates to inter-network routing, NAT/firewall policy, or the ISP WAN circuit.',
        },
        {
          id: 'c',
          label:
            'The laptop’s wireless NIC DMA ring buffer is disabled, allowing local printer traffic while dropping external routes.',
          correct: false,
          explanation:
            'A disabled NIC or DMA ring buffer would block all local and remote network communication alike.',
        },
      ],
    },
    {
      id: 'net-kc-network-foundations-and-models-5',
      type: 'single-choice',
      prompt:
        'Why do two peers behind separate home gateways typically fail to establish a direct Peer-to-Peer (P2P) connection without coordination helpers such as STUN or TURN?',
      difficulty: 'intermediate',
      learningObjective:
        'Contrast client-server and peer-to-peer (P2P) communication architectures across connection initiation, scaling, trust, and NAT traversal',
      options: [
        {
          id: 'a',
          label:
            'Residential ISPs block peer-to-peer protocols at their IXP borders, dropping arbitrary UDP and TCP packets unless the port is 80 or 443.',
          correct: false,
          explanation:
            'Residential ISPs carry arbitrary ephemeral ports every day (gaming, VPNs, VoIP, DNS); the barrier is stateful NAT/firewall translation at the customer edge (or CGNAT).',
        },
        {
          id: 'b',
          label:
            'Because residential LANs use private RFC 1918 addresses, home hosts cannot open outbound UDP sockets to external peers without a TURN proxy.',
          correct: false,
          explanation:
            'Home gateways use outbound NAT specifically so RFC 1918 clients can initiate outbound UDP and TCP connections; the failure happens when unsolicited inbound packets arrive without a pre-existing NAT state mapping.',
        },
        {
          id: 'c',
          label:
            'Each home gateway’s stateful NAT and firewall drops unsolicited inbound packets that lack an active outbound mapping or port-forward rule.',
          correct: true,
          explanation:
            'Correct. In client-server traffic, the home client initiates outbound to a public server IP, creating a return NAT state entry. When two NATed peers both lack a public listener mapping, unsolicited inbound packets have no private target mapping and are dropped.',
        },
      ],
    },
    {
      id: 'net-kc-network-foundations-and-models-6',
      type: 'multi-select',
      prompt:
        'Which two engineering goals drive enterprise networks to separate switches, routers, firewalls, and Wi-Fi access points into dedicated tiers instead of deploying a bigger version of a home all-in-one router?',
      difficulty: 'intermediate',
      learningObjective:
        'Explain why a home consumer "router" combines five distinct networking devices into one chassis whereas enterprise networks disaggregate them for scale and fault isolation',
      options: [
        {
          id: 'a',
          label:
            'Fault-domain isolation and redundancy — rebooting a firewall or losing one WAN router does not drop internal switching or Wi-Fi.',
          correct: true,
          explanation:
            'Correct. Disaggregating roles with redundant uplinks prevents a single hardware failure or maintenance reboot from taking down the entire organization.',
        },
        {
          id: 'b',
          label:
            'Port scaling and security zoning — distributed access switches and APs feed isolated VLANs enforced by dedicated perimeter firewalls.',
          correct: true,
          explanation:
            'Correct. Physical port density across floors and strict lateral-movement boundaries between trust zones require distributed access switching and dedicated policy enforcement.',
        },
        {
          id: 'c',
          label:
            'Flattening all corporate floors and datacenter racks into a single Layer 2 broadcast domain so devices reach servers without routers.',
          correct: false,
          explanation:
            'Enterprise networks intentionally segment users, IoT, and servers into separate subnets and VLANs bounded by routers and firewalls to limit broadcast traffic and lateral movement.',
        },
        {
          id: 'd',
          label:
            'Replacing IP routing protocols with switch MAC tables so internal access switches can forward frames directly over ISP WAN circuits.',
          correct: false,
          explanation:
            'MAC addresses are strictly link-local and cannot route across WAN Autonomous Systems; enterprise networks rely on structured IP subnetting and internal routing protocols like OSPF and BGP.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-network-foundations-and-models': foundationsLesson,
    'net-client-server-lan-wan-internet': scalesAndModelsLesson,
  },
  labs: {},
  simulations: {},
};

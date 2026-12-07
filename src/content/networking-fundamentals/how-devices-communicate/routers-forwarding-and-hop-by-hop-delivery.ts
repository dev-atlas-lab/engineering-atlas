import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import {
  arpPacketForwardingSimulation,
  TOPOLOGY_CONSTANTS,
  type ArpPacketForwardingState,
} from './arp-packet-forwarding-simulation';
import { renderArpPacketForwardingState } from './arp-packet-forwarding-view';

const routerLpmTopologyScene: SceneDefinition = {
  id: 'net-router-lpm-and-ttl-scene',
  type: 'topology',
  title: 'Router R1 Longest-Prefix Match (/24 > /16 > /0) and IPv4 TTL Loop Guard',
  description:
    'Router R1 terminates two separate Layer 2 broadcast domains, evaluates three matching prefixes for 10.0.2.50 using Longest-Prefix Match, decrements TTL, and generates ICMP Time Exceeded if TTL hits zero.',
  boundaries: [
    {
      id: 'bcast-subnet-a',
      label: 'Broadcast Domain A · 10.0.1.0/24 (eth0)',
      kind: 'network',
      nodeIds: ['hostA', 'routerR1'],
    },
    {
      id: 'bcast-subnet-b',
      label: 'Broadcast Domain B · 10.0.2.0/24 (eth1)',
      kind: 'network',
      nodeIds: ['serverD'],
    },
  ],
  nodes: [
    {
      id: 'hostA',
      type: 'client',
      label: 'Host A (10.0.1.10/24)',
      position: { x: 40, y: 150 },
      data: {
        DefaultGateway: '10.0.1.1',
        SrcIP: '10.0.1.10',
        DstIP: '10.0.2.50',
      },
      status: 'active',
    },
    {
      id: 'routerR1',
      type: 'gateway',
      label: 'Router R1 (FIB / LPM Engine)',
      position: { x: 280, y: 150 },
      data: {
        eth0: '10.0.1.1/24',
        eth1: '10.0.2.1/24',
        FIB: '10.0.2.0/24 | 10.0.0.0/16 | 0.0.0.0/0',
      },
      status: 'active',
    },
    {
      id: 'serverD',
      type: 'server',
      label: 'Server D (10.0.2.50/24)',
      position: { x: 540, y: 50 },
      data: {
        Prefix: '10.0.2.0/24 (24 bits)',
        RouteType: 'Directly Connected (eth1)',
      },
      status: 'active',
    },
    {
      id: 'campusAgg',
      type: 'network',
      label: 'Campus Core (10.0.0.0/16)',
      position: { x: 540, y: 165 },
      data: {
        Prefix: '10.0.0.0/16 (16 bits)',
        RouteType: 'Static summary via 10.0.99.2 (eth2)',
      },
      status: 'inactive',
    },
    {
      id: 'ispDefault',
      type: 'network',
      label: 'ISP Upstream (0.0.0.0/0)',
      position: { x: 540, y: 280 },
      data: {
        Prefix: '0.0.0.0/0 (0 bits)',
        RouteType: 'Default route via 203.0.113.1 (wan0)',
      },
      status: 'inactive',
    },
  ],
  edges: [
    {
      id: 'ingress-hop1',
      source: 'hostA',
      target: 'routerR1',
      edgeType: 'request',
      label: 'DstIP 10.0.2.50 (TTL=64)',
      flow: 'allow',
    },
    {
      id: 'egress-connected-24',
      source: 'routerR1',
      target: 'serverD',
      edgeType: 'network',
      label: '10.0.2.0/24 (24 matching bits)',
      flow: 'allow',
    },
    {
      id: 'egress-static-16',
      source: 'routerR1',
      target: 'campusAgg',
      edgeType: 'network',
      label: '10.0.0.0/16 (16 matching bits)',
      flow: 'pending',
    },
    {
      id: 'egress-default-0',
      source: 'routerR1',
      target: 'ispDefault',
      edgeType: 'network',
      label: '0.0.0.0/0 (0 matching bits)',
      flow: 'pending',
    },
  ],
  states: [
    {
      id: 'arrival',
      label: '1. Packet Arrives at Router R1',
      description:
        'Host A sends a packet for 10.0.2.50 inside a Subnet A Ethernet frame addressed to R1 eth0. R1 strips the Layer 2 header and inspects dstIP 10.0.2.50.',
      edgeOverrides: {
        'ingress-hop1': { animated: true, flow: 'allow' },
        'egress-connected-24': { flow: 'pending' },
      },
    },
    {
      id: 'candidate-matches',
      label: '2. Three FIB Prefixes Match',
      description:
        '10.0.2.50 matches all three prefixes simultaneously: 0.0.0.0/0 (0 bits), 10.0.0.0/16 (first 16 bits), and 10.0.2.0/24 (first 24 bits).',
      nodeOverrides: {
        campusAgg: { status: 'active' },
        ispDefault: { status: 'active' },
      },
      edgeOverrides: {
        'egress-connected-24': { flow: 'pending', label: 'Candidate: /24 match' },
        'egress-static-16': { flow: 'pending', label: 'Candidate: /16 match' },
        'egress-default-0': { flow: 'pending', label: 'Candidate: /0 match' },
      },
    },
    {
      id: 'lpm-winner',
      label: '3. Longest-Prefix Match Selects /24',
      description:
        'Longest-Prefix Match always picks the most specific prefix (24 bits > 16 bits > 0 bits). R1 decrements TTL (64 → 63) and forwards out eth1 to Server D.',
      nodeOverrides: {
        serverD: { status: 'active', data: { Delivered: 'TTL=63, new L2 frame' } },
        campusAgg: { status: 'inactive' },
        ispDefault: { status: 'inactive' },
      },
      edgeOverrides: {
        'egress-connected-24': { animated: true, flow: 'allow', label: 'Winner: /24 (TTL=63)' },
        'egress-static-16': { flow: 'blocked', label: 'Shorter /16 skipped' },
        'egress-default-0': { flow: 'blocked', label: 'Fallback /0 skipped' },
      },
    },
    {
      id: 'ttl-expired-guard',
      label: '4. Loop Protection When Ingress TTL = 1',
      description:
        'If a packet arrives with TTL = 1, R1 decrements TTL to 0, drops the packet before egress, and sends ICMP Time Exceeded (Type 11, Code 0) back to Host A.',
      nodeOverrides: {
        routerR1: { status: 'error', data: { Action: 'Drop on TTL=0, send ICMP 11/0' } },
        serverD: { status: 'inactive' },
      },
      edgeOverrides: {
        'ingress-hop1': { flow: 'deny', label: 'ICMP Time Exceeded → 10.0.1.10' },
        'egress-connected-24': { flow: 'blocked', label: 'Dropped: TTL reached 0' },
        'egress-static-16': { flow: 'blocked' },
        'egress-default-0': { flow: 'blocked' },
      },
    },
  ],
};

const crossSubnetHopSequenceScene: SceneDefinition = {
  id: 'net-cross-subnet-hop-by-hop-sequence',
  type: 'sequence',
  title: 'Cross-Subnet Hop-by-Hop Delivery: L2 MAC Rewriting vs. End-to-End IP Invariance',
  description:
    'Six-step sequence showing how Host A, Switch SW1, Router R1, and Switch SW2 deliver an IPv4 packet from 10.0.1.10 to 10.0.2.50 by rewriting Ethernet MAC addresses per router hop while keeping IP addresses intact.',
  nodes: [
    {
      id: 'hostA',
      type: 'client',
      label: 'Host A (10.0.1.10)',
      position: { x: 40, y: 120 },
      data: { MAC: 'AA:AA:AA:00:00:0A', Subnet: '10.0.1.0/24' },
      status: 'active',
    },
    {
      id: 'sw1',
      type: 'network',
      label: 'Switch SW1 (L2)',
      position: { x: 180, y: 120 },
      data: { Role: 'VLAN 10 MAC table', MutatesHeaders: false },
      status: 'active',
    },
    {
      id: 'routerR1',
      type: 'gateway',
      label: 'Router R1 (L3)',
      position: { x: 330, y: 120 },
      data: { eth0: '00:11:22:AA:AA:01', eth1: '00:11:22:BB:BB:02' },
      status: 'active',
    },
    {
      id: 'sw2',
      type: 'network',
      label: 'Switch SW2 (L2)',
      position: { x: 480, y: 120 },
      data: { Role: 'VLAN 20 MAC table', MutatesHeaders: false },
      status: 'active',
    },
    {
      id: 'serverD',
      type: 'server',
      label: 'Server D (10.0.2.50)',
      position: { x: 630, y: 120 },
      data: { MAC: 'DD:DD:DD:00:00:50', Subnet: '10.0.2.0/24' },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'seq-arp-gw',
      source: 'hostA',
      target: 'routerR1',
      edgeType: 'request',
      label: '1. ARP for Gateway 10.0.1.1 → 00:11..01',
      flow: 'allow',
    },
    {
      id: 'seq-hop1-tx',
      source: 'hostA',
      target: 'sw1',
      edgeType: 'data',
      label: '2. Hop 1: AA..0A → 00:11..01 | IP 10.0.1.10 → 10.0.2.50',
      flow: 'allow',
    },
    {
      id: 'seq-hop1-sw',
      source: 'sw1',
      target: 'routerR1',
      edgeType: 'data',
      label: '3. SW1 L2 Forward (MACs & TTL=64 unchanged)',
      flow: 'allow',
    },
    {
      id: 'seq-arp-srv',
      source: 'routerR1',
      target: 'serverD',
      edgeType: 'request',
      label: '4. Subnet B ARP: 10.0.2.50 → DD..50',
      flow: 'allow',
    },
    {
      id: 'seq-hop2-tx',
      source: 'routerR1',
      target: 'sw2',
      edgeType: 'data',
      label: '5. Hop 2 New L2: 00:11..02 → DD..50 | TTL=63',
      flow: 'allow',
    },
    {
      id: 'seq-hop2-deliver',
      source: 'sw2',
      target: 'serverD',
      edgeType: 'response',
      label: '6. SW2 Forward → Server D (srcIP 10.0.1.10 intact)',
      flow: 'allow',
    },
  ],
  states: [
    {
      id: 'seq-0-init',
      label: 'Initial: Subnet Mask Check',
      description:
        'Host A compares 10.0.1.10/24 against 10.0.2.50/24: off-subnet! Host A keeps dstIP = 10.0.2.50 and selects nextHop = 10.0.1.1 (Default Gateway).',
    },
    {
      id: 'seq-1-arp-gw',
      label: 'Step 1: ARP for Default Gateway',
      description:
        'Host A broadcasts an ARP Request for its local gateway 10.0.1.1 (never for remote 10.0.2.50). Router R1 eth0 replies with MAC 00:11:22:AA:AA:01.',
    },
    {
      id: 'seq-2-hop1-tx',
      label: 'Step 2: Hop 1 Frame Encapsulation',
      description:
        'Host A wraps the packet (srcIP 10.0.1.10, dstIP 10.0.2.50, TTL=64) inside a Subnet A frame (srcMAC AA..0A, dstMAC 00:11:22:AA:AA:01).',
    },
    {
      id: 'seq-3-hop1-sw',
      label: 'Step 3: Switch SW1 Transparent Forwarding',
      description:
        'SW1 looks up dstMAC 00:11:22:AA:AA:01 in its CAM table and forwards out Gi0/4 without touching srcMAC, dstMAC, IPs, or TTL.',
    },
    {
      id: 'seq-4-arp-srv',
      label: 'Step 4: Router Strips L2, Runs LPM & Egress ARP',
      description:
        'R1 strips the Subnet A Ethernet header, matches 10.0.2.0/24 out eth1, decrements TTL to 63, and resolves Server D MAC DD:DD:DD:00:00:50 via ARP on Subnet B.',
    },
    {
      id: 'seq-5-hop2-tx',
      label: 'Step 5: Brand-New Subnet B Ethernet Header',
      description:
        'R1 writes a fresh Ethernet II header (srcMAC 00:11:22:BB:BB:02, dstMAC DD:DD:DD:00:00:50) + new CRC-32 FCS while preserving srcIP 10.0.1.10 and dstIP 10.0.2.50.',
    },
    {
      id: 'seq-6-deliver',
      label: 'Step 6: Final Delivery at Server D',
      description:
        'SW2 switches the frame to Server D. Server D strips the Subnet B frame and hands the intact IPv4 packet (10.0.1.10 → 10.0.2.50, TTL=63) up its stack.',
    },
  ],
};

const routersLpmAndTtlLesson: LessonBody = {
  learningObjectives: [
    'Explain why Layer 2 switched domains cannot scale globally and how Layer 3 routers isolate broadcast domains while interconnecting IP networks',
    'Classify routing table sources — directly connected, static, dynamic (OSPF/BGP), and default (0.0.0.0/0, ::/0) — and distinguish the control-plane RIB from the data-plane FIB',
    'Apply Longest-Prefix Match (LPM) to determine which route wins when multiple CIDR prefixes match a destination IP address',
    'Trace how IPv4 TTL and IPv6 Hop Limit stop infinite routing loops via ICMP Time Exceeded, and explain how traceroute exploits this mechanism',
  ],
  analogy:
    'Think of Layer 2 switches as hallway intercoms inside one office building (everyone hears an all-hands announcement, and rooms are addressed by burned-in badge serial numbers), whereas Layer 3 routers are international postal sorting hubs that read hierarchical ZIP/postal prefixes so Berlin never hears a loudspeaker page from Tokyo.',
  visualization: routerLpmTopologyScene,
  sections: [
    {
      heading: 'Why Layer 2 Alone Cannot Scale — Routers as Broadcast Boundaries',
      blocks: [
        {
          type: 'paragraph',
          text: 'Ethernet switches excel inside a local area network (LAN), but two fundamental properties prevent flat Layer 2 networks from scaling across thousands of hosts or wide-area links. First, switches flood every broadcast frame (`FF:FF:FF:FF:FF:FF`, such as IPv4 ARP) and every unknown-unicast frame out all ports in the VLAN; across millions of machines, continuous background broadcasts would consume 100% of link capacity and CPU interrupts. Second, MAC addresses are flat, hardware-assigned identifiers (`OUI + serial`): because MAC prefixes reflect manufacturer identity rather than network location, no switch could summarize millions of global endpoints into a compact forwarding table.',
        },
        {
          type: 'paragraph',
          text: 'A **Layer 3 router** solves both scaling limits simultaneously. Every physical or VLAN sub-interface on a router terminates a separate Layer 2 **broadcast domain**: Layer 2 broadcasts never cross a router unless explicitly relayed (such as a DHCP relay agent converting a broadcast into a routed unicast). Instead of flat hardware addresses, routers forward packets using hierarchical **IP prefixes** (CIDR blocks like `10.0.2.0/24` or `2001:db8:10::/48`), allowing an entire datacenter or ISP region of thousands of hosts to be represented by a single routing table entry.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: In AWS VPCs and Azure Virtual Networks, you do not plug cables into physical routers, yet every subnet still has an implicit cloud router (such as `.1` in AWS or `.1` in Azure) backed by a subnet Route Table. Security invariants and routing rules between public, private, and transit-gateway subnets obey the exact same prefix-matching rules as hardware routers.',
        },
      ],
    },
    {
      heading: 'Inside the Routing Table: RIB vs. FIB and Route Origins',
      blocks: [
        {
          type: 'paragraph',
          text: 'Production routers separate route learning from per-packet forwarding. In the **control plane**, routing daemons maintain the **Routing Information Base (RIB)** — collecting candidate routes from interface configuration, static operator entries, and dynamic protocols like OSPF or BGP. Once the best path for each prefix is chosen, the kernel or ASIC programs a streamlined lookup structure (such as a compressed radix/Patricia trie or TCAM table) in the **data plane** called the **Forwarding Information Base (FIB)** so packets can be forwarded at tens of millions of packets per second.',
        },
        {
          type: 'comparisonTable',
          headers: ['Route Origin', 'How It Enters the Table', 'Typical Next-Hop', 'Primary Engineering Use Case'],
          rows: [
            [
              'Directly Connected (C / proto kernel)',
              'Automatically installed when an interface has an IP/mask and Layer 1/2 link is UP',
              'Directly on-link (ARP/NDP resolves destination host MAC directly)',
              'Delivering packets to final hosts attached to the router’s own LAN interfaces',
            ],
            [
              'Static Route (S)',
              'Manually configured by an operator or cloud IaC (`ip route add 10.20.0.0/16 via 10.0.1.254`)',
              'Explicit next-hop router IP or point-to-point tunnel interface',
              'Stub networks, VPN tunnels, VPC peering/Transit Gateway attachments with predictable topology',
            ],
            [
              'Dynamic Route (OSPF, IS-IS, BGP)',
              'Learned automatically from neighboring routers exchanging link-state or path-vector updates',
              'Neighboring router IP advertising the lowest-cost or policy-preferred path',
              'Multi-path datacenters (Leaf-Spine BGP/ECMP), enterprise WANs, and the global Internet',
            ],
            [
              'Default Route (`0.0.0.0/0` or `::/0`)',
              'Static or dynamically advertised "Gateway of Last Resort" with prefix length `/0`',
              'Upstream edge router, NAT gateway, or ISP peering interface',
              'Catch-all fallback for Internet traffic without storing ~1,000,000 global BGP prefixes on every host',
            ],
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Inspecting a Linux router forwarding table with ip route',
          code: `$ ip route show
default via 203.0.113.1 dev wan0 proto static metric 100
10.0.0.0/16 via 10.0.99.2 dev eth2 proto ospf metric 20
10.0.1.0/24 dev eth0 proto kernel scope link src 10.0.1.1
10.0.2.0/24 dev eth1 proto kernel scope link src 10.0.2.1`,
        },
      ],
    },
    {
      heading: 'Longest-Prefix Match (LPM): Specificity Always Wins First',
      blocks: [
        {
          type: 'paragraph',
          text: 'When a packet arrives destined for `10.0.2.50`, multiple entries in the routing table above match its binary bits simultaneously: `0.0.0.0/0` requires zero leading bits to match (so it matches every IPv4 address), `10.0.0.0/16` matches the first 16 bits (`10.0`), and `10.0.2.0/24` matches the first 24 bits (`10.0.2`). Every IP stack — Linux kernels, Windows hosts, Cisco/Arista ASICs, and cloud virtual routers — resolves this overlap using one universal deterministic rule: **Longest-Prefix Match (LPM)**.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Filter matching prefixes:** Discard any route whose network bits do not equal `(dstIP & mask)`. For `10.0.2.50`, `10.0.1.0/24` fails at the third octet (`1 ≠ 2`), leaving `/0`, `/16`, and `/24` as candidates.',
            '**Select maximum prefix length (`/N`):** Among all matching routes, choose the one with the largest prefix length (`/24` > `/16` > `/0`). Hence `10.0.2.0/24 dev eth1` wins unconditionally.',
            '**Administrative Distance & Metric break ties ONLY for identical prefix lengths:** A common operational mistake is thinking OSPF (AD 110) beats a static route (AD 1) or vice versa across *different* masks. Administrative Distance and path cost are consulted in the control plane **only** when two sources advertise the **exact same prefix** (for example, both OSPF and BGP advertising `10.0.2.0/24`). In the data plane, a `/25` route learned via BGP will always beat a `/24` static route!',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: Accidentally advertising or injecting a more specific `/25` or `/32` route (known on the Internet as a BGP sub-prefix hijack, or in Kubernetes/VPN overlays as route shadowing) silently overrides broader `/16` or `/24` routes even if the broader route has a lower metric. Always run `ip route get <target-ip>` on Linux to ask the kernel FIB which exact route wins.',
        },
      ],
    },
    {
      heading: 'IPv4 TTL, IPv6 Hop Limit, and How Traceroute Works',
      blocks: [
        {
          type: 'paragraph',
          text: 'Because routers make independent hop-by-hop decisions, transient topology changes or misconfigured static routes (Router A pointing `10.9.0.0/16` to Router B while Router B points `0.0.0.0/0` back to Router A) can create a **routing loop**. Unlike Layer 2 Ethernet frames — which lack any hop counter and circulate at line rate forever if a loop forms — Layer 3 IP headers carry a built-in safety fuse: the 8-bit **Time To Live (TTL)** field in IPv4 (renamed **Hop Limit** in IPv6 to reflect reality: it counts router hops, not wall-clock seconds).',
        },
        {
          type: 'list',
          items: [
            '**Decrement on every L3 forwarding hop:** Sending OS kernels initialize TTL (commonly `64` on Linux/macOS and `128` on Windows). Every router that forwards the packet to another interface decrements TTL by `1` (and recomputes the IPv4 header checksum; IPv6 eliminated the L3 header checksum so routers do not recompute one). Layer 2 switches never touch TTL.',
            '**Drop at zero + ICMP Time Exceeded:** If a packet arrives at a router with `TTL = 1` and is not addressed to one of the router’s own local IPs, decrementing produces `TTL = 0`. The router **must discard** the packet and send an **ICMP Time Exceeded (Type 11, Code 0)** (or ICMPv6 Type 3, Code 0) message back to `srcIP` using its own ingress IP as the ICMP source.',
            '**How `traceroute` / `mtr` map unknown networks:** `traceroute` intentionally transmits probe packets with `TTL = 1`, then `TTL = 2`, `TTL = 3`, and so on. Hop 1 decrements `1 → 0` and replies with ICMP Time Exceeded, revealing Hop 1’s IP address and RTT; Hop 2 expires the `TTL = 2` probe, revealing Hop 2’s IP, continuing until the probe reaches the final destination.',
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Developer Perspective: When `traceroute` prints `* * *` on Hop 4 yet Hops 5–9 respond cleanly with low latency, there is NO packet loss on your application path! Core routers frequently rate-limit or deprioritize control-plane ICMP Time Exceeded generation on their management CPU while their hardware ASIC continues forwarding transit `TTL > 1` traffic at full speed.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-routers-forwarding-and-hop-by-hop-delivery-1',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Evaluate routing tables using longest-prefix match (LPM) across directly connected, static, dynamic, and default (0.0.0.0/0) routes',
      prompt:
        'A router’s forwarding table contains four active entries: (1) `0.0.0.0/0` via `198.51.100.1` (static, AD 1), (2) `10.40.0.0/16` via `10.0.0.2` (static, AD 1), (3) `10.40.12.0/23` via `10.0.0.6` (OSPF, AD 110), and (4) `10.40.14.0/24` via `10.0.0.10` (connected, AD 0). Which next-hop receives a packet destined for `10.40.13.75`?',
      options: [
        {
          id: 'a',
          label: '`10.0.0.2`, because static routes have Administrative Distance 1, which beats OSPF (AD 110)',
          correct: false,
          explanation:
            'Administrative Distance only compares competing routes for the exact same prefix and mask. Data-plane forwarding always evaluates Longest-Prefix Match first.',
        },
        {
          id: 'b',
          label: '`10.0.0.6`, because `10.40.12.0/23` spans `10.40.12.0–10.40.13.255` and `/23` is the longest matching prefix',
          correct: true,
          explanation:
            'Correct! `10.40.14.0/24` does not match `.13.75`. Among the three matching prefixes (`/0`, `/16`, and `/23`), `/23` matches 23 leading bits and wins via Longest-Prefix Match regardless of route protocol.',
        },
        {
          id: 'c',
          label: '`10.0.0.10`, because `/24` is the longest prefix length in the table',
          correct: false,
          explanation:
            'A route must actually match the destination IP before its prefix length matters: `10.40.14.0/24` covers `10.40.14.0–10.40.14.255`, which does not match `10.40.13.75`.',
        },
        {
          id: 'd',
          label: '`198.51.100.1`, because default routes override dynamic routes unless BGP is configured',
          correct: false,
          explanation:
            'The default route `0.0.0.0/0` has prefix length `/0` — the shortest possible match — so it is used only when no more specific route matches.',
        },
      ],
    },
    {
      id: 'net-kc-routers-forwarding-and-hop-by-hop-delivery-2',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective:
        'Explain how IPv4 TTL and IPv6 Hop Limit decrement at every router hop and generate ICMP Time Exceeded to stop routing loops',
      prompt:
        'Host A sends an IPv4 packet with initial `TTL = 64` across two Layer 2 Ethernet switches, one Layer 3 router, and one destination access switch before reaching Server D. What TTL value does Server D observe in the arriving IPv4 header?',
      options: [
        {
          id: 'a',
          label: '`60`, because all four intermediate network devices decrement TTL by 1',
          correct: false,
          explanation:
            'Layer 2 Ethernet switches inspect only Ethernet MAC headers and never read or decrement the Layer 3 IPv4 TTL field.',
        },
        {
          id: 'b',
          label: '`63`, because only the single Layer 3 router decrements TTL by 1',
          correct: true,
          explanation:
            'Correct. Only Layer 3 routers forwarding the packet across subnets decrement TTL (and recompute the IPv4 header checksum). All three Layer 2 switches leave TTL untouched.',
        },
        {
          id: 'c',
          label: '`64`, because TTL is only decremented if a packet is queued for more than 1 full second',
          correct: false,
          explanation:
            'Despite the legacy name "Time To Live", modern RFC 1812 routers treat TTL strictly as a router hop counter (renamed Hop Limit in IPv6).',
        },
        {
          id: 'd',
          label: '`0`, because the final router sets TTL to zero on local subnet delivery',
          correct: false,
          explanation:
            'Routers decrement TTL by 1; if TTL reached 0 prior to delivery, the router would drop the packet instead of forwarding it.',
        },
      ],
    },
    {
      id: 'net-kc-routers-forwarding-and-hop-by-hop-delivery-3',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Explain how IPv4 TTL and IPv6 Hop Limit decrement at every router hop and generate ICMP Time Exceeded to stop routing loops',
      prompt:
        'While debugging an outage with `traceroute 203.0.113.25`, you see Hop 3 (`10.99.0.1`) and Hop 4 (`10.99.0.2`) alternating repeatedly all the way up to Hop 30 without ever reaching `203.0.113.25`. What does this output prove?',
      options: [
        {
          id: 'a',
          label: 'A Layer 2 spanning-tree broadcast storm between two switches',
          correct: false,
          explanation:
            'Layer 2 switches have no IP stack along the forwarding path to decrement TTL or send ICMP Time Exceeded replies from alternating router IPs.',
        },
        {
          id: 'b',
          label: 'A Layer 3 routing loop between `10.99.0.1` and `10.99.0.2`, where each router considers the other the next hop toward `203.0.113.25`',
          correct: true,
          explanation:
            'Correct! Each router forwards the packet back to its peer while decrementing TTL on every bounce until TTL hits 0 and generates ICMP Time Exceeded at alternating hop counts.',
        },
        {
          id: 'c',
          label: 'Normal ECMP load balancing across two healthy parallel spine switches',
          correct: false,
          explanation:
            'Healthy ECMP advances toward the destination in a bounded hop count rather than bouncing back and forth between the same two routers for 30 hops.',
        },
        {
          id: 'd',
          label: 'The destination web server `203.0.113.25` has closed TCP port 443',
          correct: false,
          explanation:
            'A closed port at the destination would still reach `203.0.113.25` in a normal number of hops rather than ping-ponging between two transit routers.',
        },
      ],
    },
  ],
};

const sameVsCrossSubnetWalkthroughLesson: LessonBody = {
  learningObjectives: [
    'Contrast the exact bitwise subnet check and nextHop selection for same-subnet (`10.0.1.10 → 10.0.1.20`) versus cross-subnet (`10.0.1.10 → 10.0.2.50`) communication',
    'Track `srcMAC`, `dstMAC`, `srcIP`, `dstIP`, `TTL`, and `nextHop` at every stage across hosts, switches, and routers',
    'Explain why Host A never broadcasts an ARP Request for a remote IP address and instead resolves its local default gateway MAC',
    'Explain why routers discard and rewrite Layer 2 headers at every hop while keeping end-to-end IP addresses invariant (unless NAT is explicitly configured)',
  ],
  visualization: crossSubnetHopSequenceScene,
  sections: [
    {
      heading: 'Decision Zero: The Sender’s Bitwise Subnet Check',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every IPv4 or IPv6 packet journey begins with a calculation inside the **sending host’s own kernel** before a single ARP or data frame hits the wire. Suppose **Host A (`10.0.1.10/24`, MAC `AA:AA:AA:00:00:0A`)** wants to send a packet. Host A applies its subnet mask (`255.255.255.0`) to both its own IP and the destination IP to decide who its immediate **Layer 3 `nextHop`** is:',
        },
        {
          type: 'list',
          items: [
            '**Case 1 — Same-Subnet Target (`Host B = 10.0.1.20`):** `10.0.1.10 & 255.255.255.0 = 10.0.1.0` and `10.0.1.20 & 255.255.255.0 = 10.0.1.0`. The network IDs match! Host B sits inside the same Layer 2 broadcast domain, so `nextHop = 10.0.1.20` (direct delivery). Even if Host A has **no default gateway configured at all**, same-subnet communication succeeds.',
            '**Case 2 — Cross-Subnet Target (`Server D = 10.0.2.50`):** `10.0.1.10 & 255.255.255.0 = 10.0.1.0`, whereas `10.0.2.50 & 255.255.255.0 = 10.0.2.0`. The network IDs differ! Host A **cannot** reach `10.0.2.50` directly at Layer 2. It consults its local routing table, matches `0.0.0.0/0 via 10.0.1.1`, and sets **`nextHop = 10.0.1.1`** (Router R1’s local `eth0` IP) — while keeping **`dstIP = 10.0.2.50`** in the IPv4 header.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Critical Invariant: ARP ALWAYS resolves `nextHop`, NEVER `dstIP` directly when `dstIP` is off-subnet! If Host A broadcasted "Who has 10.0.2.50?" on Subnet A, Router R1 would drop the Layer 2 broadcast at `eth0`, and Server D on Subnet B would never hear it. Instead, Host A asks "Who has 10.0.1.1?" to learn Router R1’s local `eth0` MAC (`00:11:22:AA:AA:01`).',
        },
      ],
    },
    {
      heading: 'Header-by-Header Comparison: Same-Subnet vs. Cross-Subnet',
      blocks: [
        {
          type: 'paragraph',
          text: 'Let’s place every wire stage side by side using concrete topology addresses: **Host A** (`10.0.1.10`, `AA:AA:AA:00:00:0A`), **Host B** (`10.0.1.20`, `BB:BB:BB:00:00:0B`), **Router R1 `eth0`** (`10.0.1.1`, `00:11:22:AA:AA:01`), **Router R1 `eth1`** (`10.0.2.1`, `00:11:22:BB:BB:02`), and **Server D** (`10.0.2.50`, `DD:DD:DD:00:00:50`). Watch which fields mutate and which stay rock-solid:',
        },
        {
          type: 'comparisonTable',
          headers: ['Stage / Wire Segment', 'srcMAC', 'dstMAC', 'srcIP', 'dstIP', 'TTL', 'nextHop IP'],
          rows: [
            [
              'Same-LAN: Host A → SW1 → Host B',
              '`AA:AA:AA:00:00:0A` (Host A)',
              '`BB:BB:BB:00:00:0B` (Host B)',
              '`10.0.1.10`',
              '`10.0.1.20`',
              '`64` (untouched)',
              '`10.0.1.20` (on-link)',
            ],
            [
              'Cross-Subnet Hop 1: Host A → SW1 → R1 eth0',
              '`AA:AA:AA:00:00:0A` (Host A)',
              '`00:11:22:AA:AA:01` (R1 eth0)',
              '`10.0.1.10`',
              '`10.0.2.50`',
              '`64`',
              '`10.0.1.1` (Gateway)',
            ],
            [
              'Inside Router R1 (L3 Engine)',
              '(Subnet A L2 stripped)',
              '(Subnet A L2 stripped)',
              '`10.0.1.10`',
              '`10.0.2.50`',
              '`64 → 63`',
              '`10.0.2.50` (via LPM `/24`)',
            ],
            [
              'Cross-Subnet Hop 2: R1 eth1 → SW2 → Server D',
              '`00:11:22:BB:BB:02` (R1 eth1)',
              '`DD:DD:DD:00:00:50` (Server D)',
              '`10.0.1.10`',
              '`10.0.2.50`',
              '`63`',
              '`10.0.2.50` (final host)',
            ],
          ],
        },
        {
          type: 'paragraph',
          text: 'Inspect Hop 2 closely: when Server D (`10.0.2.50`) captures the incoming frame with `tcpdump -e`, the **source MAC address is `00:11:22:BB:BB:02` (Router R1 `eth1`)**, NOT Host A’s MAC (`AA:AA:AA:00:00:0A`)! Host A’s MAC address never left Subnet A.',
        },
      ],
    },
    {
      heading: 'Why Layer 2 Headers Re-Frame Every Hop While Layer 3 IPs Stay End-to-End',
      blocks: [
        {
          type: 'paragraph',
          text: 'Why did the architects of TCP/IP split addressing into a **hop-by-hop link header** and an **end-to-end network header**? Because a packet crossing the Internet may traverse completely different Layer 2 technologies along a single journey: Wi-Fi (`802.11` with four MAC fields) in a café, DOCSIS or GPON fiber to an ISP edge router, MPLS/Ethernet across a submarine backbone, and AWS Nitro VPC encapsulation into a datacenter host.',
        },
        {
          type: 'list',
          items: [
            '**Layer 2 answers: "Which NIC on this immediate wire segment receives the bits next?"** Each router strips the incoming link header and trailer (verifying the CRC-32 FCS to ensure no bit corruption occurred on the prior cable), then wraps the IP packet in whatever link-layer framing the *outgoing* interface speaks — computing a fresh FCS.',
            '**Layer 3 answers: "Which originating host sent this packet, and which ultimate destination host should receive it?"** Server D needs `srcIP = 10.0.1.10` intact so it knows where to send its HTTP or ICMP reply, and TCP/TLS need `(srcIP, srcPort, dstIP, dstPort)` intact to associate the packet with an open socket.',
            '**Pure Routing vs. NAT (Network Address Translation):** A standard Layer 3 router **never** changes `srcIP` or `dstIP`. Only when a router is explicitly configured as a **NAT gateway** (such as a home router translating RFC 1918 `192.168.1.x` to a single public IPv4 address, or a cloud NAT Gateway / L4 load balancer) does it intentionally rewrite an IP address and transport port while tracking the translation in a stateful connection table.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Understanding MAC rewriting prevents a classic security anti-pattern — never try to authenticate or rate-limit remote Internet clients by reading the Ethernet source MAC on your backend server! Every remote client packet arriving from across a router carries the exact same `srcMAC`: your local subnet router’s egress interface.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: When a cross-subnet connection fails silently even though the forward route exists, remember that **routing is bidirectional**. Server D must also have a valid return route back to `10.0.1.0/24`! Missing return routes in peered VPCs or Transit Gateways allow the `SYN` packet to arrive at Server D while the `SYN-ACK` gets blackholed on the way back.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-routers-forwarding-and-hop-by-hop-delivery-4',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Trace srcMAC, dstMAC, srcIP, dstIP, and nextHop across same-subnet and cross-subnet paths, explaining why routers strip and rewrite Layer 2 headers while preserving end-to-end IP addresses',
      prompt:
        'Host A (`10.0.1.10/24`, MAC `AA:AA:AA:00:00:0A`, default gateway `10.0.1.1` with MAC `00:11:22:AA:AA:01`) sends an HTTPS packet to Server D (`10.0.2.50/24`, MAC `DD:DD:DD:00:00:50`). What destination MAC and destination IP are stamped on the Ethernet frame when it leaves Host A’s NIC?',
      options: [
        {
          id: 'a',
          label: '`dstMAC = DD:DD:DD:00:00:50`, `dstIP = 10.0.2.50`',
          correct: false,
          explanation:
            'Host A has no way to learn Server D’s MAC address across a router boundary, and Switch SW1 on Subnet A would not know how to deliver a Subnet B MAC.',
        },
        {
          id: 'b',
          label: '`dstMAC = 00:11:22:AA:AA:01` (Router R1 `eth0`), `dstIP = 10.0.2.50` (Server D)',
          correct: true,
          explanation:
            'Correct! Layer 2 `dstMAC` targets the immediate on-link next-hop router (`10.0.1.1`), while Layer 3 `dstIP` targets the end-to-end destination (`10.0.2.50`).',
        },
        {
          id: 'c',
          label: '`dstMAC = 00:11:22:AA:AA:01`, `dstIP = 10.0.1.1`',
          correct: false,
          explanation:
            'If `dstIP` were set to `10.0.1.1`, Router R1 would think the packet was addressed to the router itself (control plane) rather than forwarding it to Server D!',
        },
        {
          id: 'd',
          label: '`dstMAC = FF:FF:FF:FF:FF:FF`, `dstIP = 10.0.2.50`',
          correct: false,
          explanation:
            'Broadcast MAC `FF:FF:FF:FF:FF:FF` is used only for the preceding ARP Request ("Who has 10.0.1.1?"), never for unicast IPv4 data frames.',
        },
      ],
    },
    {
      id: 'net-kc-routers-forwarding-and-hop-by-hop-delivery-5',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective:
        'Trace srcMAC, dstMAC, srcIP, dstIP, and nextHop across same-subnet and cross-subnet paths, explaining why routers strip and rewrite Layer 2 headers while preserving end-to-end IP addresses',
      prompt:
        'On Host A (`10.0.1.10/24`), someone accidentally deletes the default gateway (`0.0.0.0/0`), leaving only the automatic interface route `10.0.1.0/24 dev eth0`. What happens when Host A pings `10.0.1.20` versus `10.0.2.50`?',
      options: [
        {
          id: 'a',
          label: 'Both pings fail immediately because every IPv4 host requires a default gateway to transmit frames',
          correct: false,
          explanation:
            'Same-subnet communication uses the directly connected `10.0.1.0/24` route and direct Layer 2 ARP/switching; no router or default gateway is involved.',
        },
        {
          id: 'b',
          label: 'Pinging `10.0.1.20` succeeds directly over Layer 2, while pinging `10.0.2.50` fails locally on Host A with `Network is unreachable` (`ENETUNREACH`) and zero frames sent',
          correct: true,
          explanation:
            'Correct! `10.0.1.20` matches `10.0.1.0/24` (on-link), whereas `10.0.2.50` matches no route in Host A’s routing table, causing an immediate kernel drop before ARP or Ethernet framing.',
        },
        {
          id: 'c',
          label: 'Host A broadcasts an ARP Request for `10.0.2.50` and Switch SW1 forwards it to Router R1 automatically',
          correct: false,
          explanation:
            'Hosts do not ARP for off-subnet IPs unless a misconfigured subnet mask tricks them into believing the target is on-link, and routers do not forward ARP broadcasts across subnets.',
        },
        {
          id: 'd',
          label: 'Both pings succeed as long as Switch SW1 has a management default gateway configured',
          correct: false,
          explanation:
            'A Layer 2 switch’s management IP/gateway is only for SSH/SNMP access to the switch itself; it never routes end-host traffic.',
        },
      ],
    },
    {
      id: 'net-kc-routers-forwarding-and-hop-by-hop-delivery-6',
      type: 'multi-select',
      difficulty: 'advanced',
      learningObjective:
        'Trace srcMAC, dstMAC, srcIP, dstIP, and nextHop across same-subnet and cross-subnet paths, explaining why routers strip and rewrite Layer 2 headers while preserving end-to-end IP addresses',
      prompt:
        'When a pure Layer 3 router (with NO NAT configured) forwards an IPv4 TCP packet from `eth0` (Subnet A) out `eth1` (Subnet B), which TWO of the following fields are modified between the ingress wire and egress wire?',
      options: [
        {
          id: 'a',
          label: 'The Ethernet II `srcMAC`, `dstMAC`, and 4-byte CRC-32 `FCS` trailer',
          correct: true,
          explanation:
            'Correct. The router strips the Subnet A Ethernet header/FCS and constructs a brand-new Subnet B Ethernet header (`srcMAC = eth1`, `dstMAC = next-hop MAC`) with a newly calculated FCS.',
        },
        {
          id: 'b',
          label: 'The IPv4 `TTL` field (decremented by 1) and IPv4 `Header Checksum`',
          correct: true,
          explanation:
            'Correct. Decrementing IPv4 TTL by 1 changes a byte inside the IPv4 header, requiring the router to incrementally update the 16-bit IPv4 Header Checksum.',
        },
        {
          id: 'c',
          label: 'The IPv4 `srcIP` and `dstIP` addresses',
          correct: false,
          explanation:
            'Pure Layer 3 routing preserves `srcIP` and `dstIP` end-to-end; only NAT or load-balancing proxies rewrite IP addresses.',
        },
        {
          id: 'd',
          label: 'The TCP `Source Port`, `Destination Port`, and `Sequence Number`',
          correct: false,
          explanation:
            'Layer 4 transport headers belong to the end-to-end socket endpoints and are untouched by pure IP routing.',
        },
      ],
    },
  ],
};

const arpPacketForwardingLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '25 min',
  description:
    'Step packet-by-packet through same-subnet switching, missing-gateway `ENETUNREACH` drops, `TTL = 1` `ICMP Time Exceeded` expiration, and full cross-subnet routing while inspecting live `srcMAC`, `dstMAC`, `srcIP`, `dstIP`, ARP caches, switch CAM tables, and Longest-Prefix Match.',
  learningObjectives: [
    'Contrast direct same-LAN ARP/switching (no router or gateway required, TTL unchanged) with cross-subnet routing via a default gateway',
    'Diagnose why deleting a host’s default gateway drops off-link packets locally (`ENETUNREACH`) with zero ARP frames emitted on the wire, and how `TTL = 1` triggers `ICMP Time Exceeded` at Router R1',
    'Verify that Router R1 selects `10.0.2.0/24` over `10.0.0.0/16` and `0.0.0.0/0` via Longest-Prefix Match, rewrites `srcMAC`/`dstMAC` for Subnet B, and preserves `srcIP`/`dstIP` end-to-end',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'ethernet-switches-and-arp',
      label: 'Ethernet, Switches, and ARP',
      description: 'Understand Ethernet II frames, switch MAC learning, and broadcast ARP resolution.',
    },
    {
      type: 'concept',
      id: 'subnets-cidr-and-gateways',
      label: 'Subnets, CIDR, and Default Gateways',
      description: 'Understand CIDR prefix masks and bitwise subnet membership checks.',
    },
  ],
  content: {
    simulationId: 'net-sim-arp-packet-forwarding',
    parameters: [],
    instructions: [
      {
        id: 'step-compare-same-lan-and-no-gateway',
        label: '1. Compare Same-LAN delivery vs. Missing Default Gateway failure',
        description:
          'First set Destination target to "Same-LAN Host B (10.0.1.20/24)" and uncheck "Default gateway configured on Host A" — step to Stage 5 to prove same-subnet traffic still delivers with TTL untouched! Next switch Destination target to "Remote-Subnet Server D (10.0.2.50/24)" (keeping Default gateway unchecked) and step through to observe ARP suppression and local kernel ENETUNREACH drop.',
      },
      {
        id: 'step-observe-ttl-expiration',
        label: '2. Trigger TTL = 1 loop protection and ICMP Time Exceeded',
        description:
          'Re-enable "Default gateway configured on Host A", set "Initial IPv4 TTL" to 1, and step to Stage 5. Watch Host A ARP for gateway 10.0.1.1 (never 10.0.2.50!), Router R1 match 10.0.2.0/24 via LPM, decrement TTL from 1 to 0, drop the packet, and return ICMP Time Exceeded.',
      },
      {
        id: 'step-complete-cross-subnet-delivery',
        label: '3. Complete a healthy cross-subnet hop-by-hop delivery to pass validation',
        description:
          'Keep Destination target on "Remote-Subnet Server D (10.0.2.50/24)" and Default gateway enabled, set "Initial IPv4 TTL" to 2 or higher (e.g., 64), and advance all the way to Stage 6 so Router R1 routes via 10.0.2.0/24, rewrites Layer 2 MAC headers on Subnet B, and delivers the packet with srcIP/dstIP preserved.',
      },
    ],
    validationRules: [
      {
        id: 'cross-subnet-lpm-routed',
        label: 'Longest-Prefix Match verified: cross-subnet packet routed via 10.0.2.0/24 (/24 beats /16 and /0)',
        check: (state) => {
          const s = state as ArpPacketForwardingState;
          return (
            s.destinationTarget === 'remote-subnet-host' &&
            s.sameSubnet === false &&
            s.lpmSelectedPrefix === '10.0.2.0/24'
          );
        },
      },
      {
        id: 'router-mac-rewritten-ips-preserved',
        label: 'Hop-by-hop L2 rewrite & L3 invariance: Router R1 rewrites Ethernet srcMAC/dstMAC on Subnet B while preserving srcIP (10.0.1.10) and dstIP (10.0.2.50)',
        check: (state) => {
          const s = state as ArpPacketForwardingState;
          return (
            s.headerRewrittenByRouter &&
            s.previousHopFrame !== null &&
            s.frame.srcMAC === TOPOLOGY_CONSTANTS.routerEth1.mac &&
            s.frame.dstMAC === TOPOLOGY_CONSTANTS.serverD.mac &&
            s.packet.srcIP === TOPOLOGY_CONSTANTS.hostA.ip &&
            s.packet.dstIP === TOPOLOGY_CONSTANTS.serverD.ip
          );
        },
      },
      {
        id: 'end-to-end-delivered-with-ttl-decrement',
        label: 'End-to-end cross-subnet delivery completed: Server D receives packet with TTL decremented by exactly 1 router hop',
        check: (state) => {
          const s = state as ArpPacketForwardingState;
          return (
            s.deliveryStatus === 'delivered' &&
            s.packet.ttl === s.initialTtl - 1 &&
            s.icmpErrorGenerated === null
          );
        },
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-routers-forwarding-and-hop-by-hop-delivery': routersLpmAndTtlLesson,
    'net-same-subnet-vs-cross-subnet-walkthrough': sameVsCrossSubnetWalkthroughLesson,
  },
  labs: {
    'net-sim-arp-packet-forwarding': arpPacketForwardingLab,
  },
  simulations: {
    'net-sim-arp-packet-forwarding': bindSimulation(
      arpPacketForwardingSimulation,
      renderArpPacketForwardingState,
    ),
  },
};

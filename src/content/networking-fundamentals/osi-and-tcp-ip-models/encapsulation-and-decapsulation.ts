import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import {
  encapsulationInspectorSimulation,
  isEncapsulationDelivered,
  isMtuCheckExplicit,
  isRouterIdentityInvariantMet,
} from './encapsulation-inspector-simulation';
import { renderEncapsulationInspectorState } from './encapsulation-inspector-view';

const encapsulationPipelineScene: SceneDefinition = {
  id: 'net-encapsulation-decapsulation-pipeline',
  type: 'topology',
  title: 'Downward Encapsulation, Router L2 Rewrite & MTU Gate, and Upward Decapsulation',
  description:
    'Traces application bytes wrapped down the sender stack (Data → Segment → Packet → Frame + FCS), stripped up to Layer 3 at Router R1 for forwarding and MTU enforcement, and unwrapped up to Layer 7 at the destination server.',
  boundaries: [
    {
      id: 'sender-stack-boundary',
      label: 'Client Host · 10.10.1.25 (Downward L7 → L1)',
      kind: 'scope',
      nodeIds: ['senderApp', 'senderKernelNic'],
    },
    {
      id: 'transit-hop-boundary',
      label: 'Transit Hop · Router R1 (L1–L3 Only)',
      kind: 'network',
      nodeIds: ['routerHop'],
    },
    {
      id: 'receiver-stack-boundary',
      label: 'Server Host · 203.0.113.50 (Upward L1 → L7)',
      kind: 'scope',
      nodeIds: ['receiverKernelNic', 'receiverApp'],
    },
  ],
  nodes: [
    {
      id: 'senderApp',
      type: 'client',
      label: 'Client App + TLS (L7–L5)',
      position: { x: 40, y: 80 },
      data: {
        PDU: 'Data / TLS 1.3 Record',
        Payload: '512 B HTTP + 22 B TLS AEAD',
      },
      status: 'active',
    },
    {
      id: 'senderKernelNic',
      type: 'host',
      label: 'Client TCP/IP + NIC (L4–L1)',
      position: { x: 40, y: 240 },
      data: {
        Headers: '+20B TCP | +20B IPv4 | +14B Eth + 4B FCS',
        DstMAC: '00:1b:21:9a:40:01 (R1 LAN)',
      },
      status: 'active',
    },
    {
      id: 'routerHop',
      type: 'gateway',
      label: 'Router R1 (FIB & MTU Gate)',
      position: { x: 310, y: 160 },
      data: {
        Action: 'Strip L2 → FIB Lookup & TTL-1 → New L2',
        Preserved: 'SrcIP, DstIP, TCP Ports, TLS/HTTP',
      },
      status: 'active',
    },
    {
      id: 'receiverKernelNic',
      type: 'host',
      label: 'Server NIC + TCP/IP (L1–L4)',
      position: { x: 580, y: 240 },
      data: {
        Verify: 'CRC-32 FCS → DstIP → Port :443',
        Stripped: 'Eth + IPv4 (TTL=63) + TCP',
      },
      status: 'active',
    },
    {
      id: 'receiverApp',
      type: 'server',
      label: 'Server TLS + HTTP (L5–L7)',
      position: { x: 580, y: 80 },
      data: {
        PDU: 'Data (512 B verified plaintext)',
        Socket: '203.0.113.50:443 worker',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'down-stack',
      source: 'senderApp',
      target: 'senderKernelNic',
      edgeType: 'data',
      label: 'Wrap L6 TLS → L4 TCP → L3 IP → L2 Eth+FCS',
      flow: 'allow',
    },
    {
      id: 'lan1-wire',
      source: 'senderKernelNic',
      target: 'routerHop',
      edgeType: 'network',
      label: 'LAN 1 Frame (592 B on wire, TTL=64)',
      flow: 'allow',
    },
    {
      id: 'wan-wire',
      source: 'routerHop',
      target: 'receiverKernelNic',
      edgeType: 'network',
      label: 'New WAN Frame (MACs rewritten, TTL=63)',
      flow: 'allow',
    },
    {
      id: 'up-stack',
      source: 'receiverKernelNic',
      target: 'receiverApp',
      edgeType: 'response',
      label: 'Strip L2–L4 → Decrypt TLS → Deliver 512 B',
      flow: 'allow',
    },
    {
      id: 'pmtud-icmp',
      source: 'routerHop',
      target: 'senderKernelNic',
      edgeType: 'response',
      label: 'ICMP Type 3 Code 4 (Fragmentation Needed: Next-Hop MTU = 1400)',
      flow: 'pending',
    },
  ],
  states: [
    {
      id: 'sender-encap',
      label: '1. Sender Downward Encapsulation',
      description:
        'User-space writes 512 B HTTP data; TLS 1.3 adds 22 B AEAD framing; kernel prepends 20 B TCP + 20 B IPv4; NIC wraps 14 B Ethernet II header + 4 B CRC-32 FCS (592 B wire frame).',
      edgeOverrides: {
        'down-stack': { animated: true, flow: 'allow' },
        'lan1-wire': { animated: true, flow: 'allow' },
        'wan-wire': { flow: 'pending' },
        'up-stack': { flow: 'pending' },
        'pmtud-icmp': { flow: 'pending' },
      },
    },
    {
      id: 'router-rewrite',
      label: '2. Router Hop: L2 Strip, TTL-1 & New L2 Frame',
      description:
        'Router R1 verifies and discards LAN 1 Ethernet + FCS, inspects only Layer 3 (10.10.1.25 → 203.0.113.50, TTL 64 → 63), and attaches a brand-new WAN Ethernet header + fresh FCS.',
      edgeOverrides: {
        'lan1-wire': { flow: 'allow' },
        'wan-wire': { animated: true, flow: 'allow' },
        'up-stack': { flow: 'pending' },
        'pmtud-icmp': { flow: 'pending' },
      },
    },
    {
      id: 'receiver-decap',
      label: '3. Receiver Upward Decapsulation',
      description:
        'Server NIC verifies WAN FCS and EtherType 0x0800; kernel validates IPv4 (Proto=6) and demultiplexes TCP port 443; TLS verifies the 16 B GCM tag and hands 512 B to the HTTP handler.',
      edgeOverrides: {
        'wan-wire': { flow: 'allow' },
        'up-stack': { animated: true, flow: 'allow' },
        'pmtud-icmp': { flow: 'pending' },
      },
    },
    {
      id: 'pmtud-drop',
      label: '4. Oversized Packet Hit: MTU Gate (DF=1)',
      description:
        'If the L3 IPv4 packet (e.g. 1462 B) exceeds Router R1’s egress tunnel MTU (1400 B) with DF=1, R1 drops the oversized packet on the egress path and returns ICMP Type 3 Code 4 (Fragmentation Needed) back to the sender for Path MTU Discovery.',
      nodeOverrides: {
        routerHop: { status: 'error', data: { Action: 'DROP: 1462 B > 1400 B MTU (DF=1)' } },
        receiverKernelNic: { status: 'inactive' },
        receiverApp: { status: 'inactive' },
      },
      edgeOverrides: {
        'lan1-wire': { flow: 'allow', label: 'LAN 1 Frame (1462 B L3 Packet, DF=1)' },
        'wan-wire': { flow: 'deny', label: 'Dropped: 1462 B > 1400 B Egress MTU' },
        'up-stack': { flow: 'blocked' },
        'pmtud-icmp': { animated: true, flow: 'allow', label: 'ICMP Type 3 Code 4 → Lower Path MTU!' },
      },
    },
  ],
};

const encapsulationAndDecapsulationLesson: LessonBody = {
  learningObjectives: [
    'Trace downward encapsulation step by step from Application Data through TLS record, TCP Segment / UDP Datagram, IP Packet, and Ethernet II Frame (header + CRC-32 FCS trailer) to L1 bits',
    'Calculate protocol header overhead and explain why Layer 2 adds both a header and a trailing Frame Check Sequence (FCS)',
    'Identify exactly which bytes change versus stay bit-for-bit identical across a Layer 3 router hop, and trace upward decapsulation via EtherType, IP Protocol, and port numbers',
    'Explain Maximum Transmission Unit (MTU), TCP MSS clamping, `DF=1`, and Path MTU Discovery (`ICMP Fragmentation Needed` / `ICMPv6 Packet Too Big`)',
  ],
  analogy:
    'Encapsulation works like shipping a sealed legal contract across continents: the executive signs the contract (L7/L6), the mailroom seals it in an inner department envelope labeled "Legal Dept, Ext. 443" (L4 Port) inside a tamper-evident courier pouch addressed from "New York HQ to London Office" (L3 IP), and each flight leg places that pouch inside a local cargo container tagged for the next airport hub (L2 Ethernet Frame + FCS). Sorting hubs swap cargo containers at every layover without ever slicing open the courier pouch or reading the contract.',
  visualization: encapsulationPipelineScene,
  sections: [
    {
      heading: 'Down the Sender Stack: Wrapping Payload Bytes in Nested Envelopes',
      blocks: [
        {
          type: 'paragraph',
          text: 'When an application calls `send()` or `write()` on a network socket, its bytes do not jump directly onto copper or fiber. Instead, each layer down the sender’s stack treats the **entire output of the layer above as an opaque payload**, prepending its own control header (and, at Layer 2, appending a trailer) so the matching peer layer on the far side knows how to process it:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**L7–L5 Application & Presentation (`PDU: Data`):** User-space code formats an HTTP request or DNS query (say, `512 B`). When using HTTPS, **TLS 1.3** *(covered in detail in Application Networking)* encrypts those bytes into an authenticated Application Data record (`ContentType = 0x17`), adding a 5-byte outer header, 1-byte encrypted inner content type, and 16-byte AEAD integrity tag (`+22 B` → `534 B`).',
            '**L4 Transport (`PDU: Segment` for TCP, `Datagram` for UDP):** The OS kernel transport stack prepends either a **20-byte TCP header** (32 B when TCP Timestamps options are enabled) carrying Source Port, Destination Port, Sequence/Acknowledgment numbers, Window size, and Checksum — or a lean **8-byte UDP header** carrying only ports, length, and checksum.',
            '**L3 Network (`PDU: Packet`):** The kernel IP layer consults the routing table, stamps `srcIP`, `dstIP`, `TTL` (or IPv6 `Hop Limit`), `Protocol` (`6` for TCP, `17` for UDP), and fragmentation flags (`DF=1`) inside a **20-byte IPv4 header** (or fixed **40-byte IPv6 header**).',
            '**L2 Data Link (`PDU: Frame`) & L1 Physical (`PDU: Bits`):** Unique among layers, Ethernet wraps **both ends** of the IP packet: a **14-byte Ethernet II header** (`dstMAC` of the immediate next-hop, `srcMAC` of the egress NIC, and 2-byte `EtherType` such as `0x0800` for IPv4 or `0x86DD` for IPv6) in front, plus a **4-byte Frame Check Sequence (FCS)** CRC-32 trailer at the back so the NIC can compute the checksum in a single streaming hardware pass as bits serialize onto Layer 1.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Small-payload chatty protocols pay a steep "header tax." Sending a 10-byte JSON heartbeat over HTTPS/TCP/IPv4/Ethernet puts `10 + 22 (TLS) + 20 (TCP) + 20 (IPv4) + 18 (Eth+FCS) = 90 bytes` on the wire — 89% protocol overhead! Batching small messages or streaming over persistent frames dramatically improves wire efficiency.',
        },
      ],
    },
    {
      heading: 'Across a Router Hop and Up the Receiver Stack',
      blocks: [
        {
          type: 'paragraph',
          text: 'An intermediate **Layer 3 router** never decapsulates all the way to Layer 7. Its ingress NIC verifies the incoming CRC-32 FCS and strips the incoming Ethernet II header/trailer. The router’s forwarding engine inspects **only the Layer 3 IP header**: it matches `dstIP` via Longest-Prefix Match, decrements `TTL` by `1` (recomputing the 16-bit IPv4 Header Checksum), resolves the next-hop MAC on the egress interface, and wraps the packet in a **brand-new Layer 2 frame header and fresh FCS**. Crucially, `srcIP`, `dstIP`, the entire Layer 4 TCP/UDP header, and the encrypted TLS/HTTP payload pass through pure routers bit-for-bit untouched.',
        },
        {
          type: 'paragraph',
          text: 'At the destination server, **decapsulation** climbs upward using explicit multiplexor fields stored in each header so each layer knows which upper-layer handler owns the payload:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'Upward decapsulation demultiplexing chain inside a Linux server',
          code: `[L1/L2 NIC]  Verify CRC-32 FCS & match DstMAC → read EtherType = 0x0800 → hand to IPv4 handler
[L3 Kernel]  Validate IPv4 checksum & DstIP   → read Protocol  = 6      → hand to TCP stack
[L4 Kernel]  Match 5-tuple (6, SrcIP:51842, DstIP:443)                 → wake socket fd #14
[L6 TLS Lib] Verify 16-byte AES-GCM tag & decrypt 0x17 record          → expose plaintext bytes
[L7 Server]  HTTP parser reads "GET /api/v1/orders HTTP/1.1"           → invoke route handler`,
        },
      ],
    },
    {
      heading: 'MTU, Overhead Math, and Path MTU Discovery (PMTUD)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every Data Link network enforces a **Maximum Transmission Unit (MTU)** — the largest **Layer 3 IP packet** (IP header + L4 header + upper payload, *excluding* the 14B Ethernet header and 4B FCS) that fits inside a single frame. Standard Ethernet’s MTU is **`1,500 bytes`**, which is why standard TCP negotiates a **Maximum Segment Size (`MSS`) of `1,460 bytes`** (`1,500 − 20 B IPv4 − 20 B TCP = 1,460 B`; or `1,440 B` over IPv6’s 40 B header).',
        },
        {
          type: 'list',
          items: [
            '**Why encapsulation tunnels shrink effective MTU:** Wrapping packets inside IPsec VPNs, WireGuard (`1,420 B`), VXLAN (`1,450 B`), or GRE (covered in depth in Security, Cloud, and Kubernetes modules) adds outer IP/UDP/tunnel headers. A `1,500 B` inner packet plus `50 B` of VXLAN overhead equals `1,550 B` — too big for a `1,500 B` physical underlay!',
            '**Modern stacks set `DF = 1` (Don’t Fragment):** Splitting packets on transit routers wastes router CPU and causes catastrophic goodput collapse if a single fragment is lost. IPv4 endpoints therefore set `DF = 1`, and **IPv6 abolished in-network router fragmentation altogether** (only the source host may fragment in IPv6).',
            '**Path MTU Discovery (`PMTUD`):** When a router encounters an IPv4 packet with `DF = 1` larger than its egress link MTU, it drops the packet and returns **ICMP Type 3, Code 4 (`Fragmentation Needed and DF Set`, carrying the next-hop MTU)** — or **ICMPv6 Type 2 (`Packet Too Big`)**. The sender OS caches this smaller Path MTU for that destination and shrinks outgoing segments automatically.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: Never blanket-block all ICMP at perimeter firewalls! Blocking ICMP Type 3 Code 4 (or ICMPv6 Packet Too Big) creates a **PMTUD Blackhole**: tiny packets (`ping`, TCP 3-way handshake, SSH login prompt) sail through because they are under 100 bytes, while full-sized `1,500 B` TLS certificate chains or `git clone` / `scp` transfers silently vanish into the tunnel router forever!',
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Cloud Engineer Perspective: Intra-VPC traffic in AWS supports up to `9,001 B` jumbo frames (while traffic exiting an **AWS Internet Gateway** is capped at `1,500 B` MTU), and Azure accelerated VNet VM interfaces support `~4,000 B` intra-fabric MTUs versus `1,500 B` public Internet egress. Overlays and encrypted tunnels (VPN gateways, Calico VXLAN, Cilium WireGuard) clamp TCP `SYN` MSS or lower pod interface MTUs (`1,400–1,450 B`) to prevent blackholes.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-encapsulation-and-decapsulation-1',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective:
        'Trace downward encapsulation from Application Data through Transport Segment/Datagram, IP Packet, Ethernet Frame (header + FCS trailer), to Physical Bits',
      prompt:
        'An application writes `400 bytes` of plaintext HTTP data (`http://`, no TLS) into a standard TCP/IPv4 socket (20-byte TCP header without options, 20-byte IPv4 header) transmitted over standard Ethernet II (14-byte header + 4-byte FCS). What are the Layer 3 IPv4 `Total Length` and the total Layer 2 Ethernet frame size on the wire?',
      options: [
        {
          id: 'a',
          label: 'IPv4 Total Length = `420 B`; Ethernet frame = `434 B`',
          correct: false,
          explanation:
            '`420 B` forgets the 20-byte IPv4 header itself, and `434 B` omits the 4-byte CRC-32 FCS trailer.',
        },
        {
          id: 'b',
          label: 'IPv4 Total Length = `458 B`; Ethernet frame = `458 B`',
          correct: false,
          explanation:
            'IPv4 `Total Length` measures only Layer 3 and above; it never counts the surrounding Layer 2 Ethernet header or FCS trailer.',
        },
        {
          id: 'c',
          label: 'IPv4 Total Length = `440 B`; Ethernet frame = `458 B`',
          correct: true,
          explanation:
            'Correct! `400 B` HTTP + `20 B` TCP + `20 B` IPv4 = `440 B` Layer 3 IPv4 packet; adding the `14 B` Ethernet II header and `4 B` FCS trailer yields `458 B` on the wire.',
        },
        {
          id: 'd',
          label: 'IPv4 Total Length = `440 B`; Ethernet frame = `454 B` (FCS excluded)',
          correct: false,
          explanation:
            '`440 B` is the correct IPv4 Total Length, but omitting the 4-byte CRC-32 FCS trailer undercounts the 458-byte Ethernet frame actually transmitted onto the wire.',
        },
      ],
    },
    {
      id: 'net-kc-encapsulation-and-decapsulation-2',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Diagnose MTU exhaustion and ICMP Fragmentation Needed (Path MTU Discovery) failures caused by header overhead',
      prompt:
        'After routing corporate traffic through an IPSec VPN tunnel with a `1,400-byte` MTU, engineers report that `ping` and TCP port 443 `nc -vz` succeed instantly, yet `curl https://internal-git.corp` hangs indefinitely right after `ClientHello`. A firewall rule was recently added dropping all `ICMP` packets. What is the root cause?',
      options: [
        {
          id: 'a',
          label: 'The client TCP stack requires ICMP Echo Replies (`Type 0`) after `ClientHello` to validate tunnel latency before scaling its receive window',
          correct: false,
          explanation:
            '`nc -vz` already proved the TCP 3-way handshake completes without ICMP Echo; TCP never waits on ICMP Echo Replies to open or scale connections.',
        },
        {
          id: 'b',
          label: 'A Path MTU Discovery blackhole: oversized `DF=1` TLS certificate packets drop at the tunnel while the firewall blocks `ICMP Type 3 Code 4`',
          correct: true,
          explanation:
            'Correct! Small `SYN`/`ACK` and `ClientHello` packets fit easily inside `1,400 B`, whereas full-sized `1,500 B` `ServerHello + Certificate` segments exceed `1,400 B` with `DF=1`. Blocking `ICMP Fragmentation Needed` prevents the server from learning it must shrink its TCP segments.',
        },
        {
          id: 'c',
          label: 'Encapsulating TLS 1.3 inside IPSec ESP causes double-cipher padding conflicts that the VPN gateway rejects after receiving `ClientHello`',
          correct: false,
          explanation:
            'Layered encryption (HTTPS/TLS inside IPSec or WireGuard) is completely valid and ubiquitous; the issue is strictly inner packet size versus tunnel MTU.',
        },
        {
          id: 'd',
          label: 'The IPSec gateway NATs TCP destination port `443` to UDP port `500` during `ClientHello`, causing the git server to drop the TLS stream',
          correct: false,
          explanation:
            'UDP port 500 is used for IKE control-plane negotiation between VPN gateways, never for rewriting inner encapsulated HTTPS TCP ports.',
        },
      ],
    },
    {
      id: 'net-kc-encapsulation-and-decapsulation-3',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective:
        'Trace how intermediate routers rewrite Layer 2 frame headers and decrement IPv4 TTL/IPv6 Hop Limit while keeping end-to-end IP and Transport headers intact',
      prompt:
        'When a Linux server’s NIC receives an Ethernet frame, which exact sequence of header fields tells the system how to demultiplex the payload up to an HTTPS web server listening on port 443?',
      options: [
        {
          id: 'a',
          label: 'Ethernet `Destination MAC` → IPv4 `TTL = 64` → TCP `Window Size` → TLS `SNI`',
          correct: false,
          explanation:
            'Destination MAC filters frames at the NIC, TTL bounds routing hops, and SNI sits inside user-space TLS — none of them demultiplex L2→L3→L4 kernel handlers.',
        },
        {
          id: 'b',
          label: 'Ethernet `CRC-32 FCS` → IPv4 `Header Checksum` → TCP `Checksum` → HTTP `Host`',
          correct: false,
          explanation:
            'Checksums and FCS validate integrity rather than demultiplexing protocols, and the kernel knows nothing about HTTP headers.',
        },
        {
          id: 'c',
          label: 'Ethernet `Source MAC` → ARP `EtherType = 0x0806` → IPv4 `DSCP` → TCP `Port 443`',
          correct: false,
          explanation:
            'ARP (`0x0806`) is a separate link-layer resolution exchange rather than an IPv4 encapsulation layer, and DSCP marks QoS priority rather than transport protocol.',
        },
        {
          id: 'd',
          label: 'Ethernet `EtherType = 0x0800` → IPv4 `Protocol = 6` → TCP `DstPort = 443`',
          correct: true,
          explanation:
            'Correct! Each layer carries an explicit upper-layer protocol identifier: `EtherType` selects IPv4 (`0x0800`), `Protocol` (or IPv6 `Next Header`) selects TCP (`6`) vs. UDP (`17`), and the destination port + socket 5-tuple selects the receiving process.',
        },
      ],
    },
  ],
};

const whyMacIpAndPortAllExistLesson: LessonBody = {
  learningObjectives: [
    'Compare MAC addresses, IP addresses, and TCP/UDP port numbers across layer, format, namespace structure, assignment authority, scope, and mutability',
    'Prove architecturally why flat hardware MAC addresses cannot replace hierarchical IP routing and why IP addresses cannot replace Layer 2 link framing or Layer 4 ports',
    'Explain how the 5-tuple `(protocol, srcIP, srcPort, dstIP, dstPort)` lets one server IP handle tens of thousands of simultaneous client connections on port 443',
  ],
  sections: [
    {
      heading: 'Why Not Just Use One Universal Address?',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every engineer learning networking eventually asks a sharp, completely reasonable question: *"Every network card already ships with a globally unique 48-bit MAC address, every machine gets an IP address, and every socket uses a port number — why do we carry **six** addresses (`srcMAC`, `dstMAC`, `srcIP`, `dstIP`, `srcPort`, `dstPort`) on every single packet instead of just one?"*',
        },
        {
          type: 'paragraph',
          text: 'The answer is that packet delivery must solve **three fundamentally incompatible engineering problems** at three different scopes: moving bits to the next physical NIC on heterogeneous media (**MAC**), scaling global routing across billions of hosts without exploding router memory (**IP**), and multiplexing hundreds of independent processes and browser tabs inside a single operating system (**Port**). Collapsing any one of the three into another breaks either hardware independence, global routing scale, or multi-process operating systems.',
        },
      ],
    },
    {
      heading: 'Architectural Comparison: MAC vs. IP vs. Port Number',
      blocks: [
        {
          type: 'comparisonTable',
          headers: [
            'Dimension',
            'MAC Address (Layer 2)',
            'IP Address (Layer 3)',
            'Port Number (Layer 4)',
          ],
          rows: [
            [
              'Question Answered',
              '"Which NIC on **this local link** receives the frame next?"',
              '"Which **host/network globally** is the ultimate sender and receiver?"',
              '"Which **socket/process** inside that host owns this byte stream?"',
            ],
            [
              'Bit Width & Notation',
              '48-bit hex (`02:42:ac:10:01:19`)',
              '32-bit IPv4 (`203.0.113.50`) or 128-bit IPv6 (`2001:db8::50`)',
              '16-bit unsigned integer (`0–65535`, e.g., `51842 → 443`)',
            ],
            [
              'Namespace Structure',
              '**Flat** (Vendor OUI + serial, or locally administered)',
              '**Hierarchical / Topological** (Network prefix + Host bits)',
              '**Host-Local Multiplexor** (Well-known `0–1023`, Registered, Ephemeral)',
            ],
            [
              'Who Assigns It?',
              'NIC hardware vendor at manufacture or hypervisor/container runtime',
              'Network administrator, ISP, DHCP/SLAAC, or cloud VPC subnet',
              'OS kernel socket allocator (ephemeral client) or app config (`:443`)',
            ],
            [
              'Scope of Validity',
              'Single Layer 2 broadcast domain (stripped at every router)',
              'End-to-end across routed IP networks (unless rewritten by NAT)',
              'End-to-end between the two communicating OS transport stacks',
            ],
            [
              'Can It Aggregate Routes?',
              'No — two Dell laptops on opposite sides of Earth share the same OUI!',
              'Yes — thousands of hosts summarize into one `/12` (IPv4) or `/32` (IPv6) BGP prefix',
              'Not applicable — ports have zero meaning without a host IP',
            ],
          ],
        },
      ],
    },
    {
      heading: 'Why None of the Three Can Replace the Others',
      blocks: [
        {
          type: 'list',
          items: [
            '**Why MAC cannot replace IP:** Imagine trying to route the global Internet on MAC addresses. When you carry your laptop from Frankfurt to Tokyo, your burned-in Wi-Fi MAC does not change. Because MAC prefixes group devices by *manufacturer* (Apple, Intel, Mellanox) rather than *geographic/network topology*, every core router on Earth would have to store an individual `/48` entry for all ~30 billion network interfaces — and broadcast updates globally every time a phone joined Wi-Fi! Hierarchical IP prefixes let Tokyo advertise one `203.0.113.0/24` summary regardless of which NIC brands plug in.',
            '**Why IP cannot replace MAC:** First, **not every Layer 2 link uses Ethernet** — cellular LTE/5G radio bearers, point-to-point serial/PPP links, GPON optical links, and InfiniBand don’t even use 48-bit Ethernet MACs; separating L3 IP from L2 framing lets one unchanged IP packet ride across all of them. Second, when a host boots with `0.0.0.0` before DHCP assigns an IP, or when two local VMs sit on a multi-access switch, hardware NICs need a link-native address filter (`dstMAC`) to know which electrical frames to DMA into host RAM without waking the CPU on every neighbor’s traffic.',
            '**Why IP cannot replace Port Numbers (The 5-Tuple):** Suppose your workstation (`10.10.1.25`) has three browser tabs open to `203.0.113.50` plus an SSH session and a Slack WebSocket. Without Layer 4 ports, arriving IP packets labeled only `203.0.113.50 → 10.10.1.25` could never be separated between Chrome Tab 1, Chrome Tab 2, and `ssh`! By assigning each client socket a unique **ephemeral source port** (e.g., `51842`, `51843`) and targeting a service **destination port** (`443` vs. `22`), the kernel uniquely identifies every flow via its **5-tuple**: `(Protocol, SrcIP, SrcPort, DstIP, DstPort)`.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: A very common misconception is thinking a server running NGINX on `:443` "runs out of ports after 65,535 clients." Not true! The server only binds **one** listening port (`DstPort = 443`). Because the kernel demultiplexes sockets on the **full 5-tuple**, Client A (`198.51.100.10:50000 → Server:443`) and Client B (`198.51.100.99:50000 → Server:443`) are completely distinct sockets even when both clients happen to pick ephemeral port `50000`! (Conversely, an *outbound* proxy connecting from one client IP to one upstream `IP:port` *is* capped by ~64k ephemeral source ports unless given multiple source IPs.)',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Container runtimes like Docker and Kubernetes illustrate all three layers cleanly: each Pod gets its own virtual `veth` interface with a locally administered **MAC**, its own routable Pod **IP** from the CNI plugin, and its own isolated **port** namespace — which is why ten Pods on the same worker node can all listen on `:8080` without port conflicts!',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-encapsulation-and-decapsulation-4',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective:
        'Explain why MAC addresses (link-local hop), IP addresses (routable network identity), and port numbers (socket demultiplexing) are distinct and non-interchangeable',
      prompt:
        'What is the primary architectural reason global Internet routers forward packets using IP prefixes rather than 48-bit hardware MAC addresses?',
      options: [
        {
          id: 'a',
          label: 'MAC addresses are flat vendor-assigned IDs rather than topological prefixes, preventing route aggregation',
          correct: true,
          explanation:
            'Correct! Because MAC OUIs identify the hardware vendor rather than network location, global routers could never summarize millions of endpoints behind compact prefixes like `/24` or `/48`.',
        },
        {
          id: 'b',
          label: '48-bit MAC addresses lack sufficient address space for global hosts, whereas 32-bit IPv4 provides more unique IDs',
          correct: false,
          explanation:
            '48 bits (2^48 ≈ 281 trillion) is actually 65,536× larger than 32-bit IPv4 (2^32 ≈ 4.3 billion)! Address space size is not why MACs cannot be routed globally.',
        },
        {
          id: 'c',
          label: 'Layer 2 switches rewrite MAC addresses on every hop while Layer 3 routers preserve original NIC MACs end-to-end',
          correct: false,
          explanation:
            'This is inverted: Layer 2 switches preserve MAC addresses across a LAN, whereas Layer 3 routers strip and rewrite MAC addresses at every subnet boundary.',
        },
        {
          id: 'd',
          label: 'Ethernet MAC framing restricts payloads to connectionless datagrams and lacks an EtherType identifier for TCP/IP',
          correct: false,
          explanation:
            'Ethernet frames carry EtherType (`0x0800` for IPv4, `0x86DD` for IPv6) and are completely agnostic to TCP, UDP, ICMP, or any other IP payload.',
        },
      ],
    },
    {
      id: 'net-kc-encapsulation-and-decapsulation-5',
      type: 'scenario',
      difficulty: 'advanced',
      learningObjective:
        'Explain why MAC addresses (link-local hop), IP addresses (routable network identity), and port numbers (socket demultiplexing) are distinct and non-interchangeable',
      prompt:
        'A production HTTPS load balancer has a single public IP (`203.0.113.50`) listening on TCP port `443`. Can it simultaneously maintain `200,000` concurrent active TCP connections from `200,000` distinct public client IPs even though TCP port numbers are only 16 bits (`0–65535`)?',
      options: [
        {
          id: 'a',
          label: 'No — TCP’s 16-bit port field caps any single server IP at 65,535 simultaneous open sockets across all clients',
          correct: false,
          explanation:
            '65,535 is the range of a single 16-bit port field, not the number of unique 5-tuples across distinct remote client IPs.',
        },
        {
          id: 'b',
          label: 'Yes, because after the 3-way handshake the server kernel moves each client onto an unused local ephemeral port',
          correct: false,
          explanation:
            'TCP/HTTPS never moves established connections off port `443`; every packet across all 200,000 connections keeps targeting `dstPort = 443`.',
        },
        {
          id: 'c',
          label: 'Yes — sockets key on the 5-tuple `(TCP, srcIP, srcPort, dstIP, dstPort)`, so distinct client `srcIP`s stay unique',
          correct: true,
          explanation:
            'Correct! Because `srcIP` differs across those 200,000 clients, their 5-tuples never collide on `203.0.113.50:443` (bounded only by RAM and file-descriptor limits). Ephemeral port exhaustion only hits when all four other tuple elements `(TCP, srcIP, dstIP, dstPort)` are identical.',
        },
        {
          id: 'd',
          label: 'No — TLS 1.3 requires one exclusive listening port per active client session to keep AEAD encryption keys isolated',
          correct: false,
          explanation:
            'All HTTPS clients connect to the exact same listening port `:443`, while TLS 1.3 isolates per-socket AEAD keys inside each connection’s user-space state.',
        },
      ],
    },
    {
      id: 'net-kc-encapsulation-and-decapsulation-6',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective:
        'Explain why MAC addresses (link-local hop), IP addresses (routable network identity), and port numbers (socket demultiplexing) are distinct and non-interchangeable',
      prompt:
        'Why do Ethernet frames place the 4-byte Frame Check Sequence (FCS) CRC-32 in a **trailer** at the end of the frame rather than inside the 14-byte header at the front?',
      options: [
        {
          id: 'a',
          label: 'Because Layer 3 routers strip Ethernet headers at each hop while preserving the original FCS trailer end-to-end',
          correct: false,
          explanation:
            'Routers verify and strip both the Ethernet header and the FCS trailer on ingress, then compute a brand-new FCS for the egress link.',
        },
        {
          id: 'b',
          label: 'So NIC hardware can compute CRC-32 while streaming bytes onto the wire and append it last without buffering',
          correct: true,
          explanation:
            'Correct! Putting the CRC-32 at the end allows cut-through/streaming hardware calculation in one pass over the preceding bytes without storing the entire frame first to backfill a header field.',
        },
        {
          id: 'c',
          label: 'Because CRC-32 validates only the Layer 4 TCP/UDP payload bytes and skips the preceding Ethernet MAC header',
          correct: false,
          explanation:
            'The Ethernet FCS covers the entire frame from Destination MAC through the end of the payload.',
        },
        {
          id: 'd',
          label: 'Because IEEE 802.3 hardware strips trailers only after the kernel IP stack delivers data to user space',
          correct: false,
          explanation:
            'NIC hardware validates and strips valid FCS trailers at Layer 2 before passing frames to the OS kernel (unless capture flags like `ethtool -K eth0 rx-fcs on` are enabled).',
        },
      ],
    },
  ],
};

const encapsulationInspectorLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '20 min',
  description:
    'Step down the sender stack (`L7 → L1`), across a Layer 3 router hop (`MTU` & `DF` gate), and up the receiver stack (`L1 → L7`) while inspecting live protocol headers, byte overhead, router MAC/TTL mutations, and Path MTU Discovery drops.',
  learningObjectives: [
    'Compare protocol byte overhead across HTTPS (TLS 1.3 + TCP), plaintext HTTP (TCP), and DNS (UDP) in both OSI 7-layer and TCP/IP 4-layer views',
    'Verify which header fields Router R1 mutates (`srcMAC`, `dstMAC`, `TTL`, IPv4 checksum, `FCS`) versus preserves (`srcIP`, `dstIP`, TCP/UDP ports, payload)',
    'Trigger an `ICMP Type 3 Code 4 (Fragmentation Needed)` drop on a `1,400 B` VPN tunnel MTU with `DF=1`, compare it with `DF=0` IPv4 router fragmentation, and resolve the MTU mismatch for clean end-to-end delivery',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'osi-seven-layers-deep-dive',
      label: 'The Seven OSI Layers: Deep Dive',
      description: 'Understand Layer 1–7 responsibilities and Protocol Data Units (PDUs).',
    },
    {
      type: 'concept',
      id: 'routers-forwarding-and-hop-by-hop-delivery',
      label: 'Routers, Forwarding, and Hop-by-Hop Delivery',
      description: 'Understand hop-by-hop Layer 2 header rewriting and IPv4 TTL decrement.',
    },
  ],
  content: {
    simulationId: 'net-sim-encapsulation-inspector',
    parameters: [],
    instructions: [
      {
        id: 'step-compare-protocols-and-models',
        label: '1. Inspect downward encapsulation across HTTPS, HTTP, and DNS',
        description:
          'Toggle "Layer Model View" between OSI (7 layers) and TCP/IP (4 layers), and compare "HTTPS (TLS 1.3 over TCP/443)" against "DNS Query (UDP/53)" across Steps 1–4 to watch how Data becomes a Segment/Datagram, Packet, and Frame + FCS.',
      },
      {
        id: 'step-trigger-pmtud-and-fragmentation',
        label: '2. Test a 1,400 B VPN tunnel MTU with DF=1 vs. DF=0',
        description:
          'Set Application Payload to 1400 B and Router Egress Link MTU to "1400 B (VPN / Overlay Tunnel)" with "IPv4 Don’t Fragment (DF=1)" enabled, then step to Stage 5 to trigger an ICMP Fragmentation Needed drop (1462 B > 1400 B). Uncheck DF=1 to contrast legacy router fragmentation.',
      },
      {
        id: 'step-complete-clean-delivery',
        label: '3. Complete end-to-end encapsulation & decapsulation within Path MTU',
        description:
          'Adjust Application Payload (e.g., ≤ 1,338 B on a 1,400 B tunnel, or use 1,500 B / 9,000 B Link MTU) and advance all the way to Step 7 (Receiver Application Delivery) so the packet crosses Router R1 with end-to-end IPs/ports intact and delivers cleanly to the destination socket.',
      },
    ],
    validationRules: [
      {
        id: 'router-hop-identity-invariants',
        label: 'Router hop invariant verified: Router R1 rewrites L2 srcMAC/dstMAC & decrements TTL while preserving end-to-end srcIP, dstIP, and L4 ports',
        check: isRouterIdentityInvariantMet,
      },
      {
        id: 'mtu-constraint-satisfied',
        label: 'Path MTU check evaluated: packet crosses Router R1 without an unhandled MTU drop',
        check: (state) => isMtuCheckExplicit(state) && isEncapsulationDelivered(state),
      },
      {
        id: 'end-to-end-socket-delivery',
        label: 'Full stack decapsulation completed: destination server verifies headers and delivers payload bytes to Layer 7',
        check: isEncapsulationDelivered,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-encapsulation-and-decapsulation': encapsulationAndDecapsulationLesson,
    'net-why-mac-ip-and-port-all-exist': whyMacIpAndPortAllExistLesson,
  },
  labs: {
    'net-sim-encapsulation-inspector': encapsulationInspectorLab,
  },
  simulations: {
    'net-sim-encapsulation-inspector': bindSimulation(
      encapsulationInspectorSimulation,
      renderEncapsulationInspectorState,
    ),
  },
};

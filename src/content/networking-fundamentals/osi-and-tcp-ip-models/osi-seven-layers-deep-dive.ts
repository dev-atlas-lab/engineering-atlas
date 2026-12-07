import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const lowerLayersScene: SceneDefinition = {
  id: 'net-scene-osi-lower-layers-l1-l3',
  type: 'topology',
  title: 'Layers 1–3 in Action: Physical Signaling, L2 Switch Domains, and L3 Router Hops',
  description:
    'Layer 1 carries raw bits over physical links, Layer 2 switches frames by MAC within each broadcast domain, and Layer 3 routes IP packets between distinct subnets.',
  nodes: [
    {
      id: 'host-a',
      type: 'host',
      label: 'Client Host (10.1.0.12)',
      position: { x: 60, y: 180 },
      data: { L1: '10GBASE-T NIC PHY', L2: 'MAC 02:42:0a:01:00:0c', L3: 'IP 10.1.0.12/24' },
      status: 'active',
    },
    {
      id: 'l2-sw',
      type: 'network',
      label: 'L2 Access Switch (VLAN 10)',
      position: { x: 240, y: 180 },
      data: { Inspects: 'L2 DstMAC + 802.1Q VLAN', PDU: 'Frame', TouchesIP: 'No' },
      status: 'active',
    },
    {
      id: 'l3-rtr',
      type: 'gateway',
      label: 'L3 Edge Router',
      position: { x: 430, y: 180 },
      data: { Inspects: 'L3 DstIP via FIB + Decrements TTL', PDU: 'Packet', RewritesL2: 'Yes' },
      status: 'active',
    },
    {
      id: 'srv-b',
      type: 'server',
      label: 'Web Server (198.51.100.20)',
      position: { x: 620, y: 180 },
      data: { L1: '25GBASE-SR Fiber SFP28', L2: 'MAC 02:42:c6:33:64:14', L3: 'IP 198.51.100.20/24' },
      status: 'active',
    },
  ],
  edges: [
    { id: 'ha-sw', source: 'host-a', target: 'l2-sw', edgeType: 'network', label: 'L1 Copper Bits · L2 Frame', flow: 'allow' },
    { id: 'sw-rtr', source: 'l2-sw', target: 'l3-rtr', edgeType: 'network', label: 'Same L2 Frame switched to Gateway MAC', flow: 'allow' },
    { id: 'rtr-srv', source: 'l3-rtr', target: 'srv-b', edgeType: 'data', label: 'L1 Fiber Laser · New L2 Frame · Same L3 Packet (TTL-1)', flow: 'allow' },
  ],
  boundaries: [
    { id: 'bcast-1', label: 'LAN Broadcast Domain A (10.1.0.0/24)', kind: 'network', nodeIds: ['host-a', 'l2-sw'] },
    { id: 'bcast-2', label: 'Server Subnet B (198.51.100.0/24)', kind: 'network', nodeIds: ['srv-b'] },
  ],
  states: [
    {
      id: 'l1-bits',
      label: 'Layer 1 — Physical bit signaling',
      description:
        'Copper PHYs (10GBASE-T) and optical transceivers (25GBASE-SR) convert serialized bits into electrical voltages and 850nm laser pulses on each point-to-point cable.',
      edgeOverrides: {
        'ha-sw': { animated: true },
        'sw-rtr': { animated: true },
        'rtr-srv': { animated: true },
      },
    },
    {
      id: 'l2-switching',
      label: 'Layer 2 — Local frame switching',
      description:
        'Inside LAN A, the L2 switch reads only the destination MAC address (the router’s LAN MAC) in its CAM table and forwards the frame without touching the IP header.',
      nodeOverrides: { 'l2-sw': { status: 'active' } },
      edgeOverrides: { 'ha-sw': { animated: true }, 'sw-rtr': { animated: true } },
    },
    {
      id: 'l3-routing',
      label: 'Layer 3 — Inter-subnet IP routing',
      description:
        'The L3 router terminates LAN A’s broadcast domain, strips the incoming Ethernet frame, matches 198.51.100.20/24 in its routing table, decrements TTL, and emits a brand-new L2 frame onto Subnet B.',
      nodeOverrides: { 'l3-rtr': { status: 'active' }, 'srv-b': { status: 'active' } },
      edgeOverrides: { 'rtr-srv': { animated: true } },
    },
  ],
};

const upperLayersScene: SceneDefinition = {
  id: 'net-scene-osi-upper-layers-l4-l7',
  type: 'sequence',
  title: 'Layers 4–7 Inside an HTTPS Exchange',
  description:
    'Layer 4 multiplexes and sequences segments by port, Layer 5 manages session state, Layer 6 encrypts and encodes bytes via TLS/JSON, and Layer 7 executes HTTP semantics.',
  nodes: [
    { id: 'l4', type: 'network', label: 'L4 Transport (TCP)', position: { x: 0, y: 0 }, data: { PDU: 'Segment / Datagram' } },
    { id: 'l5', type: 'policy', label: 'L5 Session', position: { x: 0, y: 0 }, data: { PDU: 'Data' } },
    { id: 'l6', type: 'key', label: 'L6 Presentation (TLS/Encoding)', position: { x: 0, y: 0 }, data: { PDU: 'Data' } },
    { id: 'l7', type: 'server', label: 'L7 Application (HTTP)', position: { x: 0, y: 0 }, data: { PDU: 'Data' } },
  ],
  edges: [
    { id: 'e1', source: 'l4', target: 'l5', edgeType: 'data', label: '1. Ordered byte stream on :443', flow: 'allow' },
    { id: 'e2', source: 'l5', target: 'l6', edgeType: 'data', label: '2. Bind TLS session / stream state', flow: 'allow' },
    { id: 'e3', source: 'l6', target: 'l7', edgeType: 'request', label: '3. Decrypt AEAD + decode UTF-8/JSON', flow: 'allow' },
    { id: 'e4', source: 'l7', target: 'l6', edgeType: 'response', label: '4. 200 OK JSON serialized + encrypted', flow: 'allow' },
  ],
  states: [
    {
      id: 'init',
      label: 'Upper-layer pipeline overview',
      description:
        'Once Layer 3 delivers packets to the destination host IP, Layers 4 through 7 turn unordered network packets into a reliable, authenticated, structured HTTP API call.',
    },
    {
      id: 'step-1',
      label: '1. L4 demultiplexes to port 443',
      description:
        'The OS kernel TCP stack reorders segments by sequence number, acknowledges receipt, and delivers an ordered byte stream to the process bound to port 443.',
      nodeOverrides: { l4: { status: 'active' }, l5: { status: 'active' } },
      edgeOverrides: { e1: { animated: true, flow: 'allow' } },
    },
    {
      id: 'step-2',
      label: '2. L5 tracks session & stream context',
      description:
        'Session logic associates incoming bytes with an active TLS session ticket, keep-alive connection lifecycle, or multiplexed HTTP/2 stream identifier.',
      nodeOverrides: { l5: { status: 'active' }, l6: { status: 'active' } },
      edgeOverrides: { e2: { animated: true, flow: 'allow' } },
    },
    {
      id: 'step-3',
      label: '3. L6 verifies AEAD tag & decodes representation',
      description:
        'TLS 1.3 verifies the 16-byte authentication tag, decrypts the ciphertext, decompresses gzip/Brotli if negotiated, and hands UTF-8 JSON bytes to the HTTP handler.',
      nodeOverrides: { l6: { status: 'active' }, l7: { status: 'active' } },
      edgeOverrides: { e3: { animated: true, flow: 'allow' } },
    },
    {
      id: 'step-4',
      label: '4. L7 executes HTTP verb & returns response',
      description:
        'The HTTP router evaluates `GET /v1/orders`, checks authorization, serializes the 200 OK JSON payload, and hands it back down through TLS and TCP.',
      nodeOverrides: { l7: { status: 'active' }, l6: { status: 'active' } },
      edgeOverrides: { e4: { animated: true, flow: 'allow' } },
    },
  ],
};

const lowerLayersLesson: LessonBody = {
  learningObjectives: [
    'Examine Layer 1 (Physical), Layer 2 (Data Link), and Layer 3 (Network) across all eight engineering dimensions: responsibility, problem solved, PDU, protocols, devices, role in an HTTP request, failure modes, and troubleshooting',
    'Contrast link-local MAC frame forwarding at Layer 2 with global longest-prefix IP packet routing at Layer 3',
    'Select exact Linux and network diagnostic commands (`ethtool`, `ip link`, `ip neigh`, `bridge fdb`, `ip route`, `ping`, `traceroute`) for L1–L3 incidents',
  ],
  sections: [
    {
      heading: 'Layer 1 — Physical Layer (PDU: Bits / Symbols)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Layer 1 is where abstract binary digits (`0` and `1`) meet physical laws of electromagnetism and optics. It has zero awareness of MAC addresses, IP addresses, packets, or frame boundaries — only voltage levels, light wavelengths, radio frequencies, clock recovery, and physical connectors.',
        },
        {
          type: 'list',
          items: [
            '**1. Primary responsibility:** Modulate digital bits into physical signals (electrical voltage, laser light pulses, or RF waves) at the transmitter and recover bits via clock/data recovery at the receiver.',
            '**2. Problem solved:** Enables raw bit transmission across real-world copper cables, glass optical fibers, and shared wireless airwaves despite attenuation and thermal noise.',
            '**3. Protocol Data Unit (PDU):** **Bits** (encoded on the medium as physical symbols, such as PAM4 or QAM constellations).',
            '**4. Protocols & technologies:** IEEE 802.3 physical PHYs (`1000BASE-T`, `10GBASE-T`, `25GBASE-SR`, `100GBASE-LR4`), Wi-Fi OFDM/OFDMA radio PHYs, DWDM optics, RS-232, PCIe SerDes.',
            '**5. Devices & components:** Cat6/Cat6A twisted-pair cables, single-mode/multimode fiber patch cords, SFP28/QSFP-DD optical transceivers, NIC PHY chips, passive patch panels, optical amplifiers/repeaters.',
            '**6. Concrete role in a real HTTP request:** Converts the fully encapsulated Ethernet frame carrying your HTTP GET packet into 850nm laser pulses over a top-of-rack fiber jumper (or 5 GHz Wi-Fi radio symbols from your laptop antenna to the access point).',
            '**7. Common failure scenarios:** Unplugged or pinched patch cable, dirty or failing SFP optical transceiver (low Rx optical power), single-mode transceiver plugged into multimode fiber, auto-negotiation speed/duplex mismatch, severe Wi-Fi RF interference.',
            '**8. How an engineer troubleshoots it:** Check physical link carrier (`ip -s link show eth0` looking for `NO-CARRIER`), inspect PHY speed/duplex and optical DOM light levels (`ethtool eth0` and `ethtool -m eth0`), watch rising CRC/symbol error counters, or test fiber continuity with an optical power meter.',
          ],
        },
      ],
    },
    {
      heading: 'Layer 2 — Data Link Layer (PDU: Frame)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Once Layer 1 can move raw bits between two directly connected interfaces, Layer 2 organizes that bit stream into discrete **Frames**, identifies NICs on the same local link via 48-bit **MAC addresses**, arbitrates access to shared media, isolates broadcast domains with **VLANs**, and detects link bit corruption using a trailing **Frame Check Sequence (FCS)**.',
        },
        {
          type: 'list',
          items: [
            '**1. Primary responsibility:** Hop-by-hop frame delivery between directly reachable nodes on the same local network segment (broadcast domain), media access control, VLAN segmentation, and single-link bit-error detection.',
            '**2. Problem solved:** Turns a raw, error-prone stream of bits into delineated frames addressed to a specific neighboring NIC (such as your default gateway) without every station talking over one another.',
            '**3. Protocol Data Unit (PDU):** **Frame** (e.g., 14-byte Ethernet II header + payload + 4-byte CRC-32 FCS trailer; +4 bytes when 802.1Q VLAN-tagged).',
            '**4. Protocols & technologies:** IEEE 802.3 Ethernet II, IEEE 802.11 Wi-Fi MAC, IEEE 802.1Q VLAN tagging, STP/RSTP (Spanning Tree), LACP (802.3ad link aggregation), LLDP, PPP; assisted by ARP (`0x0806`) at the L2/L3 boundary.',
            '**5. Devices & components:** Layer 2 Ethernet switches (CAM/MAC address tables), Linux software bridges (`br0`, `cni0`), virtual Ethernet pairs (`veth`), NIC DMA ring buffers and MAC controllers, Wi-Fi access points.',
            '**6. Concrete role in a real HTTP request:** Wraps the outbound IPv4 packet in an Ethernet frame whose `SrcMAC` is your client NIC and whose `DstMAC` is your **local default gateway router** (learned via ARP), switching it across local VLAN ports to the router’s ingress interface.',
            '**7. Common failure scenarios:** Native/trunk VLAN ID mismatch between switch port and host, ARP cache poisoning or `INCOMPLETE` ARP (wrong subnet mask or dead gateway), L2 bridging loop (broadcast storm when STP is disabled), MAC table exhaustion, or MTU/jumbo-frame mismatch dropping frames at the switch.',
            '**8. How an engineer troubleshoots it:** Inspect neighbor/ARP state (`ip neigh show`), verify interface VLANs and RX frame/CRC drops (`ip -d -s link`), capture raw L2 headers (`tcpdump -ni eth0 -e arp or icmp`), inspect switch MAC/VLAN tables (`bridge fdb show`), and verify LLDP neighbor port cabling (`lldpctl`).',
          ],
        },
      ],
    },
    {
      heading: 'Layer 3 — Network Layer (PDU: Packet)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Layer 2 does not scale globally: flat MAC addresses have no topological hierarchy, and broadcast traffic would melt the planet if billions of devices shared one Ethernet LAN. **Layer 3** introduces hierarchical, routable **IP addresses** (`IPv4` and `IPv6`) so independent networks ("autonomous systems" and subnets) can interconnect into an internetwork.',
        },
        {
          type: 'list',
          items: [
            '**1. Primary responsibility:** End-to-end logical host addressing, subnet boundary calculation, longest-prefix route selection across heterogeneous networks, and loop mitigation via TTL / Hop Limit.',
            '**2. Problem solved:** Delivers packets across dozens of separate L2 networks worldwide without requiring the sender to know the physical topology or remote MAC addresses beyond its first-hop gateway.',
            '**3. Protocol Data Unit (PDU):** **Packet** (20-byte standard IPv4 header or fixed 40-byte IPv6 header + upper-layer payload).',
            '**4. Protocols & technologies:** IPv4, IPv6, ICMP / ICMPv6 (control/error signaling & Path MTU Discovery), BGP (inter-domain routing), OSPF / IS-IS (intra-domain routing), IPsec (ESP/AH network-layer encryption).',
            '**5. Devices & components:** Hardware routers (FIB/RIB tables in TCAM/ASICs), Layer 3 Top-of-Rack switches, Linux kernel IP forwarding stack, cloud VPC route tables, transit gateways, stateless packet-filter ACLs.',
            '**6. Concrete role in a real HTTP request:** Stamps `SrcIP` (client) and `DstIP` (API server) onto the packet; at every router hop along the Internet path, Layer 3 performs longest-prefix match on `DstIP`, decrements `TTL` by 1, and selects the next-hop egress interface.',
            '**7. Common failure scenarios:** Missing route or asymmetric routing black hole (cloud VPC subnet missing NAT/IGW route), overlapping CIDR blocks across VPC peering, expired TTL (`Time Exceeded`) from a routing loop, or Path MTU black hole when a firewall blocks `ICMP Fragmentation Needed`.',
            '**8. How an engineer troubleshoots it:** Query kernel route selection (`ip route get 198.51.100.20`), test L3 reachability and PMTUD (`ping -c 3 -M do -s 1472 198.51.100.20`), map hop-by-hop path and packet loss (`mtr -n` or `traceroute -n`), and audit cloud VPC route tables / NACL rules.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: In AWS VPC and Azure Virtual Network, you never configure physical L1 cables or L2 Spanning Tree — the cloud SDN fabric abstracts L1/L2 completely and exposes Layer 3 constructs directly: VPC/VNet CIDRs, Subnet route tables, Internet Gateways, Transit Gateways, and BGP route propagation.',
        },
      ],
    },
  ],
  visualization: lowerLayersScene,
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-matching-osi-layers',
      title: 'Match Protocols, Devices, and PDUs to OSI Layers',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-osi-seven-layers-deep-dive-1',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective:
        'Contrast Layer 2 switch frame forwarding with Layer 3 router packet forwarding',
      prompt:
        'A client at `10.1.0.12` sends an HTTPS request to a remote server at `198.51.100.20` through a local L2 access switch and an L3 default gateway router. What destination address is written in the Ethernet II frame header leaving the client NIC?',
      options: [
        {
          id: 'a',
          label: 'The remote web server MAC address for `198.51.100.20`, learned by sending an ARP broadcast through the router',
          correct: false,
          explanation:
            'ARP broadcasts stay confined to the local Layer 2 broadcast domain and never cross Layer 3 routers; the client neither knows nor needs the remote server’s hardware MAC address.',
        },
        {
          id: 'b',
          label: 'The MAC address of the L2 access switch port, because L2 switches terminate and rewrite every frame’s MAC header',
          correct: false,
          explanation:
            'Transparent Layer 2 switches forward frames by CAM-table lookup without rewriting source or destination MAC addresses; only Layer 3 routers strip and rewrite L2 frame headers.',
        },
        {
          id: 'c',
          label: 'The MAC address of the local L3 gateway router interface, while the IP header holds `198.51.100.20`',
          correct: true,
          explanation:
            'Correct. Layer 2 MAC addresses target the immediate next hop on the local subnet (the L3 default gateway router), while the Layer 3 IPv4 destination address stays set to the final remote server (`198.51.100.20`).',
        },
        {
          id: 'd',
          label: 'The Layer 2 broadcast MAC (`ff:ff:ff:ff:ff:ff`), instructing the access switch to flood the frame toward any router',
          correct: false,
          explanation:
            'Only discovery protocols like ARP or DHCP use the broadcast MAC; normal unicast HTTPS traffic addresses the specific gateway MAC resolved via ARP.',
        },
      ],
    },
    {
      id: 'net-kc-osi-seven-layers-deep-dive-2',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Distinguish Layer 1 physical faults from Layer 2 and Layer 3 configuration faults',
      prompt:
        'On a bare-metal Linux node, `ip link show eth0` reports `<NO-CARRIER,BROADCAST,MULTICAST,UP> state DOWN`, and `ethtool -m eth0` shows `Laser rx power: -40.0 dBm (alarm: low)`. Which OSI layer is failing?',
      options: [
        {
          id: 'a',
          label: 'Layer 2 (Data Link) — an 802.1Q VLAN tag mismatch or STP-blocked switch port dropped Ethernet frames',
          correct: false,
          explanation:
            'VLAN mismatches or STP blocks occur at Layer 2 when the physical carrier is already `LOWER_UP`; they do not extinguish incoming laser power (`-40 dBm`).',
        },
        {
          id: 'b',
          label: 'Layer 1 (Physical) — no optical light signal is reaching the SFP receiver (cut fiber or dead optics)',
          correct: true,
          explanation:
            'Correct. `NO-CARRIER` combined with `-40 dBm` optical receive power proves no light is arriving on the physical fiber medium — a textbook Layer 1 fault (unplugged/broken patch fiber, dirty connector, or failed peer SFP).',
        },
        {
          id: 'c',
          label: 'Layer 3 (Network) — the default gateway route is missing or ICMP unreachable dropped outbound packets',
          correct: false,
          explanation:
            'A missing route causes `Network is unreachable` at Layer 3 (and ICMP operates at Layer 3), never `NO-CARRIER` or `-40 dBm` optical loss on the physical transceiver.',
        },
        {
          id: 'd',
          label: 'Layer 4 (Transport) — a stateful firewall rule dropping TCP ports forced the kernel NIC driver down',
          correct: false,
          explanation:
            'Stateful firewalls filter Layer 3/4 headers in kernel memory and never turn off physical optical receive power or Layer 1 link carrier.',
        },
      ],
    },
  ],
};

const upperLayersLesson: LessonBody = {
  learningObjectives: [
    'Examine Layer 4 (Transport), Layer 5 (Session), Layer 6 (Presentation), and Layer 7 (Application) across all eight mandatory dimensions: responsibility, problem solved, PDU, protocols, devices/components, role in an HTTP request, failure modes, and troubleshooting',
    'Explain how POSIX operating systems implement Layer 4 in the kernel and fold Layers 5–7 into user-space libraries and application binaries',
    'Evaluate the practical limitations of the 7-layer OSI model for modern cloud overlays, TLS, and QUIC/HTTP/3',
  ],
  sections: [
    {
      heading: 'Layer 4 — Transport Layer (PDU: Segment for TCP / Datagram for UDP)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Layer 3 only gets packets from **one machine to another machine** on a best-effort basis — packets can arrive out of order, duplicated, or dropped silently at congested router queues, and IP alone cannot tell whether an arriving packet belongs to Nginx, PostgreSQL, or an SSH daemon on that server. **Layer 4** bridges host-to-host delivery into **process-to-process communication**.',
        },
        {
          type: 'list',
          items: [
            '**1. Primary responsibility:** Multiplexing/demultiplexing via 16-bit source and destination **port numbers** (`0–65535`), plus (in TCP/QUIC) connection state, byte-stream ordering, retransmission of lost data, receiver flow control, and network congestion control.',
            '**2. Problem solved:** Allows hundreds of concurrent applications on one IP address to share the network safely, and gives applications reliable ordered streams (TCP) or low-overhead message delivery (UDP) over an unreliable IP network.',
            '**3. Protocol Data Unit (PDU):** **Segment** (TCP) or **Datagram** (UDP).',
            '**4. Protocols & technologies:** TCP (connection-oriented, reliable), UDP (connectionless, minimal 8-byte header), QUIC (reliable multiplexed transport over UDP), SCTP.',
            '**5. Devices & components:** OS kernel socket buffers and TCP/UDP state machines, stateful firewalls (`conntrack`, AWS Security Groups, Azure NSGs), Layer 4 load balancers (AWS NLB, HAProxy TCP mode, Kubernetes `kube-proxy` iptables/IPVS/eBPF).',
            '**6. Concrete role in a real HTTP request:** Opens a 3-way TCP handshake from an ephemeral client port (e.g. `52410`) to server port `443`, slices large responses into MSS-sized segments (`1460 B`), retransmits dropped segments, and paces send rate via CUBIC/BBR congestion control.',
            '**7. Common failure scenarios:** `Connection refused` (`TCP RST` because no process is listening on target port), `Operation timed out` (stateful firewall silently dropping `TCP SYN`), ephemeral port or `conntrack` table exhaustion under SNAT load, TCP zero-window stalls when a slow app stops reading its socket.',
            '**8. How an engineer troubleshoots it:** List listening and active sockets (`ss -tulnp` and `ss -ti` for RTT/retransmits/cwnd), probe L4 port reachability (`nc -vz host 443`), inspect `tcpdump -ni any "tcp port 443"` for `SYN` drops vs `RST` replies vs retransmissions, and audit Security Group / firewall rules.',
          ],
        },
      ],
    },
    {
      heading: 'Layer 5 (Session) & Layer 6 (Presentation) — PDU: Data',
      blocks: [
        {
          type: 'paragraph',
          text: 'In modern TCP/IP operating systems, there are no standalone kernel drivers for Layer 5 or Layer 6 — their responsibilities live inside **user-space libraries** (such as OpenSSL, BoringSSL, Rustls, gRPC, or Protobuf) linked directly into your application. Even so, understanding their distinct jobs clarifies subtle production bugs:',
        },
        {
          type: 'list',
          items: [
            '**Layer 5 — Session Layer (PDU: Data):**\n  • *1. Primary responsibility:* Establish, checkpoint, resume, and cleanly tear down logical dialogues or multiplexed streams across one or more transport connections.\n  • *2. Problem solved:* Keeps stateful application conversations alive or resumable without repeating full authentication/handshakes on every exchange.\n  • *3. PDU:* **Data**.\n  • *4. Protocols & technologies:* TLS 1.3 Session Tickets / PSK resumption (0-RTT/1-RTT), HTTP/2 & gRPC stream IDs, WebSocket subprotocol sessions, SMB/NetBIOS, RPC sessions.\n  • *5. Devices & components:* TLS session caches (Redis/shared ticket keys on L7 proxies), sticky-session load balancers, gRPC/WebSocket connection managers.\n  • *6. Concrete role in an HTTP request:* Resumes a prior TLS session via a Pre-Shared Key ticket and assigns stream ID `1` or `3` on a persistent HTTP/2 connection.\n  • *7. Common failure scenarios:* Unsynchronized TLS session-ticket encryption keys across load-balanced servers, idle load-balancer timeout severing long-lived WebSocket/gRPC streams without keep-alive pings, HTTP/2 `GOAWAY` stream-limit exhaustion.\n  • *8. Troubleshooting:* Inspect TLS resumption (`openssl s_client -reconnect`), trace HTTP/2 frame `SETTINGS`/`PING`/`GOAWAY` logs (`curl -v --http2`), and align proxy idle timeouts with keep-alive intervals.',
            '**Layer 6 — Presentation Layer (PDU: Data):**\n  • *1. Primary responsibility:* Translate data between internal memory structures and canonical wire representations — **serialization, character encoding, compression, and cryptographic encryption/authentication**.\n  • *2. Problem solved:* Ensures two systems with different CPU architectures, programming languages (Go vs. Python vs. Rust), and memory layouts interpret bytes identically while keeping wire contents confidential and tamper-evident.\n  • *3. PDU:* **Data** (e.g., TLS 1.3 encrypted records, serialized Protobuf messages).\n  • *4. Protocols & technologies:* TLS 1.3 record-layer encryption (`AES-GCM`, `ChaCha20-Poly1305`), X.509 ASN.1/DER certificates, UTF-8, JSON, Protocol Buffers, MessagePack, gzip, Brotli, zstd.\n  • *5. Devices & components:* TLS-terminating reverse proxies/ingresses (Envoy, Nginx, Cloudflare, AWS ALB), Hardware Security Modules (HSMs), serialization/compression codecs.\n  • *6. Concrete role in an HTTP request:* Verifies the server’s X.509 certificate chain + SNI, encrypts outbound HTTP request bytes into AEAD TLS records, and decodes the `gzip`-compressed `UTF-8` JSON response body.\n  • *7. Common failure scenarios:* Expired X.509 leaf certificate, missing intermediate CA in chain (works in desktop browsers via AIA fetching, fails in `curl`/Go/Java microservices!), SNI hostname mismatch, cipher/TLS-version incompatibility, Mojibake (`UTF-8` vs `ISO-8859-1`), or Protobuf schema wire-type mismatch.\n  • *8. Troubleshooting:* Inspect full cert chain and SNI (`openssl s_client -connect host:443 -servername host -showcerts`), check `Content-Encoding` / `Content-Type` headers (`curl -v --compressed`), and validate JSON/Protobuf payloads.',
          ],
        },
      ],
    },
    {
      heading: 'Layer 7 — Application Layer (PDU: Data) & Model Limitations',
      blocks: [
        {
          type: 'list',
          items: [
            '**1. Primary responsibility:** Define domain-specific request/response verbs, resource identifiers (URIs), headers, caching directives, authentication headers, and status codes directly consumed by application software.',
            '**2. Problem solved:** Gives distributed software a shared semantic contract — e.g., what `GET /v1/orders`, `Cache-Control: max-age=60`, or `429 Too Many Requests` means — independent of the underlying transport.',
            '**3. Protocol Data Unit (PDU):** **Data** (or Application Message).',
            '**4. Protocols & technologies:** HTTP/1.1, HTTP/2, HTTP/3, DNS, DHCP, SSH, SMTP/IMAP, BGP (uses TCP/179 as transport!), NTP, MQTT.',
            '**5. Devices & components:** Application servers, API Gateways, Layer 7 Load Balancers / Ingress controllers (Envoy, Nginx, AWS ALB, Azure Application Gateway), Web Application Firewalls (WAF), CDN edge caches, DNS resolvers.',
            '**6. Concrete role in a real HTTP request:** Formats `GET /v1/orders HTTP/1.1` with `Host`, `Accept`, and `Authorization` headers on the client; routes the path, queries business logic, and returns `200 OK` (or `404`/`503`) on the server.',
            '**7. Common failure scenarios:** `HTTP 502 Bad Gateway` / `504 Gateway Timeout` from upstream saturation, `HTTP 401/403` invalid OAuth JWT, `HTTP 429` rate limiting, DNS `NXDOMAIN` or stale TTL after failover, CORS preflight misconfiguration.',
            '**8. How an engineer troubleshoots it:** Inspect full request/response headers and timing breakdown (`curl -v -w "dns:%{time_namelookup} tcp:%{time_connect} tls:%{time_appconnect} ttfb:%{time_starttransfer}\\n"`), check DNS answers (`dig +trace`), and correlate L7 access logs and distributed trace IDs.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Notice that "Layer 7 Application" means **network application protocols** (`HTTP`, `DNS`, `SMTP`), NOT your React UI or billing domain logic! Chrome and `curl` are user programs that *speak* Layer 7 protocols.',
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer — Limitations of the 7-Layer OSI Model: Do not force modern cloud protocols into a single box when they intentionally cross layers. BGP routes L3 networks yet runs over TCP port 179 (L4); QUIC fuses L4 transport + L6 TLS 1.3 inside UDP datagrams; and Kubernetes VXLAN/WireGuard tunnels wrap an entire L2–L7 pod packet inside another host’s L4 UDP datagram.',
        },
      ],
    },
  ],
  visualization: upperLayersScene,
  knowledgeCheck: [
    {
      id: 'net-kc-osi-seven-layers-deep-dive-3',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective:
        'Identify real-world Layer 6 Presentation failures such as incomplete TLS certificate chains',
      prompt:
        'A newly deployed HTTPS endpoint loads fine in Chrome on macOS, but fails in Go and Python backend clients with `x509: certificate signed by unknown authority` even though `ping` and `nc -vz api.example.com 443` succeed immediately. Which layer concept is failing and why?',
      options: [
        {
          id: 'a',
          label: 'Layer 2 (Data Link) — a duplicate MAC address on the server VLAN corrupted Ethernet frames during certificate transfer',
          correct: false,
          explanation:
            'A duplicate MAC address disrupts Layer 2 frame delivery across all connections indiscriminately rather than producing deterministic X.509 issuer verification errors.',
        },
        {
          id: 'b',
          label: 'Layer 4 (Transport) — an intermediate firewall dropped TCP SYN segments on port 443 before any TLS handshake started',
          correct: false,
          explanation:
            '`nc -vz api.example.com 443` succeeded at Layer 4, proving TCP port 443 is reachable and the client already received the server’s X.509 certificate over the established stream.',
        },
        {
          id: 'c',
          label: 'Layer 3 (Network) — ICMP Fragmentation Needed drops truncated the server certificate inside the IP routing path',
          correct: false,
          explanation:
            'ICMP operates at Layer 3 Network, and Path MTU blackholes stall/hang the handshake indefinitely rather than returning a complete certificate chain that fails X.509 trust verification.',
        },
        {
          id: 'd',
          label: 'OSI Layer 6 (Presentation / user-space TLS above TCP) — the server omitted its intermediate CA certificate chain',
          correct: true,
          explanation:
            'Correct. Layer 3 ICMP (`ping`) and Layer 4 TCP (`nc -vz`) are healthy; conceptually, TLS sits in OSI Layer 5–6 (Presentation/Session, running in user space above TCP in the TCP/IP Application tier). Desktop browsers mask missing intermediates via AIA fetching or cached intermediates, whereas strict SDK TLS stacks reject the incomplete chain.',
        },
      ],
    },
    {
      id: 'net-kc-osi-seven-layers-deep-dive-4',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective:
        'Identify the exact responsibility and PDU of OSI Layer 4 (Transport)',
      prompt:
        'Which engineering problem is solved specifically by OSI Layer 4 (Transport) rather than Layer 3 (Network)?',
      options: [
        {
          id: 'a',
          label: 'Demultiplexing packets to OS sockets via ports and recovering lost or reordered segments end-to-end',
          correct: true,
          explanation:
            'Correct. Layer 3 (Network) delivers packets host-to-host on a best-effort basis; Layer 4 (Transport: TCP/UDP) uses 16-bit ports to target specific processes and (in TCP) handles sequencing, acknowledgments, and flow/congestion control.',
        },
        {
          id: 'b',
          label: 'Forwarding frames by 48-bit MAC address across switches and emitting ICMP Time Exceeded errors',
          correct: false,
          explanation:
            'MAC frame switching belongs to Layer 2 (Data Link) on switches, while ICMP control/error messages such as Time Exceeded belong to Layer 3 (Network) on routers.',
        },
        {
          id: 'c',
          label: 'Signaling ICMP control messages across subnets and computing longest-prefix IP routing tables',
          correct: false,
          explanation:
            'ICMP error signaling and longest-prefix IP routing across networks are both Layer 3 (Network) functions, not Layer 4 (Transport).',
        },
        {
          id: 'd',
          label: 'Encrypting TLS records with X.509 keys and defining HTTP status codes inside user-space code',
          correct: false,
          explanation:
            'In OSI, encryption/serialization fits Layer 6 (Presentation) and session state fits Layer 5 (Session), while HTTP semantics sit at Layer 7 (Application) — all running above TCP in the TCP/IP Application layer.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-osi-seven-layers-deep-dive': lowerLayersLesson,
    'net-osi-upper-layers-transport-to-application': upperLayersLesson,
  },
  labs: {},
  simulations: {},
};

import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const multiInterfaceAndAddressingScene: SceneDefinition = {
  id: 'net-scene-interfaces-mac-ip',
  type: 'topology',
  title: 'Host interfaces, link-local MAC rewriting, and end-to-end IPv4 preservation',
  description:
    'A developer workstation with loopback (lo) and Ethernet (eth0) interfaces sending an IPv4 packet across a local router to a remote API server while Layer 2 MAC addresses change at the router boundary.',
  nodes: [
    {
      id: 'loopback',
      type: 'host',
      label: 'lo · Loopback',
      position: { x: 40, y: 80 },
      data: {
        Scope: 'Host-internal kernel software interface',
        IPv4: '127.0.0.1/8',
        IPv6: '::1/128',
        MAC: 'None (no Ethernet framing required)',
      },
      status: 'active',
    },
    {
      id: 'eth0',
      type: 'client',
      label: 'eth0 · Physical NIC',
      position: { x: 40, y: 250 },
      data: {
        MAC: '00:1A:2B:3C:4D:5E',
        IPv4: '192.168.1.10/24',
        IPv6: 'fe80::21a:2bff:fe3c:4d5e',
        Lease: 'Dynamic (DHCP)',
      },
      status: 'active',
    },
    {
      id: 'lanSwitch',
      type: 'network',
      label: 'LAN Switch (L2)',
      position: { x: 260, y: 250 },
      data: {
        Reads: 'Destination MAC only',
        Broadcast: 'FF:FF:FF:FF:FF:FF flooded to LAN ports',
        IP: 'Unaware of Layer 3 routing',
      },
      status: 'active',
    },
    {
      id: 'router',
      type: 'gateway',
      label: 'Default Gateway Router',
      position: { x: 480, y: 250 },
      data: {
        'LAN Interface': '192.168.1.1 (MAC AA:BB:CC:00:01:01)',
        'WAN Interface': '203.0.113.2 (MAC AA:BB:CC:00:02:02)',
        Action: 'Strips LAN Ethernet frame, writes new WAN Ethernet header',
      },
      status: 'active',
    },
    {
      id: 'apiServer',
      type: 'server',
      label: 'Remote API Server',
      position: { x: 720, y: 250 },
      data: {
        IPv4: '198.51.100.42',
        MAC: 'DE:AD:BE:EF:10:42',
        Assignment: 'Static IP configuration',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'lo-self',
      source: 'loopback',
      target: 'eth0',
      label: 'Same host kernel',
      edgeType: 'dependency',
    },
    {
      id: 'eth0-sw',
      source: 'eth0',
      target: 'lanSwitch',
      label: 'L2: 00:1A..5E → AA:BB..01',
      edgeType: 'data',
      flow: 'allow',
    },
    {
      id: 'sw-rtr',
      source: 'lanSwitch',
      target: 'router',
      label: 'IP: 192.168.1.10 → 198.51.100.42',
      edgeType: 'network',
      flow: 'allow',
    },
    {
      id: 'rtr-api',
      source: 'router',
      target: 'apiServer',
      label: 'New L2 MAC · Same dest IP',
      edgeType: 'request',
      flow: 'allow',
    },
  ],
  boundaries: [
    {
      id: 'host-boundary',
      label: 'Workstation Network Stack',
      kind: 'scope',
      nodeIds: ['loopback', 'eth0'],
    },
    {
      id: 'lan-boundary',
      label: 'Local Broadcast Domain (192.168.1.0/24)',
      kind: 'network',
      nodeIds: ['eth0', 'lanSwitch', 'router'],
    },
  ],
  states: [
    {
      id: 'interfaces',
      label: '1. Interfaces own addresses',
      description:
        'A single computer has multiple network interfaces. Loopback (127.0.0.1 / ::1) stays strictly inside the OS kernel, while eth0 holds both a 48-bit hardware MAC address and logical IP addresses.',
      nodeOverrides: {
        loopback: { status: 'active' },
        eth0: { status: 'active' },
      },
    },
    {
      id: 'lan-hop',
      label: '2. First-hop MAC frame on the LAN',
      description:
        'To reach remote IP 198.51.100.42, eth0 keeps the destination IP as 198.51.100.42, but sets the Ethernet destination MAC to the local router (AA:BB:CC:00:01:01) because MAC addresses only work on the local link.',
      edgeOverrides: {
        'eth0-sw': { animated: true, flow: 'allow' },
        'sw-rtr': { animated: true, flow: 'allow' },
      },
    },
    {
      id: 'wan-hop',
      label: '3. Router rewrites MAC, preserves end-to-end IP',
      description:
        'The router discards the LAN Ethernet header and encapsulates the IPv4 packet in a brand-new Layer 2 frame using its WAN MAC as source. Source MAC 00:1A:2B:3C:4D:5E never leaves the local subnet.',
      edgeOverrides: {
        'rtr-api': { animated: true, flow: 'allow' },
      },
    },
  ],
};

const loopbackVsWildcardBindScene: SceneDefinition = {
  id: 'net-scene-loopback-vs-wildcard-bind',
  type: 'topology',
  title: 'Listening on 127.0.0.1 vs. 0.0.0.0 inside a host or container',
  description:
    'Comparison between binding a server socket to 127.0.0.1 (reachable only from the same network namespace via loopback) versus 0.0.0.0 (accepting connections arriving on any local IPv4 interface).',
  nodes: [
    {
      id: 'localCli',
      type: 'client',
      label: 'Same-Host CLI (curl)',
      position: { x: 40, y: 90 },
      data: { Target: 'http://127.0.0.1:8080', Path: 'Kernel loopback (lo)' },
      status: 'active',
    },
    {
      id: 'remoteClient',
      type: 'client',
      label: 'LAN / Host Browser',
      position: { x: 40, y: 270 },
      data: { Target: 'http://192.168.1.10:8080', Path: 'Arrives on eth0 NIC' },
      status: 'active',
    },
    {
      id: 'loIf',
      type: 'network',
      label: 'lo (127.0.0.1)',
      position: { x: 290, y: 90 },
      data: { Reachability: 'Local kernel only', Hardware: 'Virtual loopback' },
      status: 'active',
    },
    {
      id: 'ethIf',
      type: 'network',
      label: 'eth0 (192.168.1.10)',
      position: { x: 290, y: 270 },
      data: { Reachability: 'LAN / external network', Hardware: 'NIC / veth' },
      status: 'active',
    },
    {
      id: 'appSocket',
      type: 'server',
      label: 'API Process (:8080)',
      position: { x: 560, y: 180 },
      data: {
        'Bind Mode': '127.0.0.1:8080 (loopback-only)',
        Effect: 'Rejects packets arriving on eth0 with TCP RST (Connection refused)',
      },
      status: 'active',
    },
  ],
  edges: [
    { id: 'cli-lo', source: 'localCli', target: 'loIf', edgeType: 'request', flow: 'allow', label: '127.0.0.1:8080' },
    { id: 'lo-app', source: 'loIf', target: 'appSocket', edgeType: 'request', flow: 'allow', label: 'Accepted' },
    { id: 'rem-eth', source: 'remoteClient', target: 'ethIf', edgeType: 'request', flow: 'allow', label: '192.168.1.10:8080' },
    {
      id: 'eth-app',
      source: 'ethIf',
      target: 'appSocket',
      edgeType: 'request',
      flow: 'blocked',
      label: 'Refused (socket bound to 127.0.0.1)',
    },
  ],
  boundaries: [
    {
      id: 'server-box',
      label: 'Server / Container Network Namespace',
      kind: 'trust',
      nodeIds: ['loIf', 'ethIf', 'appSocket'],
    },
  ],
  states: [
    {
      id: 'bound-loopback',
      label: 'Bound to 127.0.0.1:8080 (local-only)',
      description:
        'When a dev server defaults to listening on 127.0.0.1:8080, same-host curl succeeds over lo, but traffic arriving on eth0 (192.168.1.10) finds no matching listening socket and receives Connection Refused.',
      edgeOverrides: {
        'cli-lo': { animated: true, flow: 'allow' },
        'lo-app': { animated: true, flow: 'allow' },
        'eth-app': { flow: 'blocked', label: 'TCP RST: no listener on eth0' },
      },
    },
    {
      id: 'bound-wildcard',
      label: 'Bound to 0.0.0.0:8080 (all IPv4 interfaces)',
      description:
        'Binding to 0.0.0.0:8080 tells the OS kernel to deliver TCP port 8080 traffic arriving on ANY IPv4 interface — both lo (127.0.0.1) and eth0 (192.168.1.10). Host firewalls must now guard eth0.',
      nodeOverrides: {
        appSocket: {
          data: {
            'Bind Mode': '0.0.0.0:8080 (wildcard INADDR_ANY)',
            Effect: 'Accepts connections arriving on lo AND eth0',
          },
        },
      },
      edgeOverrides: {
        'cli-lo': { animated: true, flow: 'allow' },
        'lo-app': { animated: true, flow: 'allow' },
        'rem-eth': { animated: true, flow: 'allow' },
        'eth-app': { animated: true, flow: 'allow', label: 'Accepted via 0.0.0.0 wildcard' },
      },
    },
  ],
};

const interfacesMacAndIpv4Lesson: LessonBody = {
  learningObjectives: [
    'Explain why network addresses belong to individual physical, virtual, or loopback interfaces rather than to a computer as a single unit',
    'Read a 48-bit MAC address, identify its OUI and broadcast form (FF:FF:FF:FF:FF:FF), and explain why MAC addresses do not cross routers',
    'Explain the structure of a 32-bit IPv4 address and compare static configuration against dynamic DHCP leasing',
  ],
  analogy:
    'Think of an IP address as the final mailing street address written on an envelope, while MAC addresses are the badge numbers of courier handoff desks along the route: the envelope keeps the same destination street address from sender to recipient, but each hop hands it to the next local desk by badge number.',
  sections: [
    {
      heading: 'Addresses belong to Network Interfaces, not "Computers"',
      blocks: [
        {
          type: 'paragraph',
          text: 'Engineers casually ask "What is this server’s IP address?", yet the operating system kernel never assigns an IP or MAC address to a machine as a whole. Every address is bound to a specific Network Interface Controller (NIC) or software interface. Even a laptop with Wi-Fi turned off has at least one active network interface, and a Kubernetes node routinely has dozens.',
        },
        {
          type: 'list',
          items: [
            'Physical interfaces (eth0, enp3s0, en0, wlan0): Backed by silicon Ethernet or Wi-Fi hardware that modulates electrical signals, light pulses, or radio waves onto a physical medium.',
            'Virtual interfaces (docker0, veth pairs, tun0/utun0, cloud Elastic Network Interfaces): Software-defined network devices created by hypervisors, container runtimes, or VPN daemons. To the OS routing table and sockets API, they behave just like physical NICs.',
            'Loopback interface (lo on Linux, lo0 on macOS): A purely in-memory kernel shortcut. Packets sent to loopback turn around inside the OS network stack without ever touching a driver queue, switch port, or wire.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud & DevOps perspective: In AWS EC2 and Azure VMs, attaching a second virtual NIC (ENI / NIC) into a management subnet gives a single VM two independent MAC addresses, two private IPs, and potentially asymmetric routing if you are not careful with route metrics.',
        },
      ],
    },
    {
      heading: 'MAC Addresses: 48-Bit Link-Local Identity at Layer 2',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every Ethernet and Wi-Fi interface carries a 48-bit (6-byte) Media Access Control (MAC) address, conventionally written as six pairs of hexadecimal digits such as 00:1A:2B:3C:4D:5E (or 00-1A-2B-3C-4D-5E on Windows). Each hex digit represents 4 bits, so 12 hex digits equal 48 bits.',
        },
        {
          type: 'code',
          language: 'text',
          code: '00 : 1A : 2B  |  3C : 4D : 5E\n└── 24-bit ──┘  └── 24-bit ──┘\n  IEEE OUI        NIC-specific\n(Vendor prefix)    identifier\n\nBroadcast MAC:  FF:FF:FF:FF:FF:FF  (all 48 bits = 1 → delivered to every node on the local LAN)',
          caption: 'Anatomy of a 48-bit IEEE 802 MAC address and the all-ones Layer 2 broadcast address.',
        },
        {
          type: 'paragraph',
          text: 'For hardware NICs, the IEEE assigns the first 24 bits — the Organizationally Unique Identifier (OUI) — to a hardware vendor (Intel, Broadcom, Apple), and the vendor assigns the remaining 24 bits uniquely per card. Virtual machines, containers, and modern mobile OSes (using Wi-Fi MAC randomization) set the Locally Administered bit inside the first byte so hypervisors and cloud control planes can synthesize collision-free MACs on demand.',
        },
        {
          type: 'paragraph',
          text: 'Crucially, MAC addresses are flat, ungrouped identifiers with strictly link-local scope. Because MAC prefixes reflect who manufactured the card rather than where the card sits on Earth, internet backbone routers cannot aggregate billions of arbitrary MACs into a compact routing table. Switches use MAC addresses to move frames across a single local Layer 2 broadcast domain; the moment a packet crosses a Layer 3 router, the router strips the incoming Ethernet header and writes a brand-new source and destination MAC for the next link.',
        },
      ],
    },
    {
      heading: 'IPv4 Fundamentals: 32-Bit Hierarchical Logical Addressing',
      blocks: [
        {
          type: 'paragraph',
          text: 'Where MAC addresses identify who is on the current wire, Internet Protocol version 4 (IPv4) provides a 32-bit logical address that identifies where an interface sits in the network topology. Humans write those 32 bits as four 8-bit bytes ("octets") separated by dots, each ranging from 0 to 255 in decimal:',
        },
        {
          type: 'code',
          language: 'text',
          code: 'Dotted decimal:   192   .   168   .    1    .   10\n8-bit binary:   11000000.10101000.00000001.00001010   (32 bits total → 2^32 = 4,294,967,296 addresses)',
          caption: 'An IPv4 address is a single unsigned 32-bit integer formatted as four decimal octets for human readability.',
        },
        {
          type: 'paragraph',
          text: 'Because IPv4 addresses are assigned topologically — every interface on the same local network shares a common leading bit prefix — routers can summarize millions of destinations into a single routing entry. That division between topological IP routing (Layer 3) and local MAC delivery (Layer 2) is why operational networks need both addresses simultaneously.',
        },
      ],
    },
    {
      heading: 'Static vs. Dynamic IPv4 Allocation',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Allocation Method', 'How It Works', 'Typical Use Cases', 'Primary Failure Mode'],
          rows: [
            [
              'Static IP',
              'Administrator or infrastructure-as-code hard-codes IP, subnet mask, gateway, and DNS on the host.',
              'Router interfaces, core DNS servers, out-of-band BMC/iLO controllers, bare-metal bootstrap nodes.',
              'Duplicate IP conflicts (two hosts claim the same IP) or stale gateway/DNS after a network migration.',
            ],
            [
              'Dynamic IP (DHCP)',
              'Host broadcasts for a lease; a DHCP server assigns an available IP, mask, gateway, DNS, and lease timer.',
              'Workstations, Wi-Fi clients, office LANs, cloud VMs (AWS/Azure use internal DHCP to deliver static-looking VPC IPs).',
              'DHCP pool exhaustion or unreachable DHCP server leaves the interface falling back to 169.254.x.x link-local.',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Common misconception: "Cloud VMs with fixed private IPs use static OS configuration." Inside AWS EC2 and Azure VMs, the guest OS almost always leaves its NIC on DHCP! The cloud SDN fabric intercepts the DHCP request and deterministically hands the VM its reserved private IP and subnet routes. Hard-coding a mismatched static IP inside a cloud guest OS is a classic way to lock yourself out over SSH.',
        },
      ],
    },
  ],
  visualization: multiInterfaceAndAddressingScene,
  knowledgeCheck: [
    {
      id: 'net-kc-mac-ipv4-and-ipv6-addressing-1',
      type: 'scenario',
      prompt:
        'Your workstation (IP 192.168.1.10, MAC 00:1A:2B:3C:4D:5E) sends an HTTPS request through four routers to a public server at 198.51.100.42. Which address fields arrive unchanged at 198.51.100.42 (assuming no NAT on the path, or considering pure Layer 2 vs Layer 3 forwarding)?',
      difficulty: 'beginner',
      learningObjective:
        'Explain 48-bit MAC addresses, OUI vendor prefixes, FF:FF:FF:FF:FF:FF broadcast, and why MAC scope stops at Layer 2',
      options: [
        {
          id: 'opt-ip-end-to-end',
          label: 'Destination IP 198.51.100.42 stays unchanged end-to-end, while every router rewrites the Layer 2 MAC addresses.',
          correct: true,
          explanation:
            'Layer 2 source and destination MAC addresses have strictly link-local scope and are rewritten in each Ethernet header at every router boundary, whereas the IPv4 header preserves end-to-end logical addressing.',
        },
        {
          id: 'opt-mac-preserved',
          label: 'Source MAC 00:1A:2B:3C:4D:5E arrives intact at the server, while each router updates the destination IP to the next hop.',
          correct: false,
          explanation:
            'This reverses Layer 2 and Layer 3. Ethernet MAC headers are stripped and rewritten at every router hop; routers forward toward the destination IP.',
        },
        {
          id: 'opt-broadcast-mac',
          label: 'The workstation sets FF:FF:FF:FF:FF:FF as the destination MAC so intermediate routers forward that frame across the internet.',
          correct: false,
          explanation:
            'Routers explicitly do not forward Layer 2 broadcast frames (FF:FF:FF:FF:FF:FF) across subnets; the workstation addresses the frame to its default gateway’s unicast MAC.',
        },
        {
          id: 'opt-no-mac-needed',
          label: 'Because 198.51.100.42 sits on a remote subnet, the workstation omits the Ethernet MAC header and sends a raw IPv4 packet.',
          correct: false,
          explanation:
            'Every IPv4 packet transmitted over an Ethernet NIC must still be encapsulated in a valid Layer 2 Ethernet frame to reach the local default gateway.',
        },
      ],
    },
    {
      id: 'net-kc-mac-ipv4-and-ipv6-addressing-2',
      type: 'single-choice',
      prompt: 'How many bits long is a standard Ethernet MAC address, and how is it structured?',
      difficulty: 'beginner',
      learningObjective:
        'Explain 48-bit MAC addresses, OUI vendor prefixes, FF:FF:FF:FF:FF:FF broadcast, and why MAC scope stops at Layer 2',
      options: [
        {
          id: 'opt-32',
          label: '32 bits written as four decimal octets split into a network prefix and a host identifier',
          correct: false,
          explanation: '32 bits in four decimal octets describes an IPv4 address, not a MAC address.',
        },
        {
          id: 'opt-64',
          label: '64 bits written in hexadecimal, pairing a 32-bit vendor prefix with a 32-bit port identifier',
          correct: false,
          explanation: 'Standard IEEE 802 Ethernet MAC addresses are 48 bits, and they do not encode 32-bit port numbers.',
        },
        {
          id: 'opt-48',
          label: '48 bits in hex, combining a 24-bit OUI prefix with a 24-bit interface identifier',
          correct: true,
          explanation:
            'A 48-bit (6-byte) MAC address uses 12 hexadecimal digits (12 × 4 = 48 bits): 3 bytes for the IEEE OUI/admin prefix (plus universal/local and unicast/multicast bits) and 3 bytes for the NIC identifier.',
        },
        {
          id: 'opt-128',
          label: '128 bits written as eight colon-separated hex groups supporting :: zero compression',
          correct: false,
          explanation: '128 bits in eight hexadecimal hextets with :: compression describes an IPv6 address.',
        },
      ],
    },
  ],
};

const privateRangesAndSpecialIpsLesson: LessonBody = {
  learningObjectives: [
    'Identify all three RFC 1918 private IPv4 ranges accurately, including the exact 172.16.0.0–172.31.255.255 boundary',
    'Contrast 127.0.0.1 loopback against the three distinct meanings of 0.0.0.0 (wildcard bind, default route prefix, and unspecified source)',
    'Diagnose "Connection refused" or unreachable container/VM services caused by binding 127.0.0.1 instead of 0.0.0.0',
  ],
  sections: [
    {
      heading: 'Public IPv4 vs. RFC 1918 Private Address Space',
      blocks: [
        {
          type: 'paragraph',
          text: 'With only 4.29 billion possible 32-bit values, IPv4 could never give a unique public address to every phone, container, printer, and VM on Earth. In 1996, RFC 1918 reserved three blocks of IPv4 space exclusively for private internal networks. Public internet routers drop packets addressed to RFC 1918 destinations, allowing millions of organizations to reuse the exact same private ranges simultaneously behind Network Address Translation (NAT).',
        },
        {
          type: 'comparisonTable',
          headers: ['Address Category', 'CIDR Block', 'Exact IPv4 Range', 'Total Addresses & Operational Notes'],
          rows: [
            [
              'RFC 1918 Private (Large)',
              '10.0.0.0/8',
              '10.0.0.0 – 10.255.255.255',
              '16,777,216 addresses. Standard choice for enterprise WANs, AWS VPCs, Azure VNets, and Kubernetes Pod CIDRs.',
            ],
            [
              'RFC 1918 Private (Medium)',
              '172.16.0.0/12',
              '172.16.0.0 – 172.31.255.255',
              '1,048,576 addresses. Default pool for local Docker bridge networks (e.g. 172.17.0.0/16).',
            ],
            [
              'RFC 1918 Private (Small)',
              '192.168.0.0/16',
              '192.168.0.0 – 192.168.255.255',
              '65,536 addresses. Ubiquitous in home/branch routers (such as 192.168.1.0/24).',
            ],
            [
              'Carrier-Grade NAT (RFC 6598)',
              '100.64.0.0/10',
              '100.64.0.0 – 100.127.255.255',
              '4,194,304 addresses. Shared ISP/Tailscale/overlay space that avoids colliding with RFC 1918.',
            ],
            [
              'Link-Local / APIPA (RFC 3927)',
              '169.254.0.0/16',
              '169.254.0.0 – 169.254.255.255',
              '65,536 non-routable addresses. Auto-assigned when DHCP fails; 169.254.169.254 serves cloud instance metadata.',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Watch the /12 trap in 172.16.0.0/12! Only 172.16.x.x through 172.31.x.x are private. Addresses like 172.32.0.1 or 172.217.14.206 belong to real public organizations (including major cloud and search providers). Assigning 172.32.0.0/16 inside a private VPC blackholes traffic to those real public IPs.',
        },
      ],
    },
    {
      heading: '127.0.0.1 (Loopback) vs. 0.0.0.0 (Unspecified / Wildcard)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Few networking bugs waste more engineering hours than confusing 127.0.0.1 with 0.0.0.0. Neither is an ordinary LAN host address, and they mean fundamentally different things depending on context:',
        },
        {
          type: 'list',
          items: [
            '127.0.0.1 (inside 127.0.0.0/8 Loopback): Means "this exact OS network stack." Traffic sent to 127.0.0.1 (or any 127.x.y.z address) loops back inside the kernel via the lo interface. A process inside Container A talking to 127.0.0.1 reaches ONLY Container A — never the host OS and never Container B, unless they explicitly share a network namespace (like two containers in the same Kubernetes Pod).',
            '0.0.0.0 as a Server Listen Address (bind 0.0.0.0:8080): Means "INADDR_ANY — accept incoming IPv4 connections arriving on EVERY local interface" (lo at 127.0.0.1, eth0 at 192.168.1.10, vpn0 at 10.8.0.4).',
            '0.0.0.0/0 in a Routing Table: Combined with a /0 prefix length (zero fixed bits), it matches every possible IPv4 address — the default route ("if no more-specific subnet route matches, send here").',
            '0.0.0.0 on the Wire (DHCP source): Means "this host does not have an IPv4 address yet" during initial DHCP discovery.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: '0.0.0.0 is NEVER a valid destination host IP on a network! Although some desktop browsers rewrite http://0.0.0.0:8080 to localhost as a convenience quirk, Windows sockets, strict HTTP clients, firewall rules, and remote machines reject 0.0.0.0 as a destination. Configure servers to listen on 127.0.0.1 (local-only) or 0.0.0.0 (all interfaces), and configure clients to connect to a concrete IP like 127.0.0.1 or 192.168.1.10.',
        },
      ],
    },
    {
      heading: 'Practical Failure Mode: Why Your Containerised App Refuses Connections',
      blocks: [
        {
          type: 'code',
          language: 'shell',
          code: '# Inside container: Vite / Flask / Postgres defaults to loopback only\nLISTEN  0  511  127.0.0.1:5173   0.0.0.0:*\n\n# Docker port-forwarding arrives on the container’s eth0 (e.g. 172.17.0.2:5173)\n$ curl http://localhost:5173\ncurl: (56) Recv failure: Connection reset by peer   # or Connection refused!\n\n# Fix: bind the server inside the container to 0.0.0.0:5173\nLISTEN  0  511  0.0.0.0:5173     0.0.0.0:*',
          caption: 'Docker NAT forwards host port 5173 to the container’s eth0 IP (172.17.0.2), which a 127.0.0.1-bound socket ignores.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Software & Security trade-off: On a bare-metal developer laptop on café Wi-Fi, binding a debug database to 127.0.0.1 is safer because nobody on the Wi-Fi LAN can reach lo. Inside a container or production VM behind security groups, binding 0.0.0.0 is required so traffic arriving on eth0 reaches the process.',
        },
      ],
    },
  ],
  visualization: loopbackVsWildcardBindScene,
  knowledgeCheck: [
    {
      id: 'net-kc-mac-ipv4-and-ipv6-addressing-3',
      type: 'single-choice',
      prompt: 'Which of the following IPv4 addresses is a PUBLIC internet address rather than an RFC 1918 private address?',
      difficulty: 'intermediate',
      learningObjective:
        'Identify all three RFC 1918 private IPv4 ranges accurately, including the exact 172.16.0.0–172.31.255.255 boundary',
      options: [
        {
          id: 'opt-10',
          label: '10.250.1.99',
          correct: false,
          explanation: '10.250.1.99 falls inside 10.0.0.0/8 (10.0.0.0 – 10.255.255.255), which is RFC 1918 private space.',
        },
        {
          id: 'opt-172-32',
          label: '172.32.0.15',
          correct: true,
          explanation:
            '172.16.0.0/12 ends at 172.31.255.255 because the top 4 bits of the second octet are fixed as 0001 (16–31). 172.32.0.15 has 0010 in those bits and is publicly routable IPv4 space.',
        },
        {
          id: 'opt-172-31',
          label: '172.31.255.10',
          correct: false,
          explanation: '172.31.255.10 is near the upper end of 172.16.0.0/12 (172.16.0.0 – 172.31.255.255), still private.',
        },
        {
          id: 'opt-192',
          label: '192.168.200.1',
          correct: false,
          explanation: '192.168.200.1 falls inside 192.168.0.0/16 (192.168.0.0 – 192.168.255.255), which is RFC 1918 private space.',
        },
      ],
    },
    {
      id: 'net-kc-mac-ipv4-and-ipv6-addressing-4',
      type: 'scenario',
      prompt:
        'A backend service running inside a Linux VM (eth0 = 10.0.2.15) starts with `--host 127.0.0.1 --port 3000`. Running `curl http://127.0.0.1:3000/health` over SSH inside that VM returns 200 OK, but another VM in the same subnet gets `Connection refused` when calling `http://10.0.2.15:3000/health` even though firewall rules allow TCP 3000. Why?',
      difficulty: 'intermediate',
      learningObjective:
        'Diagnose "Connection refused" or unreachable container/VM services caused by binding 127.0.0.1 instead of 0.0.0.0',
      options: [
        {
          id: 'opt-client-0000',
          label: 'Because 10.0.2.15 is an internal IP, the calling VM must send requests to http://0.0.0.0:3000/health instead.',
          correct: false,
          explanation: '0.0.0.0 is never a valid remote destination host IP; clients must always target a routable unicast IP such as 10.0.2.15.',
        },
        {
          id: 'opt-arp-loopback',
          label: 'Loopback addresses in 127.0.0.0/8 require proxy ARP enabled on the subnet switch before peers can reach them.',
          correct: false,
          explanation: '127.0.0.0/8 is strictly host-local by RFC 1122 and must never appear on or be forwarded across an external network cable.',
        },
        {
          id: 'opt-rfc1918',
          label: 'Because 10.0.2.15 is an RFC 1918 private address, HTTP services cannot accept peer connections without a NAT gateway.',
          correct: false,
          explanation: 'RFC 1918 addresses route normally within private networks and subnets; NAT is only required to reach the public internet.',
        },
        {
          id: 'opt-bind-scope',
          label: 'The socket listens only on loopback (127.0.0.1), so packets arriving on eth0 find no listener and trigger TCP RST.',
          correct: true,
          explanation:
            'A listener bound to 127.0.0.1 only accepts traffic delivered over lo. Packets arriving on eth0 see no listening socket for 10.0.2.15:3000 and immediately receive a TCP RST (Connection refused); bind to 0.0.0.0:3000 or 10.0.2.15:3000 instead.',
        },
      ],
    },
  ],
};

const ipv6FundamentalsLesson: LessonBody = {
  learningObjectives: [
    'Expand and compress 128-bit hexadecimal IPv6 addresses unambiguously using leading-zero removal and a single :: sequence',
    'Recognize essential IPv6 address scopes on live systems: ::1 loopback, fe80::/10 link-local, and 2000::/3 global unicast',
    'Explain why IPv6 removed Layer 3 broadcast completely in favor of targeted multicast groups',
  ],
  sections: [
    {
      heading: 'Why IPv6 Exists and How 128-Bit Addresses Are Written',
      blocks: [
        {
          type: 'paragraph',
          text: 'IPv6 expands the Layer 3 address from 32 bits to 128 bits — roughly 3.4 × 10^38 addresses — restoring end-to-end global addressability without forcing multiple tiers of port-translating NAT. At the same time, IPv6 streamlines packet processing with a fixed 40-byte header and native auto-configuration.',
        },
        {
          type: 'paragraph',
          text: 'An IPv6 address is written as eight colon-separated 16-bit hexadecimal groups ("hextets"). Two strict shorthand rules keep addresses readable without ambiguity:',
        },
        {
          type: 'code',
          language: 'text',
          code: 'Full (uncompressed):  2001:0db8:0000:0000:0008:0800:200c:417a   (8 groups × 16 bits = 128 bits)\nRule 1 (strip leading 0s per group): 2001:db8:0:0:8:800:200c:417a\nRule 2 (collapse ONE run of 0-groups into ::): 2001:db8::8:800:200c:417a\n\nInvalid: 2001:db8::8::417a   ← ILLEGAL! Using :: twice makes it impossible to know how many 0 groups go on each side.',
          caption: 'Canonical RFC 5952 IPv6 text compression rules. In URLs with ports, wrap IPv6 literals in brackets: http://[::1]:8080.',
        },
      ],
    },
    {
      heading: 'Essential IPv6 Scopes You Will See in ip addr and ipconfig',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['IPv6 Prefix / Address', 'IPv4 Counterpart', 'Scope & Behaviour'],
          rows: [
            [
              '::1/128',
              '127.0.0.1',
              'Loopback address. Stays inside the local kernel stack. Often the first address returned when resolving "localhost" on modern OSes!',
            ],
            [
              '::/128 and ::/0',
              '0.0.0.0 and 0.0.0.0/0',
              ':: is the unspecified address (or dual-stack/IPv6 wildcard socket bind); ::/0 is the IPv6 default route.',
            ],
            [
              'fe80::/10',
              '169.254.0.0/16 (but mandatory!)',
              'Link-local unicast. Automatically generated on EVERY IPv6 interface; used by Neighbor Discovery and router advertisements. Never routed off-link.',
            ],
            [
              '2000::/3 (e.g. 2001:..., 2600:...)',
              'Public IPv4',
              'Global Unicast Address (GUA). Publicly routable across the IPv6 internet; standard LAN subnets use a /64 prefix.',
            ],
            [
              'fc00::/7 (typically fd00::/8)',
              'RFC 1918 Private',
              'Unique Local Address (ULA). Routable inside private organizations/VPCs, not routed on the public internet.',
            ],
            [
              'ff00::/8 (e.g. ff02::1, ff02::2)',
              'Multicast (replaces Broadcast)',
              'Multicast groups. ff02::1 reaches all link-local nodes; ff02::2 reaches all link-local routers.',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Dual-stack debugging insight: Modern macOS, Windows, and Linux systems frequently resolve `localhost` to BOTH `::1` (IPv6) and `127.0.0.1` (IPv4), trying `::1` first. If your server binds only IPv4 `127.0.0.1:8080`, a client connecting to `localhost:8080` may fail or experience a timeout fallback on `[::1]:8080`!',
        },
      ],
    },
    {
      heading: 'Why IPv6 Eliminated Broadcast Completely',
      blocks: [
        {
          type: 'paragraph',
          text: 'In IPv4, protocols like ARP and DHCP rely on broadcast frames (`FF:FF:FF:FF:FF:FF`), forcing every NIC and CPU on a large subnet to wake up, copy the frame into memory, and inspect a packet that 99% of hosts will immediately discard. On dense data-center VLANs or battery-powered Wi-Fi networks, broadcast storms degrade everyone simultaneously.',
        },
        {
          type: 'paragraph',
          text: 'IPv6 has NO broadcast address at all. Every former broadcast workflow uses scoped multicast (`ff00::/8`) through Neighbor Discovery Protocol (NDP, built on ICMPv6). To resolve a neighbor’s MAC address, an IPv6 host sends a Neighbor Solicitation to a narrow solicited-node multicast group derived from the bottom 24 bits of the target IPv6 address — NIC hardware filters ignore multicast groups the host did not join, leaving nearly every unrelated machine completely undisturbed.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-mac-ipv4-and-ipv6-addressing-5',
      type: 'single-choice',
      prompt:
        'You inspect a Linux server with `ip addr` and see `inet6 fe80::42:acff:fe11:2/64 scope link` on `eth0`, even though your network administrator has not configured public IPv6 internet routing. What does this address indicate?',
      difficulty: 'beginner',
      learningObjective:
        'Recognize essential IPv6 address scopes on live systems: ::1 loopback, fe80::/10 link-local, and 2000::/3 global unicast',
      options: [
        {
          id: 'opt-link-local-normal',
          label: 'A normal auto-configured IPv6 link-local address (fe80::/10) used solely on the local segment.',
          correct: true,
          explanation:
            'Every IPv6-enabled interface automatically configures an fe80::/10 link-local address for Neighbor Discovery and local link communication; routers never forward fe80::/10 packets off-link.',
        },
        {
          id: 'opt-dhcp-failure',
          label: 'eth0 suffered a DHCP failure and fell back to a temporary error address without connectivity.',
          correct: false,
          explanation:
            'Unlike IPv4 169.254.x.x (which usually indicates failed DHCP), IPv6 fe80::/10 link-local addresses are mandatory and always present alongside normal IPv4 and global IPv6 addresses.',
        },
        {
          id: 'opt-public-gua',
          label: 'The server is globally reachable across the public IPv6 internet at fe80::42:acff:fe11:2.',
          correct: false,
          explanation: 'Global unicast IPv6 addresses begin in 2000::/3; fe80::/10 is strictly non-routable outside the attached link.',
        },
        {
          id: 'opt-loopback',
          label: 'It is the kernel-internal IPv6 loopback address assigned to eth0, equivalent to 127.0.0.1.',
          correct: false,
          explanation: 'The IPv6 loopback address is ::1/128 on the lo interface, not fe80::/10.',
        },
      ],
    },
    {
      id: 'net-kc-mac-ipv4-and-ipv6-addressing-6',
      type: 'single-choice',
      prompt: 'Which compressed representation of `2001:0db8:0000:0000:00a0:0000:0000:0001` is valid IPv6 notation?',
      difficulty: 'intermediate',
      learningObjective:
        'Expand and compress 128-bit hexadecimal IPv6 addresses unambiguously using leading-zero removal and a single :: sequence',
      options: [
        {
          id: 'opt-double-colon-twice',
          label: '2001:db8::a0::1',
          correct: false,
          explanation: 'Using `::` more than once in an IPv6 address is illegal because a parser cannot determine how many 16-bit zero groups belong to each `::`.',
        },
        {
          id: 'opt-strip-trailing',
          label: '2001:db8::a:0:0:1',
          correct: false,
          explanation:
            'Only LEADING zeros within a 16-bit hextet may be removed (`00a0` → `a0`). Removing the trailing zero changes the value `0x00a0` (160) into `0x000a` (10)!',
        },
        {
          id: 'opt-valid-once',
          label: '2001:db8::a0:0:0:1',
          correct: true,
          explanation:
            'Leading zeros are stripped from each group (`0db8` → `db8`, `00a0` → `a0`, `0000` → `0`, `0001` → `1`), and only one run of all-zero hextets is collapsed into `::`, leaving the second run written explicitly as `:0:0:`.',
        },
        {
          id: 'opt-missing-hextet',
          label: '2001:db8:0:0:a0:0:1',
          correct: false,
          explanation: 'Without `::`, this notation supplies only 7 of the required 8 16-bit hextets because one trailing `:0:` group was omitted.',
        },
      ],
    },
  ],
};

const localIpConfigLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '20–25 minutes',
  description:
    'Inspect your own workstation’s live network interfaces, MAC addresses, IPv4/IPv6 prefixes, and default gateway using standard read-only OS commands. Every command runs locally in your own terminal — Engineering Atlas never executes shell commands or auto-verifies local terminal output.',
  learningObjectives: [
    'Locate loopback, physical, and virtual interfaces on your machine and distinguish UP vs DOWN link states',
    'Read assigned IPv4 CIDR prefixes, IPv6 link-local (fe80::) addresses, and 48-bit MAC addresses from live OS output',
    'Identify your active default gateway (0.0.0.0/0 or Default Gateway) and verify which interface carries outbound traffic',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'mac-ipv4-and-ipv6-addressing',
      label: 'MAC, IPv4, and IPv6 Addressing',
      description: 'Understand physical/virtual/loopback interfaces, MAC addresses, RFC 1918 private IPs, and IPv6 scopes.',
    },
    {
      type: 'tool',
      label: 'Local terminal (Linux Bash, macOS zsh/Bash, or Windows PowerShell)',
      description: 'Built-in OS networking utilities only (`ip` / `ifconfig` on Linux/macOS, or `ipconfig` / `Get-NetIPConfiguration` on Windows). Administrator/root privileges are NOT required.',
    },
  ],
  content: {
    environment: [
      {
        tool: 'OS Network CLI (iproute2 / ifconfig / PowerShell NetTCPIP)',
        installUrl: 'https://man7.org/linux/man-pages/man8/ip.8.html',
        verifyCommand: 'ip -V || ipconfig /?',
      },
    ],
    tasks: [
      {
        id: 'task-1-interfaces-and-macs',
        title: '1. Enumerate local network interfaces and 48-bit MAC addresses',
        instructions:
          'List the Layer 2 link table on your machine. Locate the software loopback interface (`lo` / `lo0`) and your primary active LAN/Wi-Fi or virtual NIC. Notice how loopback has no Ethernet hardware MAC (or all-zeros `00:00:00:00:00:00`), whereas Ethernet/Wi-Fi interfaces show a 6-byte hexadecimal MAC address and `brd ff:ff:ff:ff:ff:ff` on Linux.\n\nCommon mistake: Confusing an interface listed as `NO-CARRIER` or `Disconnected` (for example, an unplugged Ethernet port or inactive VPN adapter) with your active network interface.',
        commands: [
          {
            command: 'ip link show || ifconfig -a',
            platform: 'bash',
            description: 'Inspect Layer 2 interfaces, link states (UP/LOWER_UP), MTU, and MAC addresses (Linux `ip link`, falling back to `ifconfig -a` on macOS).',
            platformVariants: {
              bash: 'ip link show || ifconfig -a',
              powershell: 'Get-NetAdapter | Select-Object Name, InterfaceDescription, Status, MacAddress, LinkSpeed',
            },
            expectedOutput:
              '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: <INTERFACE_NAME>: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP\n    link/ether <MAC_ADDRESS> brd ff:ff:ff:ff:ff:ff',
          },
        ],
        hints: [
          'On macOS, `ifconfig` prints your Wi-Fi interface as `en0` with an `ether <MAC_ADDRESS>` line and `status: active`.',
          'On Windows PowerShell, `Get-NetAdapter` formats MAC addresses with hyphens (`AA-BB-CC-DD-EE-FF`) instead of colons — both represent the exact same 48 bits.',
        ],
        validationChecklist: [
          'Located the loopback interface (`lo` or `lo0`) and confirmed it has no physical Ethernet MAC address',
          'Identified at least one active (`UP` / `active`) physical or virtual interface (`<INTERFACE_NAME>`) and recorded its 48-bit `<MAC_ADDRESS>`',
        ],
      },
      {
        id: 'task-2-ipv4-and-ipv6-addresses',
        title: '2. Inspect IPv4 CIDR assignments, RFC 1918 scope, and IPv6 addresses',
        instructions:
          'Display the Layer 3 IP configuration across all interfaces. Look for three distinct address families and scopes:\n1. Loopback: `127.0.0.1/8` and `::1/128`.\n2. Primary IPv4 (`inet` / `IPv4Address`): Note both `<LOCAL_IP>` and its prefix length (such as `/24` or `255.255.255.0`), and check whether `<LOCAL_IP>` sits inside RFC 1918 private space (`10.0.0.0/8`, `172.16.0.0/12`, or `192.168.0.0/16`).\n3. IPv6 (`inet6` / `IPv6Address`): Find the `fe80::` link-local address (and any `2000::/3` global unicast address if your ISP or cloud VPC enables IPv6).\n\nCommon mistake: Reading `172.17.0.1/16` on `docker0` or a WSL `vEthernet` adapter as your LAN IP when your actual Wi-Fi/Ethernet NIC is on `192.168.1.x` or `10.x.x.x`.',
        commands: [
          {
            command: 'ip addr show || ifconfig',
            platform: 'bash',
            description: 'Read IPv4 (`inet`) and IPv6 (`inet6`) addresses, subnet prefixes, and broadcast addresses.',
            platformVariants: {
              bash: 'ip addr show || ifconfig',
              powershell: 'ipconfig /all',
            },
            expectedOutput:
              '1: lo: <LOOPBACK,UP,LOWER_UP>\n    inet 127.0.0.1/8 scope host lo\n    inet6 ::1/128 scope host\n2: <INTERFACE_NAME>: <BROADCAST,MULTICAST,UP,LOWER_UP>\n    inet <LOCAL_IP>/<PREFIX_LEN> brd <BROADCAST_IP> scope global dynamic <INTERFACE_NAME>\n    inet6 fe80::<INTERFACE_ID>/64 scope link',
          },
          {
            command: 'Get-NetIPConfiguration',
            platform: 'powershell',
            description: 'Structured PowerShell summary pairing each active adapter with its IPv4 address, IPv6 address, gateway, and DNS servers.',
            expectedOutput:
              'InterfaceAlias       : <INTERFACE_NAME>\nIPv4Address          : <LOCAL_IP>\nIPv6LinkLocalAddress : fe80::<INTERFACE_ID>%<ZONE_ID>\nIPv4DefaultGateway   : <GATEWAY_IP>\nDNSServer            : <DNS_SERVER_IP>',
          },
        ],
        hints: [
          'In `ip addr` output, `dynamic` next to `scope global` tells you the IPv4 address was leased via DHCP rather than statically hard-coded.',
          'In `ifconfig` on macOS, subnet masks are printed in hexadecimal (for example `netmask 0xffffff00`, where six `f` hex digits = 24 one-bits = `/24` = `255.255.255.0`).',
        ],
        validationChecklist: [
          'Confirmed `127.0.0.1` and `::1` are assigned to the loopback interface',
          'Classified `<LOCAL_IP>` as either RFC 1918 private (`10/8`, `172.16/12`, `192.168/16`), CGNAT (`100.64/10`), or public IPv4',
          'Identified an `fe80::` IPv6 link-local address on an active interface',
        ],
      },
      {
        id: 'task-3-default-gateway-and-route-table',
        title: '3. Inspect your default gateway and connected subnet route',
        instructions:
          'Print the kernel IPv4 routing table to see how your machine separates local subnet traffic from remote internet traffic. Look for two essential entries:\n1. The `default` (`0.0.0.0/0`) route pointing `via <GATEWAY_IP> dev <INTERFACE_NAME>` — packets destined outside your local subnet are sent to this router.\n2. The directly connected subnet route (for example `192.168.1.0/24 dev <INTERFACE_NAME> proto kernel scope link src <LOCAL_IP>`) — destinations matching this prefix are delivered directly at Layer 2 without a gateway.\n\nCommon mistake: Assuming `<GATEWAY_IP>` is always `.1`! Corporate, cloud, and hotspot networks frequently place the default gateway at `.1`, `.254`, or the `+1` offset of a non-`/24` block (such as `172.20.16.1` on a `/20`). Always read the route table rather than guessing.',
        commands: [
          {
            command: 'ip route show || netstat -rn -f inet',
            platform: 'bash',
            description: 'Display the IPv4 routing table (`ip route` on Linux, falling back to `netstat -rn -f inet` on macOS).',
            platformVariants: {
              bash: 'ip route show || netstat -rn -f inet',
              powershell: 'Get-NetRoute -AddressFamily IPv4 | Where-Object { $_.DestinationPrefix -eq "0.0.0.0/0" -or $_.NextHop -eq "0.0.0.0" } | Select-Object ifIndex, DestinationPrefix, NextHop, RouteMetric',
            },
            expectedOutput:
              'default via <GATEWAY_IP> dev <INTERFACE_NAME> proto dhcp src <LOCAL_IP> metric 100\n<SUBNET_NETWORK>/<PREFIX_LEN> dev <INTERFACE_NAME> proto kernel scope link src <LOCAL_IP> metric 100',
          },
        ],
        hints: [
          'Notice how `<GATEWAY_IP>` itself lies inside `<SUBNET_NETWORK>/<PREFIX_LEN>` — your host MUST be able to reach its default gateway directly on the local link!',
          'In Windows `Get-NetRoute`, a `NextHop` of `0.0.0.0` on a subnet prefix means "on-link (directly connected — no router hop needed)", whereas `DestinationPrefix` `0.0.0.0/0` has `<GATEWAY_IP>` as `NextHop`.',
        ],
        validationChecklist: [
          'Identified `<GATEWAY_IP>` for the `default` (`0.0.0.0/0`) route and verified which `<INTERFACE_NAME>` it exits through',
          'Confirmed `<GATEWAY_IP>` and `<LOCAL_IP>` belong to the same connected local subnet prefix',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'ts-ip-command-not-found-macos',
        symptom: '`bash: ip: command not found` on macOS or minimal BSD/container environments',
        likelyCause:
          '`ip` belongs to the Linux `iproute2` package. macOS ships BSD `ifconfig`, `netstat -rn`, and `networksetup` by default (unless `iproute2mac` is installed).',
        diagnosticCommand: 'uname -s && command -v ifconfig',
        resolution:
          'Use `ifconfig` to view interfaces/IPs/MACs and `netstat -rn -f inet` (or `route -n get default`) on macOS. The compound commands in each task (`ip ... || ifconfig ...`) automatically fall back when `ip` is absent.',
      },
      {
        id: 'ts-minimal-container-missing-tools',
        symptom: 'Neither `ip` nor `ifconfig` is installed inside a stripped-down Docker/WSL container',
        likelyCause:
          'Minimal container base images (`debian-slim`, `ubuntu` minimal, `alpine`) omit `iproute2` and `net-tools` to reduce image size.',
        diagnosticCommand: 'cat /proc/net/fib_trie | head -n 25',
        resolution:
          'Run the lab in your host OS terminal (Linux, macOS Terminal, or Windows PowerShell) rather than inside a minimal container, or read `/sys/class/net/*/address` for MACs and `/proc/net/route` on Linux without installing anything.',
      },
      {
        id: 'ts-vpn-overrides-default-route',
        symptom: 'Multiple `default` / `0.0.0.0/0` routes appear, or default traffic points to `tun0` / `utun` / WireGuard',
        likelyCause:
          'An active full-tunnel corporate VPN or Tailscale exit node injects a higher-priority (lower metric) default route or `/1` split routes (`0.0.0.0/1` and `128.0.0.0/1`).',
        diagnosticSteps: [
          'Compare the `metric` / `RouteMetric` values on each default route — the lowest metric wins when prefixes have equal length.',
          'Check whether `/1` routes (`0.0.0.0/1` and `128.0.0.0/1`) override `0.0.0.0/0` via longest-prefix match without deleting your LAN gateway.',
        ],
        resolution:
          'No change is required! Observing both your physical NIC gateway and your virtual `tun`/`utun` tunnel route in action is real-world multi-interface routing.',
      },
    ],
    cleanupInstructions:
      'No cleanup is required. Every command in this lab (`ip link/addr/route`, `ifconfig`, `netstat -rn`, `ipconfig /all`, `Get-NetAdapter`, `Get-NetIPConfiguration`, `Get-NetRoute`) is strictly read-only and did not modify any interface, address, or routing table.',
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-mac-ipv4-and-ipv6-addressing': interfacesMacAndIpv4Lesson,
    'net-ipv4-private-ranges-and-special-ips': privateRangesAndSpecialIpsLesson,
    'net-ipv6-fundamentals': ipv6FundamentalsLesson,
  },
  labs: {
    'net-lab-local-ip-config': localIpConfigLab,
  },
  simulations: {},
};

import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const socketDemuxScene: SceneDefinition = {
  id: 'net-scene-5-tuple-socket-demux',
  type: 'topology',
  title: '5-Tuple Socket Demultiplexing: How One Port :443 Serves Thousands of Concurrent Clients',
  description:
    'The OS kernel demultiplexes incoming TCP segments by the full 5-tuple {protocol, srcIP, srcPort, dstIP, dstPort}, allowing one listening port 443 to serve thousands of simultaneous connections while isolating loopback-bound ports.',
  nodes: [
    {
      id: 'client-tab-1',
      type: 'client',
      label: 'Browser Tab 1 (203.0.113.10:51420)',
      position: { x: 60, y: 70 },
      data: { Proto: 'TCP', SrcIP: '203.0.113.10', SrcPort: 51420 },
      status: 'active',
    },
    {
      id: 'client-tab-2',
      type: 'client',
      label: 'Browser Tab 2 (203.0.113.10:51421)',
      position: { x: 60, y: 190 },
      data: { Proto: 'TCP', SrcIP: '203.0.113.10', SrcPort: 51421 },
      status: 'active',
    },
    {
      id: 'mobile-client',
      type: 'client',
      label: 'Mobile App (198.51.100.88:51420)',
      position: { x: 60, y: 310 },
      data: { Proto: 'TCP', SrcIP: '198.51.100.88', SrcPort: 51420 },
      status: 'active',
    },
    {
      id: 'kernel-demux',
      type: 'network',
      label: 'OS Kernel Socket Table (192.0.2.50)',
      position: { x: 340, y: 190 },
      data: { LookupKey: '5-Tuple Hash', ListenBacklog: 'somaxconn 4096' },
      status: 'active',
    },
    {
      id: 'nginx-443',
      type: 'server',
      label: 'NGINX Listener (0.0.0.0:443)',
      position: { x: 610, y: 120 },
      data: { Bind: '0.0.0.0:443 (Wildcard)', ActiveSockets: '10,000+ FDs' },
      status: 'active',
    },
    {
      id: 'postgres-loopback',
      type: 'database',
      label: 'PostgreSQL (127.0.0.1:5432)',
      position: { x: 610, y: 270 },
      data: { Bind: '127.0.0.1:5432 (Loopback Only)', ExternalAccess: 'Unreachable' },
      status: 'inactive',
    },
  ],
  edges: [
    {
      id: 'tab1-k',
      source: 'client-tab-1',
      target: 'kernel-demux',
      edgeType: 'request',
      label: 'TCP 203.0.113.10:51420 → :443',
      flow: 'allow',
    },
    {
      id: 'tab2-k',
      source: 'client-tab-2',
      target: 'kernel-demux',
      edgeType: 'request',
      label: 'TCP 203.0.113.10:51421 → :443',
      flow: 'allow',
    },
    {
      id: 'mob-k',
      source: 'mobile-client',
      target: 'kernel-demux',
      edgeType: 'request',
      label: 'TCP 198.51.100.88:51420 → :443',
      flow: 'allow',
    },
    {
      id: 'k-nginx',
      source: 'kernel-demux',
      target: 'nginx-443',
      edgeType: 'data',
      label: '3 distinct ESTABLISHED socket FDs',
      flow: 'allow',
    },
    {
      id: 'k-pg-blocked',
      source: 'kernel-demux',
      target: 'postgres-loopback',
      edgeType: 'network',
      label: 'External SYN to :5432 → RST (bound to 127.0.0.1 only)',
      flow: 'deny',
    },
  ],
  boundaries: [
    {
      id: 'server-host-boundary',
      label: 'Linux Server Host (Public IP 192.0.2.50)',
      kind: 'scope',
      nodeIds: ['kernel-demux', 'nginx-443', 'postgres-loopback'],
    },
  ],
  states: [
    {
      id: 'overview',
      label: '1. Listening port vs. 5-tuple connection sockets',
      description:
        'NGINX binds a single listening socket on 0.0.0.0:443. Each accepted client connection creates a dedicated ESTABLISHED socket keyed by its full 5-tuple — never exhausting port 443 on the server.',
      edgeOverrides: {
        'tab1-k': { animated: true },
        'tab2-k': { animated: true },
        'mob-k': { animated: true },
        'k-nginx': { animated: true },
      },
    },
    {
      id: 'same-ip-different-ephemeral',
      label: '2. Same client IP, distinct ephemeral ports',
      description:
        'Browser Tabs 1 and 2 share source IP 203.0.113.10 and destination 192.0.2.50:443, but the client OS assigns ephemeral ports 51420 and 51421 so their 5-tuples never collide.',
      nodeOverrides: {
        'mobile-client': { status: 'inactive' },
      },
      edgeOverrides: {
        'tab1-k': { animated: true },
        'tab2-k': { animated: true },
        'k-nginx': { animated: true },
      },
    },
    {
      id: 'same-ephemeral-different-ip',
      label: '3. Identical ephemeral port across different client IPs',
      description:
        'Browser Tab 1 and the Mobile App both happened to pick source port 51420, yet the server kernel cleanly separates them because SrcIP differs (203.0.113.10 vs. 198.51.100.88).',
      nodeOverrides: {
        'client-tab-2': { status: 'inactive' },
        'mobile-client': { status: 'active' },
      },
      edgeOverrides: {
        'tab1-k': { animated: true },
        'mob-k': { animated: true },
        'k-nginx': { animated: true },
      },
    },
    {
      id: 'loopback-bind-isolation',
      label: '4. Wildcard 0.0.0.0 vs. Loopback 127.0.0.1 bind',
      description:
        'PostgreSQL listens only on 127.0.0.1:5432. When an external packet arrives on eth0 (192.0.2.50:5432), no listening socket matches that destination IP, so the kernel immediately replies with TCP RST.',
      nodeOverrides: {
        'nginx-443': { status: 'inactive' },
        'postgres-loopback': { status: 'error' },
      },
      edgeOverrides: {
        'k-pg-blocked': { animated: true, flow: 'deny' },
      },
    },
  ],
};

const udpDatagramExchangeScene: SceneDefinition = {
  id: 'net-scene-udp-datagram-exchange',
  type: 'sequence',
  title: 'Stateless UDP Datagram Exchange (0-RTT First Packet & Preserved Message Boundaries)',
  description:
    'UDP wraps each application write in a minimal 8-byte header and transmits immediately without a connection handshake, retransmission timer, or stream head-of-line blocking.',
  nodes: [
    {
      id: 'app-client',
      type: 'client',
      label: 'Client Process (:54910)',
      position: { x: 0, y: 0 },
      data: { Socket: 'SOCK_DGRAM (UDP)' },
    },
    {
      id: 'network-fabric',
      type: 'network',
      label: 'IP Network Path',
      position: { x: 0, y: 0 },
      data: { Delivery: 'Best-Effort IP' },
    },
    {
      id: 'udp-server',
      type: 'server',
      label: 'UDP Server (:53 / :443 QUIC)',
      position: { x: 0, y: 0 },
      data: { KernelState: 'Stateless (No Per-Peer Table)' },
    },
  ],
  edges: [
    {
      id: 'u1',
      source: 'app-client',
      target: 'network-fabric',
      edgeType: 'request',
      label: '1. sendto() → 8B UDP Header + Datagram #1 (0-RTT)',
      flow: 'allow',
    },
    {
      id: 'u2',
      source: 'network-fabric',
      target: 'udp-server',
      edgeType: 'request',
      label: '2. Deliver discrete Datagram #1 to recvfrom()',
      flow: 'allow',
    },
    {
      id: 'u3',
      source: 'app-client',
      target: 'network-fabric',
      edgeType: 'data',
      label: '3. Datagram #2 dropped in transit (no kernel retry)',
      flow: 'blocked',
    },
    {
      id: 'u4',
      source: 'udp-server',
      target: 'app-client',
      edgeType: 'response',
      label: '4. Datagram #3 / Reply arrives immediately without HOL stall',
      flow: 'allow',
    },
  ],
  // Sequence invariant: states.length (5) === edges.length (4) + 1
  states: [
    {
      id: 'udp-init',
      label: 'Overview — Stateless 8-byte datagram transport',
      description:
        'Unlike TCP, UDP establishes no prior connection state. Each sendto() call produces one self-contained IP packet carrying an 8-byte UDP header.',
    },
    {
      id: 'udp-step-1',
      label: '1. Immediate 0-RTT transmission',
      description:
        'The client kernel prepends SrcPort (2B), DstPort (2B), Length (2B), and Checksum (2B) and hands the packet straight to IP without waiting for a SYN/SYN-ACK round trip.',
      nodeOverrides: { 'app-client': { status: 'active' }, 'network-fabric': { status: 'active' } },
      edgeOverrides: { u1: { animated: true, flow: 'allow' } },
    },
    {
      id: 'udp-step-2',
      label: '2. Discrete message boundary delivered',
      description:
        'The server kernel verifies the 16-bit checksum, matches UDP port 53/443, and hands the exact datagram byte buffer to recvfrom() — never merging two writes together.',
      nodeOverrides: { 'network-fabric': { status: 'active' }, 'udp-server': { status: 'active' } },
      edgeOverrides: { u2: { animated: true, flow: 'allow' } },
    },
    {
      id: 'udp-step-3',
      label: '3. Silent drop with zero kernel retransmission',
      description:
        'When router congestion drops Datagram #2, neither OS kernel notices or retransmits. If the application needs retry (DNS timeout or QUIC per-stream ACK), user-space logic handles it.',
      nodeOverrides: { 'network-fabric': { status: 'error' } },
      edgeOverrides: { u3: { animated: true, flow: 'blocked' } },
    },
    {
      id: 'udp-step-4',
      label: '4. Zero head-of-line blocking for subsequent packets',
      description:
        'Subsequent datagrams and responses are delivered to the application immediately instead of sitting trapped in an OS receive buffer behind the missing packet.',
      nodeOverrides: { 'udp-server': { status: 'active' }, 'app-client': { status: 'active' } },
      edgeOverrides: { u4: { animated: true, flow: 'allow' } },
    },
  ],
};

const portsAndSocketsLesson: LessonBody = {
  learningObjectives: [
    'Explain why Layer 3 IP routing stops at the host NIC and how Layer 4 port numbers demultiplex packets to specific OS processes',
    'Classify IANA 16-bit port ranges (well-known 0–1023, registered 1024–49151, dynamic/ephemeral 49152–65535) and Linux ephemeral port behavior',
    'Explain how the 5-tuple {protocol, srcIP, srcPort, dstIP, dstPort} enables a single server port (:443) to sustain tens of thousands of simultaneous connections',
    'Diagnose bind address bugs (127.0.0.1 vs. 0.0.0.0), EADDRINUSE conflicts, and outbound ephemeral port exhaustion',
  ],
  analogy:
    'An IP address is the street address of a 60-story office building — it gets a courier to the front lobby. A port number is the suite number (`Suite 443` for HTTPS reception, `Suite 5432` for Accounting), and the full 5-tuple is the visitor badge pairing a specific guest’s return office and extension with that suite so thousands of conversations never get mixed up.',
  visualization: socketDemuxScene,
  sections: [
    {
      heading: 'Why Layer 4 Exists: From Host-to-Host to Process-to-Process',
      blocks: [
        {
          type: 'paragraph',
          text: 'Layer 3 (IPv4 and IPv6) solves global host-to-host packet delivery: routers move packets across continents until they reach the network interface matching the destination IP address. Yet a single server or laptop runs dozens of networked programs at the same instant — a browser with 30 tabs, an SSH daemon, a DNS stub resolver, Slack, and a local PostgreSQL container.',
        },
        {
          type: 'paragraph',
          text: 'Once an IP packet arrives at the host NIC, the operating system kernel faces an internal routing question: **which user-space process owns these bytes?** Layer 4 (the Transport Layer) solves this process-to-process multiplexing and demultiplexing problem using **16-bit port numbers** (`0` through `65535`) combined with kernel **sockets**.',
        },
        {
          type: 'list',
          items: [
            '**Multiplexing (Sender):** Gathering outbound chunks from many local application sockets, tagging each segment/datagram with its source and destination port numbers, and handing them down to the shared IP stack.',
            '**Demultiplexing (Receiver):** Inspecting the IP protocol number (`6` = TCP, `17` = UDP) plus header port/IP fields on arriving packets to enqueue payload bytes into the exact matching socket receive buffer.',
            '**Namespace per protocol:** TCP ports and UDP ports are completely separate 16-bit namespaces! Binding `UDP/53` does not block a process from simultaneously binding `TCP/53` on the exact same IP address.',
          ],
        },
      ],
    },
    {
      heading: 'The 16-Bit Port Number Space (0–65535)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Because TCP and UDP store port numbers as unsigned 16-bit integers (`2^16 = 65,536` values), valid ports run from `1` to `65535` (`0` is reserved — passing port `0` to `bind()` asks the OS kernel to pick any free ephemeral port automatically). IANA divides the space into three operational tiers:',
        },
        {
          type: 'comparisonTable',
          headers: ['Port Range', 'IANA Tier', 'OS Privilege & Behavior', 'Canonical Examples'],
          rows: [
            [
              '0 – 1023',
              'Well-Known (System) Ports',
              'Privileged on Unix/Linux: requires `root` or `CAP_NET_BIND_SERVICE` (unless `net.ipv4.ip_unprivileged_port_start` is lowered)',
              '`22` SSH, `53` DNS (UDP+TCP), `67/68` DHCP, `80` HTTP, `123` NTP, `443` HTTPS / QUIC',
            ],
            [
              '1024 – 49151',
              'Registered (User) Ports',
              'Unprivileged: any non-root application user can `bind()` without elevated capabilities',
              '`3000` Node dev, `3306` MySQL, `5432` PostgreSQL, `6379` Redis, `8080` HTTP alt, `9090` Prometheus',
            ],
            [
              '49152 – 65535',
              'Dynamic / Ephemeral Ports',
              'Assigned automatically by the OS kernel for outbound client sockets (Linux defaults `ip_local_port_range` to `32768–60999`)',
              'Short-lived client source ports (`51420`, `58902`, etc.) released after connection close',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Containerized microservices frequently listen on unprivileged registered ports like `:8080` or `:3000` inside the container so the process can run as a non-root UID (`USER 10001`), while a load balancer, Ingress, or Service maps external port `:443` to `:8080`.',
        },
      ],
    },
    {
      heading: 'Sockets, the 5-Tuple, and How Port :443 Serves 10,000+ Clients Simultaneously',
      blocks: [
        {
          type: 'paragraph',
          text: 'One of the most common networking misconceptions is believing that when Client A connects to `192.0.2.50:443`, port `443` is now "occupied" and Client B must use port `444`. In reality, a production NGINX or Envoy node effortlessly holds **50,000+ concurrent HTTPS connections on port `443` alone**.',
        },
        {
          type: 'paragraph',
          text: 'This works because an OS kernel differentiates two distinct kinds of TCP sockets and keys active connections by a **5-tuple**:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'Listening socket vs. three concurrent ESTABLISHED 5-tuple sockets on a single server',
          code: `# 1. Passive Listening Socket (created by socket() -> bind() -> listen())
LISTEN       { proto: TCP, local: 0.0.0.0:443,      remote: *:*,                  fd: 3   }

# 2. Connected Sockets (minted by accept() for each completed handshake)
ESTABLISHED  { proto: TCP, src: 203.0.113.10:51420, dst: 192.0.2.50:443,          fd: 104 }
ESTABLISHED  { proto: TCP, src: 203.0.113.10:51421, dst: 192.0.2.50:443,          fd: 105 }
ESTABLISHED  { proto: TCP, src: 198.51.100.88:51420, dst: 192.0.2.50:443,         fd: 106 }`,
        },
        {
          type: 'list',
          items: [
            '**The 5-Tuple Identity:** `{ Protocol, Source IP, Source Port, Destination IP, Destination Port }`. As long as **at least one** of those five values differs, the OS kernel treats the two flows as completely independent sockets with separate file descriptors and separate send/receive buffers.',
            '**Listening vs. Connected Sockets:** The `LISTEN` socket on `:443` never carries application data itself — it acts as a factory whose SYN/accept queue hands completed connections to `accept()`, returning a brand-new file descriptor (`fd 104`, `fd 105`, …) while `:443` stays open for the next SYN.',
            '**Server Scalability Limit:** On the server side, concurrency on `:443` is bounded by RAM and open file descriptor limits (`ulimit -n`, `fs.file-max`), **not** by the 16-bit port ceiling!',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer Perspective: Where DOES the ~64,000 port ceiling actually bite? On **outbound client / SNAT connections**! When a reverse proxy or Cloud NAT Gateway with a single source IP (`srcIP`) opens connections to a single upstream database or API (`dstIP:dstPort`), four of the five tuple fields (`TCP`, `srcIP`, `dstIP`, `dstPort`) are fixed — leaving only `srcPort` (~28k–64k ephemeral ports) to vary. Fixing SNAT port exhaustion requires connection pooling, adding extra NAT public IPs, or targeting multiple upstream VIPs.',
        },
      ],
    },
    {
      heading: 'Common Failure Modes & Socket Troubleshooting',
      blocks: [
        {
          type: 'list',
          items: [
            '**`EADDRINUSE` (Address already in use):** Another process already holds an incompatible `bind()` on that `{IP, port}` pair (or a recently closed server socket without `SO_REUSEADDR` sits in `TIME_WAIT`). Inspect owning PIDs with `sudo ss -tulpn | grep :8080` or `lsof -i :8080`.',
            '**`127.0.0.1` Loopback Bind Trap:** Frameworks like Flask, Vite, and Redis bind `127.0.0.1` by default for safety. Inside a Docker container or cloud VM, binding `127.0.0.1:3000` accepts packets **only** from that container’s own loopback interface — external traffic arriving on `eth0` gets an immediate TCP `RST`! Services meant to accept network traffic must bind `0.0.0.0` (IPv4 wildcard) or `::` (dual-stack IPv6/IPv4).',
            '**`EADDRNOTAVAIL` (Cannot assign requested address):** Either the config attempts to `bind()` an IP address not present on any local interface, or an outbound client/proxy has exhausted all ephemeral ports (`ip_local_port_range`) toward a specific upstream `{dstIP, dstPort}`.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'DevOps Engineer Perspective: When debugging "my container started healthy in logs, `curl localhost:8080` inside the pod works, yet Kubernetes Service traffic fails with Connection Refused", check `ss -tuln` first — nine times out of ten the app bound `127.0.0.1:8080` instead of `0.0.0.0:8080`.',
        },
      ],
    },
  ],
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-choice-tcp-vs-udp',
      title: 'Evaluate TCP vs. UDP Transport Trade-offs',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-ports-sockets-and-udp-1',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Explain how 5-tuple socket demultiplexing allows one listening port to serve thousands of concurrent clients and identify where ephemeral port limits actually apply',
      prompt:
        'A teammate claims a single Linux web server listening on `0.0.0.0:443` can never accept more than 65,535 simultaneous HTTPS clients because TCP port numbers are 16 bits wide. Why is this claim incorrect?',
      options: [
        {
          id: 'opt-ports-32bit',
          label: 'IPv6 and modern Linux kernels expand TCP header ports from 16 bits to 32 bits automatically under high concurrent connection load',
          correct: false,
          explanation:
            'Both TCP and UDP headers over IPv4 and IPv6 strictly use 16-bit source and destination port fields (`0–65535`).',
        },
        {
          id: 'opt-5tuple-demux',
          label: 'Established TCP sockets key on `{TCP, srcIP, srcPort, dstIP, dstPort}`, so many client endpoints share `dstPort = 443`',
          correct: true,
          explanation:
            'Every distinct `{srcIP, srcPort}` pair produces a unique 5-tuple entry in the server kernel socket table. Each client IP alone has tens of thousands of ephemeral ports available toward `:443`.',
        },
        {
          id: 'opt-server-reassigns-port',
          label: 'After the 3-way handshake on `:443`, the server kernel dynamically moves each client onto an unused ephemeral destination port',
          correct: false,
          explanation:
            'Legacy TFTP did port switching, but TCP/HTTPS never changes server ports mid-connection — every packet for every client continues targeting `dstPort = 443`.',
        },
        {
          id: 'opt-tls-session-id',
          label: 'The Linux kernel inspects TLS Session IDs in incoming records to demultiplex concurrent clients onto separate worker sockets',
          correct: false,
          explanation:
            'Layer 4 socket demultiplexing occurs in the OS kernel before TLS records are ever read by user-space libraries.',
        },
      ],
    },
    {
      id: 'net-kc-ports-sockets-and-udp-2',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective: 'Diagnose loopback bind (`127.0.0.1`) versus wildcard bind (`0.0.0.0`) behavior',
      prompt:
        'Inside a Linux VM (`eth0` IP `10.0.2.15`), `ss -tuln` shows `LISTEN 0 128 127.0.0.1:5000 0.0.0.0:*`. Running `curl http://127.0.0.1:5000` on the VM succeeds, but `curl http://10.0.2.15:5000` from another VM in the same subnet immediately fails with `Connection refused` even though all firewall rules allow port `5000`. What is the root cause?',
      options: [
        {
          id: 'opt-privileged-port',
          label: 'Port `5000` falls inside the privileged system port range requiring `CAP_NET_BIND_SERVICE` before external subnet peers may connect',
          correct: false,
          explanation:
            'Privileged ports are `0–1023`; port `5000` is an unprivileged registered port.',
        },
        {
          id: 'opt-ephemeral-exhaustion',
          label: 'The remote client VM exhausted all outbound ephemeral source ports in `49152–65535` while initiating the handshake toward `10.0.2.15`',
          correct: false,
          explanation:
            'Local ephemeral exhaustion fails on the client `connect()` syscall (`EADDRNOTAVAIL`) rather than receiving a remote `Connection refused` (`RST`).',
        },
        {
          id: 'opt-route-localnet-sysctl',
          label: 'Linux loopback routes return traffic asynchronously across `eth0` unless `sysctl net.ipv4.conf.all.route_localnet=1` is enabled on the host',
          correct: false,
          explanation:
            '`route_localnet` allows external packets routed to `127/8`; here the client targeted `10.0.2.15:5000`, which had no matching `LISTEN` socket on that IP.',
        },
        {
          id: 'opt-loopback-bind',
          label: 'The server bound solely to loopback (`127.0.0.1:5000`), so incoming `SYN` packets targeting `10.0.2.15:5000` trigger `RST`',
          correct: true,
          explanation:
            'A socket bound to `127.0.0.1` only matches destination IP `127.0.0.1`. To accept connections arriving on `eth0` (`10.0.2.15`), the server must bind `10.0.2.15:5000` or wildcard `0.0.0.0:5000`.',
        },
      ],
    },
  ],
};

const udpDatagramsLesson: LessonBody = {
  learningObjectives: [
    'Inspect every field of the fixed 8-byte UDP header and contrast discrete datagram boundaries with TCP byte streams',
    'Explain why UDP omits connection setup, acknowledgments, retransmission, and congestion control at the kernel transport layer',
    'Analyze why DNS, DHCP, live media/WebRTC, and QUIC (HTTP/3) build on UDP rather than TCP',
    'Identify UDP operational pitfalls including IP fragmentation, source-IP spoofing amplification, and stateful firewall timeouts',
  ],
  visualization: udpDatagramExchangeScene,
  sections: [
    {
      heading: 'Inside UDP: A Minimal 8-Byte Wrapper Around IP',
      blocks: [
        {
          type: 'paragraph',
          text: '**User Datagram Protocol (UDP, RFC 768)** is deliberately the thinnest possible transport layer over IP. It adds **process demultiplexing (ports)** and an **integrity checksum**, and nothing else — no connection handshake, no sequence numbers, no acknowledgments, no retransmission timers, and no kernel flow or congestion control.',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'The entire fixed 8-byte UDP header (64 bits total)',
          code: ` 0                   1                   2                   3
 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|          Source Port          |       Destination Port        |  4 bytes
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|            Length             |           Checksum            |  4 bytes
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                     Application Payload ...                   |`,
        },
        {
          type: 'list',
          items: [
            '**Source Port (16 bits) & Destination Port (16 bits):** Identify the sending socket (so replies know where to return) and the target service port.',
            '**Length (16 bits):** Total byte length of the UDP header plus payload (minimum `8` bytes for an empty datagram; theoretical max `65,535` bytes minus IP header, though payloads exceeding Path MTU `~1472` bytes risk IP fragmentation!).',
            '**Checksum (16 bits):** Covers a pseudo-header (source/dest IPs + protocol `17` + UDP length), the UDP header, and payload to catch bit flips in transit. Optional in IPv4 (all zeros disables it), but **strictly mandatory in IPv6** (RFC 8200) because IPv6 removed the Layer 3 header checksum.',
          ],
        },
      ],
    },
    {
      heading: 'Statelessness & Preserved Message Boundaries',
      blocks: [
        {
          type: 'paragraph',
          text: 'Calling UDP "unreliable" sounds like an insult until you examine what UDP trades away to gain four decisive architectural properties:',
        },
        {
          type: 'list',
          items: [
            '**Zero Handshake Latency (0-RTT Transport):** An application sends useful payload in the **very first packet** instead of paying 1 full Round-Trip Time (RTT) for a TCP `SYN`/`SYN-ACK`/`ACK` before sending a single byte.',
            '**Preserved Datagram Boundaries:** UDP is message-oriented (`SOCK_DGRAM`). If a sender calls `sendto()` twice with 120 bytes and 80 bytes, the receiver’s two `recvfrom()` calls receive **120 bytes**, then **80 bytes** — never a merged 200-byte blob or a split 50-byte fragment.',
            '**Zero Kernel Connection State:** A DNS authoritative server handling 500,000 UDP queries per second allocates **zero** per-client socket entries or `TIME_WAIT` timers in kernel RAM.',
            '**No Transport Head-of-Line (HOL) Blocking:** If packet #4 drops in transit, packet #5 is handed to the application the microsecond it arrives instead of stalling inside the OS kernel waiting for packet #4 to be retransmitted.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Because UDP preserves message boundaries, you must supply a `recvfrom()` buffer at least as large as the incoming datagram! If a 1,200-byte UDP datagram arrives and your code reads only 512 bytes without `MSG_PEEK`, the remaining 688 bytes of that datagram are **permanently truncated and discarded** by the OS.',
        },
      ],
    },
    {
      heading: 'Where UDP Wins in Production Systems',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Protocol / Workload', 'Port', 'Why UDP Beats TCP Here', 'How Loss / Ordering Is Handled'],
          rows: [
            [
              'DNS Queries',
              '`UDP/53` (fallback `TCP/53`)',
              'Single-packet query + single-packet reply completes in 1 RTT total instead of 2+ RTTs with TCP handshake/teardown',
              'Stub/recursive resolver retries after timeout; switches to `TCP/53` if `TC=1` truncation flag is set',
            ],
            [
              'DHCP Bootstrap',
              '`UDP/67` & `UDP/68`',
              'New hosts have no IP address yet (`0.0.0.0`) and must broadcast (`255.255.255.255`); TCP strictly forbids broadcast endpoints',
              'Client exponential backoff retry across the DORA state machine',
            ],
            [
              'Live Audio / Video / Gaming (WebRTC, RTP)',
              'Dynamic UDP',
              'In a live voice call or 60Hz game state feed, a packet retransmitted 150ms late is worse than useless — stalling newer frames causes audible freezes',
              'Jitter buffers, forward error correction (FEC), codec concealment, or keyframe refresh',
            ],
            [
              'QUIC & HTTP/3',
              '`UDP/443`',
              'Replaces TCP+TLS with encrypted user-space transport over UDP: 1-RTT/0-RTT setup, independent streams without TCP HOL blocking, and connection migration across Wi-Fi → 5G IP changes',
              'Full per-stream ACKs, retransmission, flow control, and congestion control implemented inside QUIC!',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Common Misconception: "Using UDP means my application cannot have reliability, ordering, or congestion control." False! **QUIC (RFC 9000)** — which powers HTTP/3 across browsers and CDNs — runs over `UDP/443` while delivering full cryptographic security, reliability, and congestion control per stream in user space precisely because OS kernel TCP stacks take years to upgrade across middleboxes.',
        },
      ],
    },
    {
      heading: 'UDP Failure Modes & Operational Risks',
      blocks: [
        {
          type: 'list',
          items: [
            '**IP Fragmentation Cliff:** Unlike TCP (which negotiates MSS to size segments cleanly), an oversized UDP write (`> 1472` bytes on a 1500-byte Ethernet MTU with IPv4) forces IP fragmentation or drops outright if `DF` (Don’t Fragment) is set. Losing **one** IP fragment destroys the entire UDP datagram. Modern UDP protocols like QUIC and DNS EDNS0 clamp UDP payload sizes to `1200–1232` bytes.',
            '**Source IP Spoofing & Amplification DDoS:** Because UDP has no 3-way handshake proving the sender actually owns `srcIP`, an attacker can forge a victim’s IP on a tiny 60-byte UDP request to an open DNS/NTP/memcached reflector, unleashing a 50x larger response flood at the victim.',
            '**NAT & Stateful Firewall Idle Aging:** Even though UDP is stateless on endpoints, stateful firewalls and NAT gateways fabricate pseudo-session entries (`{UDP, srcIP, srcPort, dstIP, dstPort}`) that expire quickly (often `30–120` seconds of silence), requiring long-lived QUIC/WireGuard/VPN tunnels to send periodic keepalives.',
          ],
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-ports-sockets-and-udp-3',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective: 'Explain why HTTP/3 (QUIC) runs over UDP/443 while still providing reliable, encrypted streams',
      prompt:
        'Why did IETF standardize HTTP/3 (QUIC) on top of UDP (`UDP/443`) rather than inventing a brand-new Layer 4 IP protocol number or staying on kernel TCP?',
      options: [
        {
          id: 'opt-hol-and-middleboxes',
          label: 'Middleboxes block unknown IP protocol numbers, while user-space QUIC over UDP eliminates cross-stream TCP HOL stalls',
          correct: true,
          explanation:
            'Middleboxes routinely block unfamiliar IP protocol numbers (protocol != 6 and != 17), whereas `UDP/443` traverses existing NATs/firewalls while allowing QUIC to recover lost packets per stream and combine transport + TLS 1.3 setup into 1 RTT.',
        },
        {
          id: 'opt-no-reliability-needed',
          label: 'Running over UDP lets browsers bypass strict per-stream ordering because HTTP/3 relies on TLS record checksums instead of ACKs',
          correct: false,
          explanation:
            'HTTP/3 still requires 100% reliable, ordered delivery within each HTTP stream; QUIC implements ACKs, retransmission, and congestion control above UDP.',
        },
        {
          id: 'opt-udp-bigger-mtu',
          label: 'Encapsulating HTTP/3 in UDP datagrams raises the effective path MTU above 1,500 bytes across cellular and home broadband links',
          correct: false,
          explanation:
            'Physical/link MTU (`1500` bytes on standard Ethernet) applies equally to IP packets carrying UDP and TCP; oversized UDP datagrams suffer IP fragmentation or `EMSGSIZE` drops.',
        },
        {
          id: 'opt-kernel-quic-state',
          label: 'Operating system kernels already track QUIC stream IDs in `conntrack` tables, giving UDP/443 native kernel zero-copy framing',
          correct: false,
          explanation:
            'QUIC is implemented in user-space libraries (Chrome, NGINX, Envoy, Go) precisely so endpoints avoid multi-year OS kernel TCP upgrade cycles; UDP still uses standard 8-byte ports (`srcPort`/`dstPort`).',
        },
      ],
    },
    {
      id: 'net-kc-ports-sockets-and-udp-4',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Evaluate transport trade-offs for real-time interactive voice/video vs. reliable streams',
      prompt:
        'You are building a real-time browser voice/video conferencing engine with a strict 150 ms mouth-to-ear latency budget over lossy Wi-Fi (2% packet loss, 90 ms RTT). What happens if you stream live audio frames over a single TCP connection instead of UDP/RTP?',
      options: [
        {
          id: 'opt-tcp-drops-audio',
          label: 'TCP detects real-time RTP media timestamps automatically and discards dropped audio frames after a 20 ms jitter threshold',
          correct: false,
          explanation:
            'Standard TCP never skips missing sequence bytes — it retransmits until acknowledged or until the entire connection times out.',
        },
        {
          id: 'opt-tcp-cannot-carry-binary',
          label: 'TCP streams require newline-delimited UTF-8 headers around frames, adding serialization stalls for binary Opus audio packets',
          correct: false,
          explanation:
            'TCP transports arbitrary raw octets; its drawback for live media is head-of-line stall latency, not payload encoding.',
        },
        {
          id: 'opt-tcp-hol-jitter',
          label: 'TCP withholds all later arrived audio packets from the app until the lost segment is retransmitted, causing stalls',
          correct: true,
          explanation:
            'TCP enforces strict in-order byte-stream delivery: even when packets #101–#108 arrive on time, the kernel withholds them from `read()` until missing packet #100 is retransmitted (>180 ms later) and acknowledged.',
        },
        {
          id: 'opt-udp-auto-retransmits',
          label: 'Kernel UDP performs stateless single-packet NACK retransmissions in NIC hardware before delivering audio buffers to WebRTC',
          correct: false,
          explanation:
            'Kernel UDP never retransmits lost datagrams at all.',
        },
      ],
    },
  ],
};

const portsAndTcpLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '20–25 minutes',
  description:
    'Inspect your own workstation’s listening TCP/UDP ports, live 5-tuple established sockets, and remote TCP reachability using standard read-only OS networking tools. Every command runs locally in your own terminal — Engineering Atlas never executes shell commands or auto-verifies local terminal output.',
  learningObjectives: [
    'List local listening TCP and UDP sockets (`0.0.0.0`, `127.0.0.1`, `[::]`) and distinguish wildcard vs. loopback-only binds',
    'Inspect live `ESTABLISHED` 5-tuple connections and observe how your OS allocates high-numbered ephemeral source ports toward remote `:443` servers',
    'Test TCP port reachability against an open port (`example.com:443`) versus a closed loopback port to contrast a successful 3-way handshake with an immediate `Connection refused` (`RST`)',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'ports-sockets-and-udp',
      label: 'Ports, Sockets, and UDP Fundamentals',
      description: 'Understand well-known vs. ephemeral port ranges, `LISTEN` vs. `ESTABLISHED` states, and the 5-tuple socket identity.',
    },
    {
      type: 'tool',
      label: 'Local terminal (Linux/macOS Bash or zsh, or Windows PowerShell)',
      description: 'Uses standard non-privileged OS tools (`ss` / `netstat`, `nc` / `curl` on Linux/macOS; `Get-NetTCPConnection`, `Test-NetConnection` on Windows PowerShell).',
    },
  ],
  content: {
    environment: [
      {
        tool: 'Socket & TCP CLI (`ss`/`netstat` + `nc`/`curl` or PowerShell `NetTCPIP`)',
        installUrl: 'https://man7.org/linux/man-pages/man8/ss.8.html',
        verifyCommand: 'ss --version || netstat -rn | head -n 3',
      },
    ],
    tasks: [
      {
        id: 'task-1-listening-ports',
        title: '1. Enumerate local listening TCP and UDP sockets',
        instructions:
          'List all sockets currently waiting for incoming traffic on your machine using numeric IP and port output (`-n` avoids slow reverse-DNS and `/etc/services` name translation).\n\nCompare `Local Address:Port` values carefully:\n1. Sockets bound to `127.0.0.1:<PORT>`, `127.0.0.53:53` (systemd-resolved stub), or `[::1]:<PORT>` accept connections **only** from your own machine.\n2. Sockets bound to `0.0.0.0:<PORT>` or `[::]:<PORT>` (`*:<PORT>` on macOS) listen on **all** network interfaces (subject to host firewall rules).',
        commands: [
          {
            command: 'ss -tuln || netstat -an | grep -E "LISTEN|udp"',
            platform: 'bash',
            description: 'Show listening (`-l`) TCP (`-t`) and UDP (`-u`) sockets with numeric (`-n`) addresses and ports on Linux (falling back to `netstat` on macOS).',
            platformVariants: {
              bash: 'ss -tuln || netstat -an | grep -E "LISTEN|udp"',
              powershell:
                'Get-NetTCPConnection -State Listen | Select-Object LocalAddress, LocalPort, State, OwningProcess | Sort-Object LocalPort',
            },
            expectedOutput:
              'Netid  State   Recv-Q  Send-Q   Local Address:Port     Peer Address:Port\nudbp   UNCONN  0       0        127.0.0.53%lo:53       0.0.0.0:*\ntcp    LISTEN  0       4096     127.0.0.1:<LOCAL_PORT> 0.0.0.0:*\ntcp    LISTEN  0       128      0.0.0.0:<SERVICE_PORT> 0.0.0.0:*',
          },
        ],
        hints: [
          'Notice how UDP sockets appear as `UNCONN` (unconnected) rather than `LISTEN` in `ss` output because UDP has no connection handshake state machine!',
          'On Windows PowerShell, you can inspect UDP endpoints separately with `Get-NetUDPEndpoint | Select-Object LocalAddress, LocalPort, OwningProcess | Sort-Object LocalPort`.',
        ],
        validationChecklist: [
          'Ran the socket listing command with numeric port output and distinguished TCP (`LISTEN`) from UDP (`UNCONN` / datagram) endpoints',
          'Identified at least one loopback-only listener (`127.0.0.1` or `::1`) versus any wildcard listener (`0.0.0.0` or `::`)',
        ],
      },
      {
        id: 'task-2-established-5-tuples',
        title: '2. Inspect live ESTABLISHED 5-tuple sockets and ephemeral client ports',
        instructions:
          'Now inspect active `ESTABLISHED` TCP connections opened by your browser, IDE, or chat apps. Look at a row where `Peer Address:Port` ends in `:443` (HTTPS):\n- Your `Local Address:Port` shows `<LOCAL_IP>:<EPHEMERAL_PORT>` (typically `32768–65535`).\n- If multiple connections point to the same remote IP and `:443`, verify that each row has a **different** `<EPHEMERAL_PORT>`, keeping every 5-tuple unique.',
        commands: [
          {
            command: 'ss -tan state established | head -n 20 || netstat -an -p tcp | grep ESTABLISHED | head -n 20',
            platform: 'bash',
            description: 'Display up to 20 active ESTABLISHED TCP 5-tuples with numeric local ephemeral ports and remote server ports.',
            platformVariants: {
              bash: 'ss -tan state established | head -n 20 || netstat -an -p tcp | grep ESTABLISHED | head -n 20',
              powershell:
                'Get-NetTCPConnection -State Established | Select-Object LocalAddress, LocalPort, RemoteAddress, RemotePort, State -First 20',
            },
            expectedOutput:
              'Recv-Q  Send-Q   Local Address:Port            Peer Address:Port\n0       0        <LOCAL_IP>:<EPHEMERAL_PORT_1> <REMOTE_IP>:443\n0       0        <LOCAL_IP>:<EPHEMERAL_PORT_2> <REMOTE_IP>:443',
          },
        ],
        hints: [
          'If no `ESTABLISHED` rows appear because your terminal environment is idle, run `curl -s https://example.com > /dev/null` in another tab or proceed to Task 3 first.',
          'Observe `Recv-Q` and `Send-Q`: in `ESTABLISHED` state, a non-zero `Recv-Q` means bytes were already `ACK`ed by your OS kernel TCP stack but have not yet been read by the user-space application!',
        ],
        validationChecklist: [
          'Located at least one `ESTABLISHED` connection and read all 5 tuple components (`TCP`, `<LOCAL_IP>`, `<EPHEMERAL_PORT>`, `<REMOTE_IP>`, `<REMOTE_PORT>`)',
          'Verified that `<EPHEMERAL_PORT>` falls in your OS high dynamic range (`32768–65535`) while `<REMOTE_PORT>` uses a well-known/registered service port such as `443`',
        ],
      },
      {
        id: 'task-3-tcp-connectivity-open-vs-refused',
        title: '3. Test TCP connectivity: Open Port (:443) vs. Closed Loopback Port (RST)',
        instructions:
          'Test a real outbound TCP 3-way handshake to `example.com` on port `443`, then test an unused local loopback port (`127.0.0.1:59999`) to see how fast the kernel responds when no socket is listening.\n\nNotice the dramatic timing contrast: a closed port on a reachable host fails **instantly (< 5 ms)** with `Connection refused` because the kernel immediately sends a `TCP RST` packet, whereas a firewall drop hangs until timeout!',
        commands: [
          {
            command: 'nc -vz -w 5 example.com 443 || curl -Iv --connect-timeout 5 https://example.com 2>&1 | grep -E "Connected to|Trying"',
            platform: 'bash',
            description: 'Verify TCP 3-way handshake completion to `example.com:443` using netcat (`nc -vz`) or `curl -Iv` fallback.',
            platformVariants: {
              bash: 'nc -vz -w 5 example.com 443 || curl -Iv --connect-timeout 5 https://example.com 2>&1 | grep -E "Connected to|Trying"',
              powershell: 'Test-NetConnection -ComputerName example.com -Port 443',
            },
            expectedOutput:
              'Connection to example.com (<REMOTE_IP>) 443 port [tcp/https] succeeded!',
          },
          {
            command: 'nc -vz 127.0.0.1 59999 || curl -v --connect-timeout 3 http://127.0.0.1:59999',
            platform: 'bash',
            description: 'Attempt a TCP handshake to closed local port `127.0.0.1:59999` to observe immediate `Connection refused` (`TCP RST`).',
            platformVariants: {
              bash: 'nc -vz 127.0.0.1 59999 || curl -v --connect-timeout 3 http://127.0.0.1:59999',
              powershell: 'Test-NetConnection -ComputerName 127.0.0.1 -Port 59999',
            },
            expectedOutput:
              'nc: connect to 127.0.0.1 port 59999 (tcp) failed: Connection refused',
          },
        ],
        hints: [
          'In PowerShell `Test-NetConnection`, look for `TcpTestSucceeded : True` on `example.com:443` versus `WARNING: TCP connect to (127.0.0.1 : 59999) failed` and `TcpTestSucceeded : False`.',
          'Never scan arbitrary third-party hosts or port ranges without authorization — testing single port `443` on IANA-reserved `example.com` and local `127.0.0.1` is completely benign.',
        ],
        validationChecklist: [
          'Confirmed TCP port `443` on `example.com` completed a 3-way handshake (`succeeded!` / `Connected to` / `TcpTestSucceeded : True`)',
          'Observed immediate `Connection refused` (`TcpTestSucceeded : False`) against closed port `127.0.0.1:59999` and connected that symptom to a kernel `TCP RST` reply',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'ts-ss-macos',
        symptom: '`ss: command not found` on macOS',
        likelyCause:
          '`ss` (socket statistics) is part of Linux `iproute2`. macOS uses BSD `netstat` and `lsof -i -P -n`.',
        diagnosticCommand: 'lsof -iTCP -sTCP:LISTEN -P -n',
        resolution:
          'Use the built-in fallback `netstat -an -p tcp` or run `lsof -i -P -n` on macOS (`-P` keeps port numbers numeric, `-n` skips DNS reverse lookups).',
      },
      {
        id: 'ts-nc-missing',
        symptom: '`nc: command not found` on minimal Linux or Git Bash',
        likelyCause: 'Netcat (`netcat-openbsd` or `nmap-ncat`) is not pre-installed on all minimal distributions.',
        diagnosticCommand: 'command -v curl',
        resolution:
          'Use `curl -Iv --connect-timeout 5 https://example.com` — `curl -v` prints `* Trying <IP>:443...` followed by `* Connected to example.com (<IP>) port 443` the instant the TCP 3-way handshake succeeds!',
      },
      {
        id: 'ts-outbound-443-proxy',
        symptom: '`nc -vz example.com 443` times out on a locked-down corporate workstation even though web browsing works',
        likelyCause:
          'Corporate networks sometimes block direct outbound `:443` from workstations and require traffic to traverse an explicit HTTP `CONNECT` forward proxy (`HTTPS_PROXY`).',
        diagnosticSteps: [
          'Check `env | grep -i proxy` (Bash) or `netsh winhttp show proxy` (PowerShell) to see if a forward proxy is configured.',
          'Run `curl -Iv https://example.com` (which automatically honors `HTTPS_PROXY`) and observe `Connected to <PROXY_HOST> port <PROXY_PORT>`.',
        ],
        resolution:
          'If behind a mandatory corporate forward proxy, inspect your TCP handshake to the proxy socket or test against a local listening port from Task 1.',
      },
    ],
    cleanupInstructions:
      'No cleanup is required. All socket inspection commands (`ss`, `netstat`, `Get-NetTCPConnection`) are strictly read-only, and single-connection checks with `nc -vz` / `curl -Iv` / `Test-NetConnection` close immediately upon completion.',
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-ports-sockets-and-udp': portsAndSocketsLesson,
    'net-udp-datagrams-and-use-cases': udpDatagramsLesson,
  },
  labs: {
    'net-lab-ports-and-tcp': portsAndTcpLab,
  },
  simulations: {},
};

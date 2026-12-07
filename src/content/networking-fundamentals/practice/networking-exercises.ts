import type { PracticeExercise } from '../../../engines/practice/types';

// Networking Fundamentals practice exercises covering all 9 Practice Engine modalities.
// Loaded lazily via src/content/practice-loaders.ts — never imported eagerly.

export const networkingPracticeExercises: Record<string, PracticeExercise> = {
  'net-practice-matching-osi-layers': {
    id: 'net-practice-matching-osi-layers',
    type: 'matching',
    title: 'Map Real Network Mechanisms to OSI Layers',
    instructions:
      'Match each concrete protocol mechanism, header artifact, or network device operation to its primary OSI model layer.',
    difficulty: 'beginner',
    learningObjective: 'Associate physical signaling, switching, routing, transport multiplexing, TLS presentation, and HTTP proxying with their primary OSI layers',
    prompts: [
      {
        id: 'physical-signaling',
        label: 'Optical light pulses, copper voltage levels, and SFP+ transceiver link state',
      },
      {
        id: 'ethernet-switching',
        label: 'Ethernet frame encapsulation, FCS check, and L2 switch MAC address table forwarding',
      },
      {
        id: 'ip-routing',
        label: 'IPv4/IPv6 packet header, TTL hop decrement, and router longest-prefix match (LPM)',
      },
      {
        id: 'tcp-multiplexing',
        label: 'TCP segment sequencing, sliding-window flow control, and port multiplexing',
      },
      {
        id: 'tls-presentation',
        label: 'TLS record encryption, cipher negotiation, and X.509 certificate presentation',
      },
      {
        id: 'http-reverse-proxy',
        label: 'HTTP/2 request parsing, Host/path routing, and L7 reverse-proxy load balancing',
      },
    ],
    targets: [
      { id: 'layer-4', label: 'Layer 4 — Transport' },
      { id: 'layer-1', label: 'Layer 1 — Physical' },
      { id: 'layer-7', label: 'Layer 7 — Application' },
      { id: 'layer-2', label: 'Layer 2 — Data Link' },
      { id: 'layer-6', label: 'Layer 6 — Presentation' },
      { id: 'layer-3', label: 'Layer 3 — Network' },
    ],
    expectedPairs: {
      'physical-signaling': 'layer-1',
      'ethernet-switching': 'layer-2',
      'ip-routing': 'layer-3',
      'tcp-multiplexing': 'layer-4',
      'tls-presentation': 'layer-6',
      'http-reverse-proxy': 'layer-7',
    },
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Follow the Protocol Data Unit (PDU) progression up the stack: raw bits (L1) → Ethernet frames/MACs (L2) → IP packets/prefixes (L3) → TCP segments/ports (L4).',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'In the classical OSI reference model, cryptographic representation and encoding sit at Layer 6 (Presentation), whereas HTTP semantics and path-aware reverse proxies operate at Layer 7 (Application).',
      },
    ],
    explanation:
      'Layer 1 transmits physical symbols over fiber or copper; Layer 2 switches Ethernet frames within a local broadcast domain using MAC tables; Layer 3 routes IP packets across subnets via longest-prefix match; Layer 4 multiplexes host-to-host streams via ports and sequence numbers; Layer 6 handles data representation and encryption concerns (modeled in user-space TLS libraries in TCP/IP); and Layer 7 interprets application protocols such as HTTP.',
  },

  'net-practice-fill-blank-cidr-subnet': {
    id: 'net-practice-fill-blank-cidr-subnet',
    type: 'fill-blank',
    title: 'Calculate IPv4 CIDR Subnet Boundaries (/26)',
    instructions:
      'Given the IPv4 CIDR block `192.168.10.0/26` under standard RFC IPv4 subnetting rules (before any cloud-provider extra reservations), fill in the dotted-decimal subnet mask, broadcast address, first usable host IP, and usable host count.',
    difficulty: 'beginner',
    learningObjective: 'Derive subnet mask, address boundaries, and usable host capacity from a CIDR prefix length',
    language: 'text',
    template: `CIDR Block:          192.168.10.0/26
Network Address:     192.168.10.0
Subnet Mask:         {{subnetMask}}
First Usable Host:   {{firstUsableHost}}
Last Usable Host:    192.168.10.62
Broadcast Address:   {{broadcastAddress}}
Usable Host Count:   {{usableHostCount}}`,
    blanks: [
      {
        id: 'subnetMask',
        label: 'Dotted-decimal subnet mask',
        placeholder: '255.255.255.x',
        acceptedValues: ['255.255.255.192'],
      },
      {
        id: 'firstUsableHost',
        label: 'First usable host IPv4 address',
        placeholder: '192.168.10.x',
        acceptedValues: ['192.168.10.1'],
      },
      {
        id: 'broadcastAddress',
        label: 'Directed broadcast IPv4 address',
        placeholder: '192.168.10.x',
        acceptedValues: ['192.168.10.63'],
      },
      {
        id: 'usableHostCount',
        label: 'Usable host count (standard IPv4)',
        placeholder: 'e.g. 62',
        acceptedValues: ['62'],
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'A `/26` prefix leaves `32 - 26 = 6` host bits, giving a block size of `2^6 = 64` total addresses (`192.168.10.0` through `192.168.10.63`).',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Two leading 1-bits in the fourth octet (`11000000` in binary) equal `128 + 64 = 192`. Subtract the network address (`.0`) and broadcast address (`.63`) from `64` to find the usable host count.',
      },
    ],
    explanation:
      'With 26 network bits and 6 host bits, `192.168.10.0/26` spans 64 addresses (`.0` to `.63`) with mask `255.255.255.192`. Reserving `.0` (network identifier) and `.63` (directed broadcast) leaves `192.168.10.1` through `192.168.10.62` — 62 usable hosts under standard IPv4 rules (note that AWS VPC and Azure VNet reserve 3 additional IPs per subnet, leaving 59 usable in cloud subnets).',
  },

  'net-practice-ordering-packet-journey': {
    id: 'net-practice-ordering-packet-journey',
    type: 'ordering',
    title: 'Order a Cold-Cache HTTPS Request Across the Wire',
    instructions:
      'A workstation with cold DNS and ARP caches sends `GET https://api.example.com/orders` to a remote internet server. Assuming the host queries its on-subnet DNS forwarder first, arrange the chronological wire exchanges from start to finish.',
    difficulty: 'intermediate',
    learningObjective: 'Sequence name resolution, L2 gateway discovery, TCP connection setup, TLS negotiation, and encrypted HTTP exchange',
    items: [
      {
        id: 'tls-handshake',
        label: 'TLS 1.3 handshake (ClientHello / ServerHello) and X.509 server certificate verification',
      },
      {
        id: 'arp-gateway',
        label: 'ARP Request and ARP Reply to learn the local default gateway MAC address',
      },
      {
        id: 'http-exchange',
        label: 'Encrypted HTTP GET /orders request and 200 OK response carried inside TLS records',
      },
      {
        id: 'dns-lookup',
        label: 'Recursive DNS query via the local forwarder to resolve api.example.com to a remote IP',
      },
      {
        id: 'tcp-handshake',
        label: 'TCP three-way handshake (SYN, SYN-ACK, ACK) to destination port 443',
      },
    ],
    acceptedOrders: [
      ['dns-lookup', 'arp-gateway', 'tcp-handshake', 'tls-handshake', 'http-exchange'],
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Before the OS kernel can decide whether the destination IP is local or remote (and before it sends any TCP SYN), it must know the server IP address and next-hop Layer 2 MAC address.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'TLS 1.3 rides over an already-established reliable TCP byte stream (port 443), and the HTTP `GET /orders` path is never transmitted in cleartext prior to TLS key derivation.',
      },
    ],
    explanation:
      'First, DNS resolves `api.example.com` into its destination IP. Second, the host compares that IP against its subnet mask, determines the target is off-link, and uses ARP to resolve its local default gateway MAC so Ethernet frames can reach the router. Third, TCP completes `SYN` → `SYN-ACK` → `ACK` on port 443. Fourth, TLS 1.3 negotiates ephemeral keys and validates the X.509 certificate chain. Finally, the encrypted HTTP `GET /orders` request and `200 OK` response flow inside TLS application-data records.',
  },

  'net-practice-choice-tcp-vs-udp': {
    id: 'net-practice-choice-tcp-vs-udp',
    type: 'choice',
    title: 'Evaluate TCP Reliability Boundaries and UDP Trade-Offs',
    instructions:
      'Select every statement that accurately describes how TCP acknowledgments, connection resets, timeouts, and UDP datagrams behave in production systems.',
    difficulty: 'intermediate',
    learningObjective: 'Distinguish OS-kernel TCP delivery guarantees from application-level persistence, RST vs. drop timeouts, and UDP head-of-line trade-offs',
    selectionMode: 'multiple',
    allowPartialCredit: true,
    options: [
      {
        id: 'tcp-ack-kernel-buffer',
        label: 'A TCP ACK confirms that bytes reached the remote OS kernel receive buffer, not that the application process read or committed the request.',
        correct: true,
        explanation:
          'The kernel network stack acknowledges segments as soon as they land in `SO_RCVBUF`; if the user-space process crashes before persisting data, an application-level acknowledgment or idempotency check is still required.',
      },
      {
        id: 'rst-vs-silent-drop',
        label: 'An inbound TCP RST triggers an immediate Connection Refused error, whereas a silent firewall packet drop causes repeated SYN retransmissions and a timeout.',
        correct: true,
        explanation:
          'Closed ports without a firewall (or active reject rules) send `RST, ACK` so callers fail fast; stateful firewalls with silent `DROP` policies elicit no reply, forcing exponential backoff.',
      },
      {
        id: 'udp-zero-handshake-hol',
        label: 'UDP incurs zero connection-setup RTT and avoids transport-layer head-of-line blocking across independent datagrams.',
        correct: true,
        explanation:
          'Because UDP does not enforce a single ordered byte stream in the kernel, one lost packet does not stall delivery of subsequent datagrams — a key reason DNS, real-time media, and HTTP/3 (QUIC) build atop UDP.',
      },
      {
        id: 'tcp-ack-means-db-commit',
        label: 'Receiving a TCP ACK for an HTTP POST body guarantees the backend database transaction succeeded on disk.',
        correct: false,
        explanation:
          'TCP operates strictly at Layer 4 between OS kernels; only an explicit Layer 7 HTTP status response (such as `200` or `201`) reflects application and storage processing.',
      },
      {
        id: 'udp-omits-ports',
        label: 'Because UDP is connectionless, UDP headers omit source and destination port numbers and address processes by IP alone.',
        correct: false,
        explanation:
          'Every UDP header still carries a 16-bit source port and 16-bit destination port (plus length and checksum) so the OS kernel can demultiplex datagrams to the right socket.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Ask where the Layer 4 TCP state machine lives (inside the OS kernel) versus where HTTP handlers and database commits run (in user space).',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Both TCP and UDP are Layer 4 transport protocols that multiplex sockets via 16-bit port numbers; they differ in statefulness, ordering, and retransmission.',
      },
    ],
    explanation:
      'TCP provides reliable, ordered kernel-to-kernel byte delivery, fast closed-port signaling via `RST`, and congestion/flow control — at the cost of a 1-RTT handshake and stream-wide head-of-line blocking when a segment drops. UDP keeps a minimal 8-byte port-multiplexed header with zero handshake and no kernel retransmission, shifting reliability or stream independence to the application or QUIC.',
  },

  'net-practice-cli-dns-lookup': {
    id: 'net-practice-cli-dns-lookup',
    type: 'cli-command',
    title: 'Query an IPv4 A Record Tersely with dig',
    instructions:
      'Write a `dig` command using positional arguments (do not use `-t` or `-q` flags) that queries the `A` record for `api.example.com` and outputs only the terse answer values via `+short`.',
    difficulty: 'beginner',
    learningObjective: 'Construct a script-friendly dig DNS lookup command for IPv4 A records using +short',
    placeholder: 'dig ...',
    spec: {
      executable: 'dig',
      requiredArgs: ['api.example.com', 'A', '+short'],
      orderedArgs: false,
      forbiddenFlags: ['-x'],
    },
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Start with the `dig` executable and pass the domain `api.example.com`, record type `A`, and query option `+short` as space-separated tokens.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Unlike hyphenated POSIX flags, `dig` query modifiers begin with a plus sign (`+short`) rather than `-short` or `--short`.',
      },
    ],
    explanation:
      '`dig api.example.com A +short` queries the configured recursive resolver for IPv4 `A` records of `api.example.com` and suppresses the header, question, authority, and query-time sections so scripts and operators immediately see the resolved IPv4 address(es).',
  },

  'net-practice-cli-curl-tls-headers': {
    id: 'net-practice-cli-curl-tls-headers',
    type: 'cli-command',
    title: 'Inspect HTTPS Response Headers and TLS Handshake with curl',
    instructions:
      'Write a `curl` command with separate flags (not combined short flags) that fetches only HTTP response headers (`-I` or `--head`) while printing verbose TLS handshake and certificate diagnostics (`-v` or `--verbose`) for `https://api.example.com`, without disabling TLS certificate verification.',
    difficulty: 'beginner',
    learningObjective: 'Combine curl header-only and verbose flags to inspect TLS negotiation and HTTP response headers safely',
    placeholder: 'curl ...',
    spec: {
      executable: 'curl',
      requiredFlags: [
        {
          names: ['-I', '--head'],
          description: 'headers-only HEAD request (`-I` or `--head`)',
        },
        {
          names: ['-v', '--verbose'],
          description: 'verbose connection and TLS handshake trace (`-v` or `--verbose`)',
        },
      ],
      forbiddenFlags: ['-k', '--insecure'],
      requiredArgs: ['https://api.example.com'],
    },
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Pass `-I` (or `--head`) and `-v` (or `--verbose`) as separate space-delimited flags alongside the exact URL `https://api.example.com`.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Never pass `-k` or `--insecure` when diagnosing certificate validity — you want `curl` to verify the server certificate chain against the CA bundle.',
      },
    ],
    explanation:
      '`curl -I -v https://api.example.com` prints the resolved IP, TCP connection setup, TLS `ClientHello`/`ServerHello` cipher suite, X.509 subject/SAN/issuer verification, ALPN protocol selection (`h2` or `http/1.1`), and the response headers without downloading a response body.',
  },

  'net-practice-json-firewall-rules': {
    id: 'net-practice-json-firewall-rules',
    type: 'json-config',
    title: 'Harden an Overly Permissive Cloud Security Group Policy',
    instructions:
      'Harden the Security Group JSON policy while preserving the order of the three `ingress` entries: (1) change `defaultInboundPolicy` to `"deny"`, (2) update `ingress[0]` (`https-public`) to allow TCP port `443` from `"0.0.0.0/0"`, (3) restrict `ingress[1]` (`ssh-bastion`, TCP port `22`) to `"10.20.0.0/16"`, and (4) restrict `ingress[2]` (`postgres-app-tier`, TCP port `5432`) to `"10.20.2.0/24"`.',
    difficulty: 'intermediate',
    learningObjective: 'Apply least-privilege CIDR scoping and default-deny posture to stateful cloud firewall rules',
    starterJson: `{
  "securityGroupName": "prod-app-sg",
  "defaultInboundPolicy": "allow",
  "ingress": [
    {
      "name": "https-public",
      "protocol": "tcp",
      "port": 80,
      "sourceCidr": "0.0.0.0/0"
    },
    {
      "name": "ssh-bastion",
      "protocol": "tcp",
      "port": 22,
      "sourceCidr": "0.0.0.0/0"
    },
    {
      "name": "postgres-app-tier",
      "protocol": "tcp",
      "port": 5432,
      "sourceCidr": "0.0.0.0/0"
    }
  ]
}`,
    rules: [
      {
        id: 'sg-default-deny',
        path: 'defaultInboundPolicy',
        operator: 'equals',
        expected: 'deny',
        message: 'Set `defaultInboundPolicy` to `"deny"` so unmatched inbound traffic is dropped.',
      },
      {
        id: 'sg-https-proto',
        path: 'ingress[0].protocol',
        operator: 'equals',
        expected: 'tcp',
        message: 'Keep `ingress[0].protocol` set to `"tcp"`.',
      },
      {
        id: 'sg-https-port',
        path: 'ingress[0].port',
        operator: 'equals',
        expected: 443,
        message: 'Update `ingress[0].port` (`https-public`) to numeric `443`.',
      },
      {
        id: 'sg-https-cidr',
        path: 'ingress[0].sourceCidr',
        operator: 'equals',
        expected: '0.0.0.0/0',
        message: 'Keep `ingress[0].sourceCidr` set to `"0.0.0.0/0"` for public HTTPS ingress.',
      },
      {
        id: 'sg-ssh-port',
        path: 'ingress[1].port',
        operator: 'equals',
        expected: 22,
        message: 'Keep `ingress[1].port` (`ssh-bastion`) set to numeric `22`.',
      },
      {
        id: 'sg-ssh-cidr',
        path: 'ingress[1].sourceCidr',
        operator: 'equals',
        expected: '10.20.0.0/16',
        message: 'Restrict `ingress[1].sourceCidr` (SSH) from `"0.0.0.0/0"` to `"10.20.0.0/16"`.',
      },
      {
        id: 'sg-pg-port',
        path: 'ingress[2].port',
        operator: 'equals',
        expected: 5432,
        message: 'Keep `ingress[2].port` (`postgres-app-tier`) set to numeric `5432`.',
      },
      {
        id: 'sg-pg-cidr',
        path: 'ingress[2].sourceCidr',
        operator: 'equals',
        expected: '10.20.2.0/24',
        message: 'Restrict `ingress[2].sourceCidr` (PostgreSQL) to the app subnet `"10.20.2.0/24"`.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Only public edge HTTPS (`443`) belongs on `"0.0.0.0/0"`; management ports (`22`) and data-store ports (`5432`) must never be exposed to the open internet.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Keep port numbers unquoted JSON integers (`443`, `22`, `5432`) and CIDR blocks double-quoted strings (`"10.20.0.0/16"`, `"10.20.2.0/24"`).',
      },
    ],
    explanation:
      'Production cloud Security Groups rely on an implicit default-deny baseline plus narrow allow rules: public clients reach only TLS port `443`, administrative access (`22`) is restricted to a bastion or VPN CIDR (`10.20.0.0/16`), and database ingress (`5432`) is scoped strictly to the application tier subnet (`10.20.2.0/24`).',
  },

  'net-practice-debugging-broken-route': {
    id: 'net-practice-debugging-broken-route',
    type: 'debugging',
    title: 'Debug Outbound Timeouts in a Private Cloud Subnet',
    instructions:
      'Instances in `private-app-subnet` (`10.20.2.0/24`) pass internal VPC health checks on port `8080`, yet every outbound HTTPS request to external container registries times out during TCP `SYN` retransmission. Inspect the network diagnostic snapshot, identify the root cause, and fix the private subnet route table JSON.',
    difficulty: 'advanced',
    learningObjective: 'Diagnose private-subnet default route misconfigurations and distinguish Internet Gateway vs. NAT Gateway behavior',
    artifact: {
      language: 'text',
      caption: 'VPC Subnet & Socket Diagnostic Snapshot (private-app-subnet)',
      code: `Subnet:            private-app-subnet (10.20.2.0/24)
Instance NIC:      10.20.2.18 (PublicIpAddress: null)
App Listener Bind: 0.0.0.0:8080 (intra-VPC probes from 10.20.1.10 -> 200 OK)
Available VPC Gateways:
  - igw-prod-01    Internet Gateway (1:1 NAT only for NICs with a public IPv4)
  - nat-gw-pub-01  NAT Gateway in public subnet 10.20.1.0/24 (has Elastic IP)
Outbound Test:
  curl -I -v https://registry-1.docker.io
  * Trying 54.192.88.14:443...
  * connect to 54.192.88.14 port 443 failed: Connection timed out`,
    },
    diagnosisPrompt: 'Why do outbound internet connections from `10.20.2.18` time out while intra-VPC traffic succeeds?',
    diagnosisOptions: [
      {
        id: 'igw-drops-private-only-ip',
        label: 'The private route table points `0.0.0.0/0` to Internet Gateway `igw-prod-01`, which drops traffic from instances lacking a public IPv4 address instead of routing through `nat-gw-pub-01`.',
        correct: true,
        explanation:
          'An Internet Gateway only performs 1:1 address translation for NICs that have an associated public IPv4 address. Private-only instances (`PublicIpAddress: null`) must send `0.0.0.0/0` egress to a NAT Gateway (`nat-gw-pub-01`) placed in a public subnet.',
      },
      {
        id: 'listener-bind-loopback',
        label: 'The service bound its TCP listener to `127.0.0.1:8080`, preventing the kernel from opening outbound ephemeral sockets.',
        correct: false,
        explanation:
          'The diagnostic snapshot shows `App Listener Bind: 0.0.0.0:8080` serving intra-VPC probes cleanly, and server listener bind addresses do not block outbound client sockets.',
      },
      {
        id: 'local-route-shadows-default',
        label: 'The `10.20.0.0/16 -> local` route overrides `0.0.0.0/0` under longest-prefix match and blackholes packets to `54.192.88.14`.',
        correct: false,
        explanation:
          '`54.192.88.14` does not match the `10.20.0.0/16` prefix at all, so longest-prefix matching selects the fallback `0.0.0.0/0` default route.',
      },
    ],
    fix: {
      kind: 'json-config',
      starterCode: `{
  "routeTableId": "rtb-private-app",
  "subnetCidr": "10.20.2.0/24",
  "routes": [
    {
      "destinationCidr": "10.20.0.0/16",
      "target": "local"
    },
    {
      "destinationCidr": "0.0.0.0/0",
      "target": "igw-prod-01"
    }
  ]
}`,
      rules: [
        {
          id: 'rt-id',
          path: 'routeTableId',
          operator: 'equals',
          expected: 'rtb-private-app',
          message: 'Keep `routeTableId` set to `"rtb-private-app"`.',
        },
        {
          id: 'rt-local-cidr',
          path: 'routes[0].destinationCidr',
          operator: 'equals',
          expected: '10.20.0.0/16',
          message: 'Preserve the VPC local route prefix `"10.20.0.0/16"` at `routes[0].destinationCidr`.',
        },
        {
          id: 'rt-local-target',
          path: 'routes[0].target',
          operator: 'equals',
          expected: 'local',
          message: 'Keep `routes[0].target` set to `"local"` for intra-VPC routing.',
        },
        {
          id: 'rt-default-cidr',
          path: 'routes[1].destinationCidr',
          operator: 'equals',
          expected: '0.0.0.0/0',
          message: 'Keep the default route destination `"0.0.0.0/0"` at `routes[1].destinationCidr`.',
        },
        {
          id: 'rt-default-target',
          path: 'routes[1].target',
          operator: 'equals',
          expected: 'nat-gw-pub-01',
          message: 'Point `routes[1].target` (`0.0.0.0/0`) to `"nat-gw-pub-01"` so private instances use stateful SNAT.',
        },
      ],
    },
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Check `Instance NIC: 10.20.2.18 (PublicIpAddress: null)` in the snapshot — what happens when a packet with only an RFC 1918 source IP reaches an Internet Gateway directly?',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Keep `routes[0]` (`"10.20.0.0/16" -> "local"`) intact and update `routes[1].target` from `"igw-prod-01"` to `"nat-gw-pub-01"`.',
      },
    ],
    explanation:
      'Intra-VPC probes (`10.20.1.10 -> 10.20.2.18:8080`) match the `/16` `local` route and succeed without leaving the VPC. External traffic (`54.192.88.14`) falls back to `0.0.0.0/0`; pointing that route to `nat-gw-pub-01` rewrites private source IPs to the NAT Gateway Elastic IP on egress and translates return segments back to `10.20.2.18`.',
  },

  'net-practice-yaml-k8s-service-selector': {
    id: 'net-practice-yaml-k8s-service-selector',
    type: 'yaml-config',
    title: 'Fix a Broken Kubernetes Service Selector and TargetPort',
    instructions:
      'Healthy backend Pods carry labels `app: payments-api` and `tier: backend` and listen on `containerPort: 8080`, while callers inside the cluster send HTTP traffic to `http://payments-svc:80`. Update the `Service` YAML manifest so `spec.selector` matches both Pod labels and `spec.ports[0].targetPort` forwards traffic to numeric port `8080` (keeping Service `port: 80` and `protocol: TCP`).',
    difficulty: 'intermediate',
    learningObjective: 'Align Kubernetes Service label selectors and targetPort mappings with backend Pod labels and container ports',
    starterYaml: `apiVersion: v1
kind: Service
metadata:
  name: payments-svc
spec:
  type: ClusterIP
  selector:
    app: payments
    tier: frontend
  ports:
    - protocol: TCP
      port: 80
      targetPort: 80
`,
    rules: [
      {
        id: 'svc-api',
        path: 'apiVersion',
        operator: 'equals',
        expected: 'v1',
        message: 'Keep `apiVersion` set to `v1`.',
      },
      {
        id: 'svc-kind',
        path: 'kind',
        operator: 'equals',
        expected: 'Service',
        message: 'Keep `kind` set to `Service`.',
      },
      {
        id: 'svc-name',
        path: 'metadata.name',
        operator: 'equals',
        expected: 'payments-svc',
        message: 'Keep `metadata.name` set to `payments-svc` so caller DNS URLs stay valid.',
      },
      {
        id: 'svc-selector-app',
        path: 'spec.selector.app',
        operator: 'equals',
        expected: 'payments-api',
        message: 'Set `spec.selector.app` to `payments-api` to match the backend Pod label.',
      },
      {
        id: 'svc-selector-tier',
        path: 'spec.selector.tier',
        operator: 'equals',
        expected: 'backend',
        message: 'Set `spec.selector.tier` to `backend` to match the backend Pod label.',
      },
      {
        id: 'svc-port-proto',
        path: 'spec.ports[0].protocol',
        operator: 'equals',
        expected: 'TCP',
        message: 'Keep `spec.ports[0].protocol` set to `TCP`.',
      },
      {
        id: 'svc-port',
        path: 'spec.ports[0].port',
        operator: 'equals',
        expected: 80,
        message: 'Keep Service `spec.ports[0].port` set to numeric `80` for callers.',
      },
      {
        id: 'svc-target-port',
        path: 'spec.ports[0].targetPort',
        operator: 'equals',
        expected: 8080,
        message: 'Set `spec.ports[0].targetPort` to numeric `8080` to match the Pod `containerPort`.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Kubernetes populates `EndpointSlice` targets only when *every* key-value pair under `spec.selector` matches a Ready Pod (`app: payments-api` and `tier: backend`).',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: '`port: 80` is the virtual ClusterIP port clients dial; `targetPort: 8080` (unquoted integer) is the destination port inside the Pod network namespace after DNAT.',
      },
    ],
    explanation:
      'A Kubernetes `ClusterIP` Service decouples the virtual client port (`port: 80`) from the container listener (`targetPort: 8080`). When `spec.selector` matches `app: payments-api` and `tier: backend`, the EndpointSlice controller registers Ready Pod IPs and `kube-proxy` (or eBPF) programs node-level DNAT rules from `ClusterIP:80` to `PodIP:8080`.',
  },

  'net-practice-scenario-cloud-egress': {
    id: 'net-practice-scenario-cloud-egress',
    type: 'scenario-decision',
    title: 'Design Outbound Internet Egress for Private-Subnet Workloads',
    instructions:
      'Choose the cloud network architecture that satisfies every security and connectivity constraint below.',
    difficulty: 'intermediate',
    learningObjective: 'Design stateful NAT Gateway and route-table topologies for private-subnet outbound internet access',
    scenario:
      'Your engineering team operates payment-processing VMs and container nodes inside private subnets (`10.40.16.0/20` and `10.40.32.0/20`). Workloads must download OS security updates and container images over HTTPS (`443`) from public internet endpoints, while PCI-aligned network controls prohibit public IPv4 addresses on worker NICs and forbid unsolicited inbound connections from the internet.',
    constraints: [
      'Worker VMs and nodes must hold only RFC 1918 private IPv4 addresses (zero public IPs attached to compute interfaces).',
      'Outbound HTTPS connections initiated from private subnets to external package and image registries must succeed reliably.',
      'Unsolicited inbound packets initiated from the public internet must have no routable path to private compute nodes.',
    ],
    options: [
      {
        id: 'direct-igw-route',
        label: 'Point the private subnet route table `0.0.0.0/0` directly to an Internet Gateway without public IPs',
        summary: 'Attach an Internet Gateway to the VPC and route private-subnet `0.0.0.0/0` traffic straight to it.',
        correct: false,
        reasoning:
          'An Internet Gateway does not perform many-to-one SNAT for private-only instances; packets leaving NICs without an associated public IPv4 address are dropped.',
      },
      {
        id: 'public-ip-plus-stateless-nacl',
        label: 'Assign public IPv4 addresses to worker NICs and block inbound ports 22/80/443 with a Network ACL',
        summary: 'Place workers on a public route table and use stateless subnet NACLs to filter inbound ports.',
        correct: false,
        reasoning:
          'Violates the zero-public-IP constraint, exposes worker IPs if an ephemeral port rule is broad, or breaks outbound HTTPS return traffic if stateless NACLs block inbound ephemeral ports (`1024–65535`).',
      },
      {
        id: 'public-nat-gw-plus-private-route',
        label: 'Deploy NAT Gateways in public subnets and route private-subnet `0.0.0.0/0` traffic to the NAT Gateway',
        summary:
          'Place managed NAT Gateways (with Elastic/Public IPs) in public subnets whose `0.0.0.0/0` route targets the Internet Gateway, and set the private subnet route table `0.0.0.0/0` target to the NAT Gateway.',
        correct: true,
        reasoning:
          'Stateful SNAT rewrites private worker IPs to the NAT Gateway public IP on outbound flows and forwards matching return segments back, while dropping any unsolicited inbound internet packets that lack an active connection-tracking entry.',
      },
      {
        id: 'nat-gw-inside-private-subnet',
        label: 'Deploy a NAT Gateway inside the private subnet with no Internet Gateway attached to the VPC',
        summary: 'Keep the NAT Gateway in `10.40.16.0/20` without any public subnet or Internet Gateway.',
        correct: false,
        reasoning:
          'A public NAT Gateway itself requires placement in a public subnet whose route table sends `0.0.0.0/0` to an Internet Gateway; without an upstream IGW path, translated packets still cannot reach the internet.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Distinguish 1:1 Internet Gateway translation (requires a public IP on the instance NIC) from many-to-one stateful SNAT (shares a gateway public IP across private-only instances).',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Check both route tables: where must the NAT Gateway itself live so its own upstream `0.0.0.0/0` route can reach the Internet Gateway?',
      },
    ],
    explanation:
      'The canonical cloud egress pattern pairs two distinct subnet tiers: private subnets hold compute nodes with private IPs only and route `0.0.0.0/0` to a regional/zonal NAT Gateway, while the NAT Gateway resides in a small public subnet whose route table sends `0.0.0.0/0` to the Internet Gateway. Because SNAT is stateful, return packets for internally initiated HTTPS sessions flow back cleanly, whereas unsolicited external scans find no translation entry at the NAT Gateway and are dropped.',
  },
};

import type {
  ConceptContentModule,
  LabBody,
  LessonBody,
} from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const hostDnsPathScene: SceneDefinition = {
  id: 'scene-net-host-dns-path-diagnostics',
  type: 'topology',
  title: 'What Host, DNS, and Path Tools Actually Probe vs. Cannot Prove',
  description:
    'Topology comparing local OS resolver (/etc/hosts + NSS), recursive DNS, transit router ICMP rate-limiting, firewall ICMP vs. TCP/443 rules, and target application socket state.',
  nodes: [
    {
      id: 'workstation',
      type: 'client',
      label: 'Engineer Host (10.10.1.25)',
      position: { x: 40, y: 190 },
      data: {
        tools: 'ip / ipconfig, dig, nslookup, ping, traceroute',
        etcHosts: '127.0.0.1 api.example.com (stale override!)',
      },
      status: 'active',
    },
    {
      id: 'dns-resolver',
      type: 'server',
      label: 'Recursive DNS (10.10.0.2:53)',
      position: { x: 240, y: 40 },
      data: {
        role: 'DNS A/AAAA lookup',
        record: 'api.example.com -> 198.51.100.42 (TTL 300s)',
      },
      status: 'active',
    },
    {
      id: 'transit-router',
      type: 'gateway',
      label: 'Transit Core Router (Hop 2)',
      position: { x: 260, y: 220 },
      data: {
        forwardingPlane: 'Hardware ASIC forwards packets at line rate',
        controlPlane: 'CoPP drops excess TTL=0 ICMP probes (* * *)',
      },
      status: 'active',
    },
    {
      id: 'edge-firewall',
      type: 'firewall',
      label: 'Edge Firewall / Security Group',
      position: { x: 470, y: 220 },
      data: {
        tcp443: 'ALLOW 0.0.0.0/0 -> TCP 443',
        icmpEcho: 'DROP ICMP Type 8 Echo Request',
      },
      status: 'active',
    },
    {
      id: 'api-server',
      type: 'server',
      label: 'API Server (198.51.100.42)',
      position: { x: 660, y: 220 },
      data: {
        kernelStack: 'OS IP/TCP stack online',
        socket443: 'LISTEN 0.0.0.0:443 (nginx)',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'edge-dns-query',
      source: 'workstation',
      target: 'dns-resolver',
      label: 'UDP/53 dig / nslookup',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'edge-hop1-to-router',
      source: 'workstation',
      target: 'transit-router',
      label: 'IP packets / TTL probes',
      edgeType: 'network',
      flow: 'allow',
    },
    {
      id: 'edge-router-to-fw',
      source: 'transit-router',
      target: 'edge-firewall',
      label: 'Forwarded IP transit',
      edgeType: 'network',
      flow: 'allow',
    },
    {
      id: 'edge-fw-icmp',
      source: 'edge-firewall',
      target: 'api-server',
      label: 'ICMP Echo (ping)',
      edgeType: 'network',
      flow: 'blocked',
    },
    {
      id: 'edge-fw-tcp443',
      source: 'edge-firewall',
      target: 'api-server',
      label: 'TCP :443 HTTPS',
      edgeType: 'request',
      flow: 'allow',
    },
  ],
  boundaries: [
    {
      id: 'bnd-prod-dmz',
      label: 'Protected Production Perimeter',
      kind: 'trust',
      nodeIds: ['edge-firewall', 'api-server'],
    },
  ],
  states: [
    {
      id: 'state-overview',
      label: '1. End-to-End Diagnostic Surface',
      description:
        'Each CLI tool tests only one slice of this path: ip/ipconfig inspects the host NIC/RIB, dig/nslookup queries DNS directly, traceroute tests TTL expiry along hops, and ping tests ICMP (not TCP :443!).',
    },
    {
      id: 'state-dns-vs-nss',
      label: '2. dig & nslookup Bypass /etc/hosts',
      description:
        'dig and nslookup send raw UDP/TCP port 53 queries straight to 10.10.0.2 and return 198.51.100.42 — completely ignoring the stale 127.0.0.1 entry in /etc/hosts that breaks real apps using OS getaddrinfo()!',
      edgeOverrides: {
        'edge-dns-query': {
          animated: true,
          flow: 'allow',
          label: 'Direct UDP/53 -> 198.51.100.42 (ignores /etc/hosts!)',
        },
      },
    },
    {
      id: 'state-traceroute-copp',
      label: '3. traceroute * * * != Broken Transit',
      description:
        'Hop 2 drops expired TTL=1 ICMP generation on its control-plane CPU (* * *), yet its hardware ASIC forwards transit packets to Hop 3 and 198.51.100.42 with 0% loss.',
      nodeOverrides: {
        'transit-router': {
          data: {
            forwardingPlane: 'Forwarding 100% of transit traffic cleanly',
            controlPlane: 'Rate-limiting ICMP Time Exceeded (* * *)',
          },
        },
      },
      edgeOverrides: {
        'edge-hop1-to-router': {
          animated: true,
          flow: 'pending',
          label: 'TTL=2 probe -> * * * (ICMP CoPP)',
        },
        'edge-router-to-fw': {
          animated: true,
          flow: 'allow',
          label: 'Data-plane packets forwarded 0% loss',
        },
      },
    },
    {
      id: 'state-ping-blocked-tcp-ok',
      label: '4. ping Fails, Yet TCP/443 Succeeds',
      description:
        'Cloud Security Groups commonly drop inbound ICMP Echo (ping -> 100% loss) while permitting TCP/443. Concluding "the server is down" from ping alone is a classic false positive.',
      edgeOverrides: {
        'edge-fw-icmp': {
          flow: 'blocked',
          label: 'ICMP Type 8 DROPPED (ping 100% loss)',
        },
        'edge-fw-tcp443': {
          animated: true,
          flow: 'allow',
          label: 'TCP SYN :443 ALLOWED (HTTPS healthy)',
        },
      },
    },
    {
      id: 'state-ping-ok-app-down',
      label: '5. ping Succeeds, Yet App Process Crashed',
      description:
        'When ICMP is permitted, the Linux kernel answers ping in interrupt context even if nginx crashed on port 443 — ping proves L3 reachability, never L4/L7 service health.',
      nodeOverrides: {
        'edge-firewall': {
          data: {
            tcp443: 'ALLOW 0.0.0.0/0 -> TCP 443',
            icmpEcho: 'ALLOW ICMP Type 8 Echo Request',
          },
        },
        'api-server': {
          status: 'error',
          data: {
            kernelStack: 'Kernel answers ICMP Echo in 2 ms',
            socket443: 'CLOSED (nginx OOM-killed -> TCP RST!)',
          },
        },
      },
      edgeOverrides: {
        'edge-fw-icmp': {
          animated: true,
          flow: 'allow',
          label: 'ICMP Echo Reply 2.1 ms (Kernel alive)',
        },
        'edge-fw-tcp443': {
          flow: 'deny',
          label: 'TCP :443 -> Connection refused (RST)',
        },
      },
    },
  ],
};

const socketHttpCaptureScene: SceneDefinition = {
  id: 'scene-net-socket-http-capture-correlation',
  type: 'sequence',
  title: 'Correlating curl -v, ss -tulnp, tcpdump, and Wireshark Across TLS',
  description:
    'Five-step protocol exchange showing how curl, kernel sockets (ss), and packet capture (tcpdump/Wireshark) observe TCP handshake, TLS 1.3 negotiation, and encrypted HTTP payloads.',
  nodes: [
    {
      id: 'client-curl',
      type: 'client',
      label: 'Client (curl -v)',
      position: { x: 60, y: 120 },
      data: {
        visibility: 'Plaintext HTTP headers + TLS cert chain + timing',
      },
      status: 'active',
    },
    {
      id: 'wire-tap',
      type: 'network',
      label: 'Wire Tap (tcpdump / Wireshark)',
      position: { x: 330, y: 120 },
      data: {
        visibility: 'L2/L3/L4 headers + TLS SNI; HTTP body encrypted without SSLKEYLOGFILE',
      },
      status: 'active',
    },
    {
      id: 'server-socket',
      type: 'server',
      label: 'Server Kernel & App (ss -tulnp)',
      position: { x: 600, y: 120 },
      data: {
        visibility: 'LISTEN 0.0.0.0:443, Recv-Q / Send-Q, PID=2184',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'seq-1-syn',
      source: 'client-curl',
      target: 'wire-tap',
      label: '1. TCP [S] SYN -> :443',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'seq-2-syn-deliver',
      source: 'wire-tap',
      target: 'server-socket',
      label: '2. Kernel matches LISTEN 0.0.0.0:443',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'seq-3-synack',
      source: 'server-socket',
      target: 'client-curl',
      label: '3. TCP [S.] SYN-ACK -> Connected',
      edgeType: 'response',
      flow: 'allow',
    },
    {
      id: 'seq-4-tls-hello',
      source: 'client-curl',
      target: 'server-socket',
      label: '4. TLS 1.3 ClientHello (SNI) & Cert Verify',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'seq-5-tls-app-data',
      source: 'server-socket',
      target: 'wire-tap',
      label: '5. TLS Application Data (Ciphertext on wire)',
      edgeType: 'data',
      flow: 'allow',
    },
  ],
  states: [
    {
      id: 'seq-state-0-init',
      label: 'Initial Socket Readiness',
      description:
        'Before curl runs, ss -tulnp on the server verifies whether PID 2184 is bound to 0.0.0.0:443 (all NICs) rather than 127.0.0.1:443 (loopback only).',
    },
    {
      id: 'seq-state-1-syn',
      label: 'Step 1: curl Emits TCP SYN',
      description:
        'curl prints "* Trying 198.51.100.42:443..." while tcpdump captures Flags [S], seq 381029104. If a firewall drops this packet, curl stalls here.',
      edgeOverrides: {
        'seq-1-syn': { animated: true },
      },
    },
    {
      id: 'seq-state-2-listen-match',
      label: 'Step 2: Server Kernel Checks Socket Table',
      description:
        'The packet reaches the server NIC (visible in server-side tcpdump). The kernel checks its LISTEN hash table: if bound, it queues SYN-RECV; if unbound, it replies [R.] RST immediately.',
      edgeOverrides: {
        'seq-2-syn-deliver': { animated: true },
      },
    },
    {
      id: 'seq-state-3-connected',
      label: 'Step 3: 3-Way Handshake Completes',
      description:
        'Server sends [S.] SYN-ACK and client completes [.] ACK. curl logs "* Connected to api.example.com (198.51.100.42) port 443" and ss shows state ESTABLISHED.',
      edgeOverrides: {
        'seq-3-synack': { animated: true },
      },
    },
    {
      id: 'seq-state-4-tls',
      label: 'Step 4: TLS 1.3 Handshake & Certificate Check',
      description:
        'curl sends TLS ClientHello with SNI=api.example.com and validates SAN + CA chain. Wireshark can filter tls.handshake.type == 1, while TLS 1.3 encrypts server certificates on the wire.',
      edgeOverrides: {
        'seq-4-tls-hello': { animated: true },
      },
    },
    {
      id: 'seq-state-5-ciphertext',
      label: 'Step 5: Encrypted HTTP Payload Boundary',
      description:
        'curl prints "> GET /v1/health HTTP/2" and "< HTTP/2 200", but tcpdump and Wireshark see only opaque TLS Application Data records unless SSLKEYLOGFILE session keys were exported!',
      edgeOverrides: {
        'seq-5-tls-app-data': { animated: true },
      },
    },
  ],
};

const hostDnsAndPathLesson: LessonBody = {
  learningObjectives: [
    'Use `ipconfig` and `ifconfig` / `ip` (`ip addr`, `ip route`, `ip neigh`) to verify local interface addresses, CIDR masks, default gateways, and neighbor caches before blaming the network',
    'Compare `nslookup` and `dig` / `Resolve-DnsName` — including why both bypass `/etc/hosts` and OS Name Service Switch (`nsswitch.conf`) caches',
    'Interpret `ping` and `traceroute` / `tracert` accurately, distinguishing real packet loss from firewall ICMP filtering and router control-plane policing (`* * *`)',
  ],
  analogy:
    'Troubleshooting a network outage with random commands is like a surgeon ordering an X-ray when they need a blood test: an X-ray (`ping`) shows broken bones (L3 reachability where ICMP is allowed) in milliseconds, but it is completely blind to blood chemistry (TLS certificates, `/etc/hosts` overrides, or a crashed port `443` listener). Mastering the toolkit means knowing both what each instrument illuminates and its exact blind spot.',
  visualization: hostDnsPathScene,
  sections: [
    {
      heading: 'Discipline First: Every Tool Tests One Protocol Boundary',
      blocks: [
        {
          type: 'paragraph',
          text: 'During an incident, inexperienced engineers ask **"Can you ping the server?"** and jump straight to conclusions regardless of the answer. Seasoned engineers ask a sharper question: **"Which exact protocol packet did this tool put on the wire, which component answered it, and what did we NOT test?"** Every CLI utility in your diagnostic toolkit exercises one specific slice of the host stack or network path.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'DevOps Engineer Perspective: Always work from the inside out or divide-and-conquer at Layer 4 (`curl -v`). Checking local IP/routing (`ip route` / `ipconfig`) and DNS (`dig`) takes five seconds and eliminates embarrassing thirty-minute wild-goose chases caused by VPN split-tunnel routes or stale `/etc/hosts` entries.',
        },
      ],
    },
    {
      heading: 'Tool 1: ipconfig (Windows Local Interface, Gateway, and DNS Cache Inspector)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** `ipconfig` queries the Windows TCP/IP stack to display IPv4/IPv6 addresses, subnet masks, default gateways, DHCP lease timestamps, configured DNS servers (`ipconfig /all`), and the Windows DNS Client service cache (`ipconfig /displaydns` and `ipconfig /flushdns`).',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:** Having a valid IP address and default gateway in `ipconfig` **cannot** prove that the physical switch VLAN is trunked properly, that the upstream gateway router is alive, that DNS servers are reachable on port `53`, or that any remote TCP port is open. On DHCP failure, Windows self-assigns `169.254.x.x` (`APIPA`), which looks like an IP address to a casual glance while providing zero routed connectivity.',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** First step on any Windows workstation or Windows Server VM when network connectivity fails, after switching Wi-Fi/VPN profiles, or when stale local DNS cache entries are suspected.',
            '**How to interpret the result:** Verify four fields on the active adapter (ignore disconnected virtual Hyper-V/WSL/VPN adapters): (1) IPv4 address is in the expected subnet (never `169.254.x.x`), (2) Subnet Mask matches your CIDR prefix, (3) Default Gateway is populated and inside the same subnet, and (4) DNS Servers list reachable resolvers.',
            '**Common mistakes:** Inspecting the wrong adapter (for example, `vEthernet (WSL)` instead of corporate VPN `utun`/`PPP`), forgetting `/all` (which hides DNS servers and DHCP lease expiry), or running `ipconfig /release` over a remote RDP session and severing your own connection!',
          ],
        },
        {
          type: 'code',
          language: 'powershell',
          caption: 'Windows PowerShell — Inspect full adapter config and flush stale OS DNS cache',
          code: `# Show IP, subnet mask, gateway, DHCP server, and DNS servers on Windows
ipconfig /all

# Expected output excerpt:
# Ethernet adapter Ethernet0:
#    Connection-specific DNS Suffix  . : internal.example.com
#    IPv4 Address. . . . . . . . . . . : 10.20.4.38(Preferred)
#    Subnet Mask . . . . . . . . . . . : 255.255.255.0
#    Default Gateway . . . . . . . . . : 10.20.4.1
#    DNS Servers . . . . . . . . . . . : 10.20.0.2

# Purge cached positive/negative DNS entries in Windows DNS Client service
ipconfig /flushdns`,
        },
      ],
    },
    {
      heading: 'Tool 2: ifconfig and ip (iproute2 — Linux/macOS Interface, RIB, and Neighbor State)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** On modern Linux, the `iproute2` suite (`ip addr`, `ip link`, `ip route`, `ip neigh`) communicates directly with the kernel via `netlink` sockets to inspect L1/L2 link carrier state, L3 CIDR addresses, the kernel Forwarding Information Base (routing table), and L2 ARP/NDP neighbor caches. On macOS and BSD, legacy `ifconfig` paired with `netstat -rn` and `arp -a` serves the equivalent role (on Linux, `ifconfig` from `net-tools` is deprecated because it misses secondary CIDR addresses and policy routing tables).',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:** `ip addr` showing `UP` and `ip route get <DEST_IP>` returning a next-hop gateway **only** prove how the *local* kernel plans to transmit the frame. They **cannot** prove that upstream cloud route tables, VPC NACLs, Security Groups, NAT Gateways, or remote processes will deliver or accept the packet.',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** Immediately on any Linux VM, container, or Kubernetes node to verify NIC link state (`LOWER_UP`), secondary IPs, exact route selection (`ip route get`), and L2 gateway ARP resolution (`ip neigh`).',
            '**How to interpret the result:** In `ip -br link` / `ip addr`, `<BROADCAST,MULTICAST,UP,LOWER_UP>` confirms both admin-up (`UP`) and physical/virtual carrier (`LOWER_UP`). `ip route get 8.8.8.8` asks the kernel routing engine which exact egress interface (`dev`), source IP (`src`), and gateway (`via`) a packet to `8.8.8.8` will take — including VPN policy-routing rules! In `ip neigh`, `REACHABLE` or `STALE` means ARP succeeded; `INCOMPLETE` or `FAILED` means Layer 2 ARP requests to the gateway or peer went unanswered.',
            '**Common mistakes:** Using legacy `ifconfig` on Linux and missing secondary VIPs added via `ip addr add`; overlooking multi-table policy routing (`ip rule list`, used heavily by WireGuard, Tailscale, and AWS EKS VPC CNI); or confusing `NO-CARRIER` (L1/L2 link unplugged) with an IP/routing bug.',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Linux Bash (iproute2) & macOS — Inspect interfaces, exact route lookup, and ARP state',
          code: `# Linux: concise interface summary + exact kernel route decision + ARP cache
ip -br addr
ip route get 198.51.100.42
ip neigh show

# Expected output:
# lo               UNKNOWN        127.0.0.1/8 ::1/128
# eth0             UP             10.20.4.38/24 fe80::401:aff:fe14:426/64
# 198.51.100.42 via 10.20.4.1 dev eth0 src 10.20.4.38 uid 1000
# 10.20.4.1 dev eth0 lladdr 0a:58:0a:14:04:01 REACHABLE

# macOS fallback (BSD ifconfig + route get):
# ifconfig en0 && route -n get 198.51.100.42`,
        },
      ],
    },
    {
      heading: 'Tool 3: nslookup (Cross-Platform Direct DNS Query Utility)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** `nslookup` ships pre-installed on Windows, Linux, and macOS. It sends DNS queries (`A`, `AAAA`, `CNAME`, `MX`, `TXT`, `PTR`) directly over UDP/TCP port `53` to your configured DNS resolver (or to an explicit server passed as the second argument, e.g., `nslookup api.example.com 1.1.1.1`).',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:** `nslookup` implements its **own internal DNS stub resolver** and **completely ignores `/etc/hosts` (`C:\\Windows\\System32\\drivers\\etc\\hosts`), Linux NSS (`nsswitch.conf`), mDNS (`.local`), and split-DNS `systemd-resolved` routing rules** unless pointed at `127.0.0.53`! Therefore, `nslookup` succeeding **cannot** prove that your Python, Node.js, or Go application calling OS `getaddrinfo()` will resolve the same IP — and `nslookup` resolving an IP **never** proves the target host or port is reachable.',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** Quick cross-platform DNS checks in minimal containers or Windows terminals where `dig` is not installed, or comparing internal corporate DNS against a public resolver (`1.1.1.1` / `8.8.8.8`).',
            '**How to interpret the result:** Separate the `Server:` / `Address:` header (which DNS server answered you!) from `Non-authoritative answer:` (meaning the answer came from recursive resolver cache, NOT that the answer is untrustworthy!). Compare `NXDOMAIN` ("domain name does not exist at all") against `DNS request timed out` ("UDP/TCP port 53 to the DNS server is unreachable or blocked").',
            '**Common mistakes:** Panicking over the phrase `Non-authoritative answer` (every cached response from `8.8.8.8`, `1.1.1.1`, VPC `.2`, or CoreDNS is non-authoritative!), forgetting a trailing dot when search domains append `.corp.example.com` unexpectedly, or assuming `nslookup` tested `/etc/hosts` (use `getent ahosts <name>` on Linux or `ping -n 1` / `Resolve-DnsName` to check OS resolution).',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Bash & PowerShell — Compare default resolver vs. explicit authoritative/public DNS with nslookup',
          code: `# Query default configured DNS server vs. Cloudflare 1.1.1.1 (identical in Bash & PowerShell)
nslookup api.example.com
nslookup -type=TXT example.com 1.1.1.1

# Expected output:
# Server:         10.20.0.2
# Address:        10.20.0.2#53
#
# Non-authoritative answer:
# Name:   api.example.com
# Address: 198.51.100.42`,
        },
      ],
    },
    {
      heading: 'Tool 4: dig (and PowerShell Resolve-DnsName — Wire-Exact DNS Packet Analysis)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** `dig` (Domain Information Groper, from `bind9-dnsutils` / `bind-tools`) is the gold-standard DNS diagnostic tool for Linux and macOS; `Resolve-DnsName` is its structured PowerShell counterpart on Windows. Unlike `nslookup`, `dig` prints the verbatim DNS wire response: exact `status` code (`NOERROR`, `NXDOMAIN`, `SERVFAIL`, `REFUSED`), flags (`qr`, `aa` authoritative, `rd`, `ra`, `ad` DNSSEC), remaining **TTL in seconds**, CNAME chains, `AUTHORITY` SOA records, query latency, and full root-to-authoritative delegation walks (`dig +trace`).',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:** Like `nslookup`, `dig` sends raw port `53` packets directly to a DNS server and **bypasses `/etc/hosts`, `nsswitch.conf`, and application-level DNS caches** (such as JVM or Node.js in-process caches that ignore TTL unless configured!). Furthermore, `dig` returning `NOERROR` with an `A` record **cannot** prove that the IP belongs to the right environment (split-horizon bug) or that L3/L4 connectivity to that IP works.',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** Any DNS propagation, TTL caching, CNAME/ALIAS chain, split-horizon VPC DNS, DNSSEC (`+dnssec` vs `+cd` checking-disabled), or Kubernetes CoreDNS (`dig @10.96.0.10 svc.ns.svc.cluster.local`) investigation.',
            '**How to interpret the result:** Inspect `->>HEADER<<- opcode: QUERY, status:`: `NOERROR` with `ANSWER: 0` means the hostname *exists* (for example, has `TXT` or `AAAA` records) but has no record of the queried type (`A`)! `NXDOMAIN` means the name does not exist anywhere in the zone. `SERVFAIL` means upstream authoritative servers were unreachable or DNSSEC validation failed (re-test with `dig +cd` to isolate DNSSEC!). Check the number column (`300`) before `IN A` to see exact seconds left in cache.',
            '**Common mistakes:** Confusing `NOERROR` (`ANSWER: 0` empty NODATA response) with `NXDOMAIN`, forgetting `@<resolver-ip>` when debugging split-horizon private vs. public zones, or forgetting `getent ahosts <host>` alongside `dig` to verify NSS/`/etc/hosts` parity.',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Linux/macOS dig & Windows PowerShell Resolve-DnsName — Inspect status, CNAME chain, and TTL',
          code: `# Bash: full DNS wire header + ANSWER section, then concise IP output
dig api.example.com A +noall +comments +answer +stats
dig @1.1.1.1 api.example.com +short

# Expected output:
# ;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 48219
# ;; flags: qr rd ra; QUERY: 1, ANSWER: 2, AUTHORITY: 0, ADDITIONAL: 1
# ;; ANSWER SECTION:
# api.example.com.        184     IN      CNAME   edge-lb.example.com.
# edge-lb.example.com.    58      IN      A       198.51.100.42
# ;; Query time: 11 msec
# ;; SERVER: 10.20.0.2#53(10.20.0.2)

# Windows PowerShell equivalent:
# Resolve-DnsName -Name api.example.com -Type A -Server 1.1.1.1`,
        },
      ],
    },
    {
      heading: 'Tool 5: ping (ICMP Echo Reachability, RTT, Jitter, and Path MTU Testing)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** `ping` transmits Layer 3 **ICMP Echo Request** (`Type 8, Code 0` on IPv4; `ICMPv6 Type 128` on IPv6) packets and measures whether the destination OS kernel returns **ICMP Echo Reply** (`Type 0, Code 0`), tracking sequence gaps (packet loss), IP `TTL` of the reply, and round-trip time (`min/avg/max/mdev` jitter). With the Don\'t Fragment (`DF`) flag (`ping -M do -s 1472` on Linux; `ping -f -l 1472` on Windows), it also tests exact Layer 3 Path MTU (`1472` payload + `8` ICMP + `20` IPv4 = `1500` bytes).',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:** `ping` operates strictly on **ICMP (IP Protocol 1)** — it uses **zero TCP or UDP ports**! Consequently, `ping` suffers from a dual blind spot that trips up engineers every single day:\n1. **`ping` FAILING (`100% packet loss`) CANNOT prove a host or HTTPS service is down:** AWS Security Groups, Azure NSGs, corporate firewalls, and many cloud load balancers drop inbound ICMP Echo by default while serving `TCP/443` flawlessly.\n2. **`ping` SUCCEEDING (`0% loss, 1.8 ms`) CANNOT prove your application works:** The OS kernel network stack answers ICMP Echo in interrupt context even when Nginx, Node.js, or PostgreSQL has crashed, deadlocked, or exhausted file descriptors!',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** Testing Layer 3 reachability to your local default gateway (`ping -c 4 10.20.4.1`), measuring baseline RTT latency and Wi-Fi/WAN jitter (`mdev`), or isolating VPN/overlay MTU blackholes (`ping -M do -s 1472` vs `-s 1372`).',
            '**How to interpret the result:** `0% packet loss` with stable `mdev` confirms bidirectional L3 routing + ICMP permission. Explicit ICMP errors (`From 10.20.4.1 icmp_seq=1 Destination Host Unreachable` or `Frag needed and DF set (mtu = 1400)`) pinpoint the exact router reporting L2 ARP failure or MTU restriction. Silent `100% packet loss` is ambiguous until you test the real application TCP port!',
            '**Common mistakes:** Running unbounded `ping <host>` on Linux inside scripts (without `-c 4`, Linux `ping` runs forever and hangs CI jobs!), equating ICMP loss on rate-limited routers with service outage, or stopping your investigation because `ping` worked.',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Bounded ping & MTU Don’t-Fragment probe across Bash and Windows PowerShell',
          code: `# Linux/macOS Bash: always bound count (-c 4) and timeout (-W 2)
ping -c 4 -W 2 example.com

# Probe 1500-byte Path MTU without IP fragmentation on Linux (1472 + 8 ICMP + 20 IP = 1500)
ping -c 2 -M do -s 1472 example.com

# Expected output:
# PING example.com (93.184.215.14) 56(84) bytes of data.
# 64 bytes from 93.184.215.14: icmp_seq=1 ttl=56 time=14.2 ms
# --- example.com ping statistics ---
# 4 packets transmitted, 4 received, 0% packet loss, time 3005ms
# rtt min/avg/max/mdev = 13.910/14.182/14.508/0.219 ms

# Windows PowerShell equivalents:
# ping -n 4 example.com
# ping -n 2 -f -l 1472 example.com`,
        },
      ],
    },
    {
      heading: 'Tool 6: traceroute and tracert (Hop-by-Hop TTL Path Discovery)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** `traceroute` (Linux/macOS) and `tracert` (Windows) reveal the Layer 3 router hops from your host toward a destination by exploiting the IP **Time To Live (`TTL`)** field. They send three probe packets with `TTL=1` (causing Hop 1 router to decrement TTL to `0` and reply with `ICMP Time Exceeded`, Type 11 Code 0), then `TTL=2` (revealing Hop 2), incrementing up to the destination. By default, Linux/macOS `traceroute` sends high-port **UDP** probes (`33434+`), Windows `tracert` sends **ICMP Echo** probes, and `traceroute -T -p 443` sends **TCP SYN** probes that traverse firewalls permitting only HTTPS!',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:**\n1. **Stars (`* * *`) on a middle hop CANNOT prove packet loss or a broken router** if later hops respond cleanly with normal RTT and `0%` loss! Core ISP and cloud routers forward transit traffic in dedicated hardware ASICs while strictly rate-limiting (`Control Plane Policing` / CoPP) or disabling CPU-expensive `ICMP Time Exceeded` generation.\n2. **`traceroute` CANNOT show the return path:** Internet and VPC routing are frequently **asymmetric** — forward probes show `Client -> Destination`, while return `SYN-ACK` blackholes happen on `Destination -> Client` unless you run `traceroute` from both ends!',
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer Perspective: Inside AWS VPCs and Azure VNets, virtualized SDN fabrics encapsulate packets on hypervisors without decrementing guest-visible router hops — so `traceroute` often shows `* * *` across cloud edges even when connectivity is healthy. When UDP/ICMP `traceroute` hits a firewall wall, switch to TCP mode (`sudo traceroute -n -T -p 443 <host>`) so probes match real HTTPS firewall rules.',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** Detecting routing loops (repeating router IPs `Hop 4 -> Hop 5 -> Hop 4`), identifying exact last-reachable hop before a WAN/VPN blackhole, or spotting unexpected geographic hairpinning.',
            '**How to interpret the result:** Always pass `-n` (`traceroute -n`) or `-d` (`tracert -d`) first so slow reverse-DNS `PTR` timeouts do not disguise fast hops! Read from the **bottom (destination) up**: if the final hop responds cleanly in `18 ms`, ignore isolated `* * *` or `90 ms` spikes on middle hops (CoPP delay). Only if loss or latency **starts at Hop N and persists on EVERY subsequent hop N+1, N+2... to the destination** have you found genuine transit congestion or a routing cut.',
            '**Common mistakes:** Opening urgent ISP tickets because Hop 5 printed `* * *` while Hop 11 had `0%` loss; omitting `-n`/`-d` and waiting two minutes for reverse DNS; or forgetting that default Linux UDP probes (`33434`) get dropped by destination firewalls whereas `-T -p 443` reaches the real service port.',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Numeric hop trace in Bash (traceroute / tracepath) and Windows PowerShell (tracert)',
          code: `# Linux/macOS Bash: numeric IPs (-n), max 15 hops (-m 15), fallback to unprivileged tracepath
traceroute -n -m 15 example.com || tracepath -n -m 15 example.com

# Expected output (note Hop 3 '* * *' is normal CoPP because Hop 5 succeeds cleanly!):
# traceroute to example.com (93.184.215.14), 15 hops max, 60 byte packets
#  1  10.20.4.1       0.842 ms   0.791 ms   0.765 ms
#  2  172.16.0.1      2.314 ms   2.288 ms   2.401 ms
#  3  * * *
#  4  198.51.100.1   13.812 ms  13.940 ms  13.775 ms
#  5  93.184.215.14  14.205 ms  14.188 ms  14.302 ms

# Windows PowerShell (-d skips slow reverse-DNS PTR lookups, -h 15 bounds max hops):
# tracert -d -h 15 example.com`,
        },
      ],
    },
    {
      heading: 'Summary Comparison: Host, DNS, and Path Tools (Tools 1–6)',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Tool', 'Layer / Protocol Tested', 'Primary Strength', 'Critical Blind Spot (Cannot Prove)'],
          rows: [
            [
              '`ipconfig` (Windows)',
              'Host L2/L3 config & Windows DNS cache',
              'Instant check for `169.254.x.x` APIPA, mask, gateway, DNS servers, `/flushdns`',
              'Cannot prove upstream VLAN/gateway reachability or remote port availability',
            ],
            [
              '`ifconfig` / `ip` (`iproute2`)',
              'Host L1–L3 NIC, kernel RIB (`ip route`), ARP (`ip neigh`)',
              '`ip route get <IP>` shows exact egress NIC/gateway; `ip neigh` isolates L2 ARP failure',
              'Only proves local kernel egress decision, not cloud route tables, NACLs, or remote sockets',
            ],
            [
              '`nslookup`',
              'L7 DNS query (`UDP/TCP 53`)',
              'Pre-installed everywhere (Windows/Linux/macOS) for fast resolver checks',
              'Bypasses `/etc/hosts`, `nsswitch.conf`, and app caches; cannot prove IP/port reachability',
            ],
            [
              '`dig` / `Resolve-DnsName`',
              'L7 DNS wire packet (`UDP/TCP 53`)',
              'Shows exact `NOERROR`/`NXDOMAIN`/`SERVFAIL`, TTL seconds, CNAME chains, `+trace`',
              'Also bypasses `/etc/hosts` & OS NSS; `NOERROR` with `ANSWER: 0` != `NXDOMAIN`',
            ],
            [
              '`ping`',
              'L3 ICMP Echo (`Type 8` / `Type 0`)',
              'Fastest L3 RTT, jitter, and DF Path MTU (`-M do -s 1472`) check where ICMP is allowed',
              'ICMP blocked != TCP `:443` down; ICMP reply != L7 app healthy (kernel answers even if app crashed)',
            ],
            [
              '`traceroute` / `tracert`',
              'L3 IP `TTL` expiry -> `ICMP Time Exceeded`',
              'Pinpoints routing loops and exact last reachable hop (`-T -p 443` matches HTTPS rules)',
              'Middle-hop `* * *` != packet loss (CoPP rate limiting); never shows asymmetric return path',
            ],
          ],
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-network-diagnostic-toolkit-1',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Distinguish direct DNS queries (dig/nslookup) from OS Name Service Switch (/etc/hosts) resolution',
      prompt:
        'A developer reports that their local Node.js service fails to connect to `staging-db.internal.example.com` with `ECONNREFUSED 127.0.0.1:5432`. Yet when they run `dig staging-db.internal.example.com` and `nslookup staging-db.internal.example.com`, both return `10.30.12.50` cleanly. Why did `dig` and `nslookup` miss the bug?',
      options: [
        {
          id: 'opt-tcp-vs-udp53',
          label: 'Node.js sends DNS lookups over `TCP/53` only, whereas `dig` and `nslookup` default to querying local caches over `UDP/53`',
          correct: false,
          explanation:
            'Standard OS stub resolvers (`getaddrinfo`) used by Node.js check `/etc/hosts` per `nsswitch.conf` before sending `UDP/53` queries (falling back to `TCP/53` only on `TC=1` truncation), whereas `dig` and `nslookup` bypass `/etc/hosts`.',
        },
        {
          id: 'opt-non-auth',
          label: 'Because `nslookup` reported a `Non-authoritative answer`, Node.js `getaddrinfo()` rejected the answer and tried `127.0.0.1`',
          correct: false,
          explanation:
            'Every cached answer from a recursive resolver is labeled `Non-authoritative answer`; applications never reject recursive DNS answers or fall back to `127.0.0.1` because of it.',
        },
        {
          id: 'opt-ttl-zero',
          label: 'PostgreSQL client drivers cache stale `:5432` endpoints as `127.0.0.1` until server SSL certificates rotate cleanly',
          correct: false,
          explanation:
            'Database protocols operate after name resolution and TCP connection establishment; they cannot rewrite client-side DNS lookups.',
        },
        {
          id: 'opt-hosts-bypass',
          label: '`dig`/`nslookup` query port 53 directly, bypassing `/etc/hosts` and NSS (`getaddrinfo`) where a local override sits',
          correct: true,
          explanation:
            '`dig` and `nslookup` implement their own DNS clients rather than calling the OS C library resolver (`getaddrinfo`). Checking `/etc/hosts` (or `getent ahosts staging-db.internal.example.com`) immediately exposes a forgotten `127.0.0.1` override.',
        },
      ],
    },
    {
      id: 'net-kc-network-diagnostic-toolkit-2',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Interpret traceroute middle-hop timeouts (* * *) accurately under Control Plane Policing',
      prompt:
        'You run `traceroute -n -m 10 198.51.100.42`. Hops 1 and 2 reply in `< 3 ms`, Hop 4 prints `* * *`, and Hops 5 through 8 (ending at `198.51.100.42`) reply consistently in `16.1–16.4 ms` with `0%` loss across repeated runs. What does `* * *` at Hop 4 prove?',
      options: [
        {
          id: 'opt-copp-normal',
          label: 'Hop 4 drops/rate-limits expired `ICMP Time Exceeded` replies (CoPP) while forwarding transit traffic cleanly',
          correct: true,
          explanation:
            'Always read `traceroute` from the destination upward: if downstream hops and the final target show `0%` packet loss and steady RTT, middle-hop `* * *` only reflects control-plane ICMP rate limiting on that transit router, NOT transit packet loss.',
        },
        {
          id: 'opt-33-loss',
          label: 'Hop 4’s router interface dropped 100% of forwarded packets, and Hops 5–8 reflect cached stale replies from the host NIC',
          correct: false,
          explanation:
            'Local NICs never fabricate ICMP replies from upstream routers; Hops 5–8 could only reply because your probe packets physically traversed Hop 4 cleanly.',
        },
        {
          id: 'opt-routing-loop',
          label: 'A Layer 3 BGP routing loop exists between Hop 2 and Hop 5 that triggers silent probe timeouts on every fourth transit hop',
          correct: false,
          explanation:
            'A routing loop appears in `traceroute` as repeating router IP addresses (`A -> B -> A -> B`) until max hops expire without ever reaching the destination IP.',
        },
        {
          id: 'opt-mtu-drop',
          label: 'The Path MTU collapsed below 60 bytes at Hop 4 before recovering inside downstream jumbo-frame MPLS core router tunnels',
          correct: false,
          explanation:
            'Minimum IPv4 MTU is 68 bytes (576 reassembly minimum, 1280 for IPv6); if Hop 4 dropped frames for MTU, Hops 5–8 would never receive the probes either.',
        },
      ],
    },
    {
      id: 'net-kc-network-diagnostic-toolkit-3',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective: 'Explain the bilateral blind spot between ICMP ping and TCP application health',
      prompt:
        'Which statement accurately describes what `ping api.example.com` proves and cannot prove during an HTTPS outage?',
      options: [
        {
          id: 'opt-ping-tests-443',
          label: 'Passing a DNS hostname to `ping` triggers fallback `TCP/80` and `TCP/443` port checks alongside ICMP Echo datagrams',
          correct: false,
          explanation:
            '`ping` resolves the hostname to an IP address and sends portless Layer 3 ICMP Echo Request datagrams; use `curl -Iv` or `nc -vz` to test TCP ports.',
        },
        {
          id: 'opt-ping-proves-tls',
          label: 'A `0% packet loss` `ping` check guarantees both the TCP 3-way handshake and X.509 certificate verification succeeded',
          correct: false,
          explanation:
            'Neither TCP handshakes nor TLS certificates are touched by ICMP Echo Replies.',
        },
        {
          id: 'opt-icmp-boundary',
          label: '`ping` tests only kernel ICMP Echo (`0% loss` works when `:443` crashed; `100% loss` occurs when SGs drop ICMP)',
          correct: true,
          explanation:
            'ICMP (IP Protocol 1) has no ports and is answered by the OS kernel network stack, whereas HTTPS uses TCP port 443 handled by a user-space listener subject to completely separate firewall rules.',
        },
        {
          id: 'opt-ping-fails-means-dns-broken',
          label: 'Printing `PING api.example.com (198.51.100.42)` with `100% packet loss` means stub DNS failed to resolve the host',
          correct: false,
          explanation:
            'Printing `(198.51.100.42)` proves OS name resolution succeeded; only the subsequent ICMP Echo exchange went unanswered.',
        },
      ],
    },
  ],
};

const socketHttpAndCaptureLesson: LessonBody = {
  learningObjectives: [
    'Inspect local kernel socket tables, bind addresses (`127.0.0.1` vs `0.0.0.0`), TCP states (`SYN-SENT`, `SYN-RECV`, `CLOSE-WAIT`), and `Recv-Q`/`Send-Q` backlogs using `ss` / `netstat` / `Get-NetTCPConnection`',
    'Isolate DNS, TCP 3-way handshake, TLS certificate/SNI negotiation, and HTTP status/latency phases with `curl -v`, `--resolve`, and `-w` timing metrics',
    'Capture and filter live packets safely with `tcpdump` and Wireshark while distinguishing BPF capture filters from display filters and respecting TLS 1.3 encryption and legal/ethical boundaries',
  ],
  analogy:
    'If `ip`, `dig`, `ping`, and `traceroute` check the highway signage and road surface, then `ss` inspects the loading-dock doors on the warehouse (`LISTEN` vs closed, `Recv-Q` backup), `curl -v` rides inside a delivery truck logging every security checkpoint from gate to signature, and `tcpdump` / Wireshark mount high-speed traffic cameras right on the asphalt so neither side can claim "we sent it" when the wire says otherwise.',
  visualization: socketHttpCaptureScene,
  sections: [
    {
      heading: 'Tool 7: netstat and ss (Kernel Socket Table, Bind Scope, and Queue Inspector)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** `ss` (Socket Statistics, part of Linux `iproute2`), `netstat` (cross-platform legacy BSD/Windows tool), and PowerShell `Get-NetTCPConnection` read the OS kernel\'s live TCP/UDP socket table. With `-tulnp` (`-t` TCP, `-u` UDP, `-l` listening, `-n` numeric IPs/ports, `-p` owning PID/process name — requires `sudo` for other users\' PIDs), `ss` reveals which exact IP and port a service bound (`127.0.0.1:8080` vs `0.0.0.0:8080` / `[::]:8080`), active TCP state-machine transitions (`SYN-SENT`, `SYN-RECV`, `ESTABLISHED`, `CLOSE-WAIT`, `TIME-WAIT`), and unread/unacknowledged kernel socket buffers (`Recv-Q` / `Send-Q`).',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:** Seeing `LISTEN 0 511 0.0.0.0:443` in `ss -tulnp` proves **only** that a local process asked the kernel to accept packets arriving on `:443`. It **cannot** prove that host `iptables`/`nftables`/`ufw`, cloud Security Groups, stateless NACLs, or upstream route tables allow external packets to reach the NIC — nor can it prove that an application with an empty `Recv-Q` will return HTTP `200` rather than `500 Internal Server Error`!',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** On the target server or container whenever clients get `Connection refused`, when a port conflict (`EADDRINUSE`) prevents startup, when checking whether a service accidentally bound `127.0.0.1` instead of `0.0.0.0`, or when diagnosing connection leaks (`CLOSE-WAIT` vs `TIME-WAIT`).',
            '**How to interpret the result:** Check `Local Address:Port` first: `127.0.0.1:8080` or `[::1]:8080` rejects all remote hosts! Next check `State` and queues: on a `LISTEN` socket, `Recv-Q` equals the current number of completed handshakes waiting for the app to call `accept()`, while `Send-Q` shows the configured `somaxconn` backlog cap (if `Recv-Q == Send-Q`, the app event loop/worker pool is stalled and new clients stall or reset!). Thousands of `CLOSE-WAIT` sockets mean your **application code** forgot to call `close()` after the remote peer sent `FIN`.',
            '**Common mistakes:** Omitting `-n` on busy servers (causing `netstat`/`ss` to stall doing thousands of reverse-DNS lookups), running `ss -p` without `sudo` and assuming no process owns the port because the `users:(...)` column is blank, or tweaking `sysctl` kernel `TIME-WAIT` knobs when the real leak is `CLOSE-WAIT` in application code.',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Linux ss, macOS netstat/lsof, and Windows PowerShell socket & queue inspection',
          code: `# Linux Bash: list listening TCP/UDP sockets with numeric ports and owning PIDs
sudo ss -tulnp

# Inspect active TCP state counts & stuck SYN-RECV / CLOSE-WAIT sockets
ss -tan '( sport = :443 or dport = :443 )'

# Expected output:
# Netid State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process
# tcp   LISTEN 0      511    0.0.0.0:443         0.0.0.0:*         users:(("nginx",pid=2184,fd=6))
# tcp   LISTEN 0      128    127.0.0.1:5432      0.0.0.0:*         users:(("postgres",pid=1410,fd=5))

# macOS fallback: lsof -iTCP -sTCP:LISTEN -P -n
# Windows PowerShell:
# Get-NetTCPConnection -State Listen,SynReceived,CloseWait | Select-Object LocalAddress,LocalPort,RemoteAddress,State,OwningProcess`,
        },
      ],
    },
    {
      heading: 'Tool 8: curl (Surgical L4 TCP -> L6 TLS -> L7 HTTP Phase Isolator)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** `curl` (and `curl.exe` on Windows — always type `curl.exe` in Windows PowerShell 5.1 where bare `curl` aliases `Invoke-WebRequest`!) executes a complete, observable client transaction from OS name resolution (`getaddrinfo`) through TCP 3-way handshake, TLS SNI/ALPN/certificate validation, HTTP/1.1 or HTTP/2 request transmission (`>`), and response headers (`<`). Flags like `--resolve host:port:ip` let you test a specific backend IP or canary node while still sending the real production `Host` header and TLS `SNI`!',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:**\n1. When `curl -v` hangs at `* Trying 10.40.20.45:8443...` and fails with `Connection timed out`, `curl` **cannot** tell you *where* along the path the `SYN` or `SYN-ACK` vanished (local route, Security Group, stateless NACL, or dead host).\n2. Passing `curl -k` (`--insecure`) **only** suppresses client-side X.509 trust/SAN verification as a temporary diagnostic test — it **cannot** fix TLS protocol/cipher mismatches, missing SNI, or mTLS client-certificate rejections, and disabling TLS verification in application code introduces active Man-in-the-Middle vulnerabilities!\n3. `curl` does **not** enforce browser CORS preflights (`OPTIONS` + `Access-Control-Allow-Origin`), so `curl` returning `200 OK` **cannot** prove a browser SPA fetch won\'t be blocked by CORS!',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Use `curl -o /dev/null -s -w` timing variables whenever someone says "the API is slow." In a single command, comparing `time_namelookup` (DNS), `time_connect` (TCP RTT), `time_appconnect` (TLS handshake), and `time_starttransfer` (TTFB — server compute + DB latency) proves immediately whether latency lives in DNS, network RTT, TLS, or slow backend SQL queries!',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** Testing any HTTP/HTTPS/REST/gRPC-web/WebSocket upgrade endpoint, isolating DNS vs. TCP vs. TLS vs. HTTP `5xx` errors, or testing an origin server directly behind a CDN/Load Balancer via `--resolve`.',
            '**How to interpret the result:** Read `curl -v` output top-to-bottom as a layer checklist: `* Could not resolve host` -> DNS/NSS failure; `* Trying <IP>:443...` followed by immediate `Connection refused` -> `TCP RST` (no listener); `* Trying <IP>:443...` hanging until timeout -> silent firewall/route drop; `* Connected to <host> (<IP>) port 443` -> **L3 + L4 TCP succeeded!**; `* SSL certificate problem:` -> L6 TLS validation error; `< HTTP/2 502` or `504` -> reverse proxy reached cleanly, upstream behind proxy failed.',
            '**Common mistakes:** Running `curl -I` (which sends `HTTP HEAD`) against REST endpoints that only implement `GET`/`POST` and misinterpreting the resulting `405 Method Not Allowed` as an outage (use `curl -sv -o /dev/null` for a real `GET`); typing `curl` instead of `curl.exe` in Windows PowerShell 5.1; or testing `https://<IP>` directly and triggering false-positive TLS SAN errors instead of using `curl --resolve api.example.com:443:<IP> https://api.example.com`.',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'curl -v phase isolation, --resolve origin pinning, and -w phase latency breakdown',
          code: `# 1. Full verbose TCP + TLS + HTTP GET trace (discard body, keep protocol transcript)
curl -sv -o /dev/null --connect-timeout 5 https://example.com

# 2. Pin specific backend IP while preserving real TLS SNI & HTTP Host header
curl -sv -o /dev/null --resolve api.example.com:443:198.51.100.42 https://api.example.com/healthz

# 3. Quantify exact latency per layer (DNS vs TCP vs TLS vs Backend TTFB)
curl -s -o /dev/null -w "dns=%{time_namelookup}s tcp=%{time_connect}s tls=%{time_appconnect}s ttfb=%{time_starttransfer}s total=%{time_total}s http=%{http_code}\\n" https://example.com

# Expected output:
# dns=0.004120s tcp=0.018450s tls=0.042910s ttfb=0.068300s total=0.069110s http=200
# (In Windows PowerShell, invoke curl.exe explicitly with the exact same flags)`,
        },
      ],
    },
    {
      heading: 'Tool 9: tcpdump (Ground-Truth CLI Packet Capture on Servers and Containers)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** `tcpdump` attaches an in-kernel **Berkeley Packet Filter (`BPF`)** tap via `libpcap` (`AF_PACKET` on Linux, BPF device on macOS) right above the network interface driver — seeing outbound packets *after* local `iptables`/`nftables` egress hooks and inbound packets *before* local host firewall `INPUT` rules drop them! Because it requires zero GUI, `tcpdump` is the definitive ground-truth tool on SSH servers, bastion hosts, and ephemeral Kubernetes debug containers (`kubectl debug`).',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:**\n1. **Encrypted payloads:** Over HTTPS (TLS 1.2 / TLS 1.3), `tcpdump` sees L2/L3/L4 headers and the TLS `ClientHello` SNI, but **cannot** inspect decrypted HTTP URLs, headers, status codes, or JSON bodies on the wire.\n2. **Remote drops without dual-ended capture:** Seeing `Flags [S]` leave a client NIC with zero reply proves your client transmitted the `SYN` — it **cannot** prove *which* upstream hop dropped it until you run a simultaneous `tcpdump` on the destination server to check whether the `SYN` arrived!',
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Ethical, Legal, and Operational Safety Boundary: Packet capture requires `root` / `CAP_NET_RAW` privileges because raw frames on shared networks may contain sensitive metadata, internal IPs, or cleartext credentials. NEVER capture traffic on networks, hosts, or interfaces you do not own or lack explicit written authorization to inspect, and ALWAYS bound production captures with strict BPF filters (`host ... and port ...`) and packet counts (`-c 50`) so you never fill disks or stall SSH sessions.',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** Proving beyond dispute whether a packet arrived at a NIC (`tcpdump` sees inbound packets *even if* host `iptables`/`ufw` subsequently drops them!), spotting TCP `SYN` retransmissions, `RST` origins, zero-window stalls, or saving a `.pcap` (`-w /tmp/incident.pcap`) to open locally in Wireshark.',
            '**How to interpret the result:** Always pass `-nn` (never stall translating IPs or port numbers!) and `-S` (absolute sequence numbers). Learn the six `tcpdump` flag tokens: `[S]` = `SYN`, `[S.]` = `SYN-ACK`, `[.]` = `ACK` (`tcpdump` prints `.` for ACK!), `[P.]` = `PSH-ACK` (payload push), `[F.]` = `FIN-ACK` (graceful close), `[R]` / `[R.]` = `RST` (immediate abort/refusal).',
            '**Common mistakes:** Running `sudo tcpdump` over SSH on `eth0` *without* `\'not port 22\'` or a specific target port filter — capturing your own SSH output triggers an infinite feedback flood! Also forgetting `-i lo` when debugging `127.0.0.1` traffic (capturing `eth0` never sees loopback packets!).',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Safe, bounded tcpdump capture with -nn (numeric) and BPF filter',
          code: `# Capture at most 20 packets on eth0 matching host 10.40.20.45 and TCP port 8443
sudo tcpdump -i eth0 -nn -S -c 20 'host 10.40.20.45 and tcp port 8443'

# Expected output (healthy 3-way handshake + payload push):
# 14:22:01.104512 IP 10.40.1.18.49812 > 10.40.20.45.8443: Flags [S], seq 2910481920, win 64240, length 0
# 14:22:01.105190 IP 10.40.20.45.8443 > 10.40.1.18.49812: Flags [S.], seq 840192810, ack 2910481921, win 65160, length 0
# 14:22:01.105245 IP 10.40.1.18.49812 > 10.40.20.45.8443: Flags [.], ack 840192811, win 502, length 0
# 14:22:01.105410 IP 10.40.1.18.49812 > 10.40.20.45.8443: Flags [P.], seq 2910481921:2910482438, ack 840192811, length 517

# Write full-frame capture (-s 0) to file for offline Wireshark inspection:
# sudo tcpdump -i lo -nn -s 0 -c 50 -w /tmp/loopback-debug.pcap 'tcp port 8080'`,
        },
      ],
    },
    {
      heading: 'Tool 10: Wireshark (Deep Protocol Dissection, TCP Analysis, and TLS Key-Log Inspection)',
      blocks: [
        {
          type: 'paragraph',
          text: '**What it does:** **Wireshark** (and its CLI twin `tshark`) is a graphical deep-packet protocol analyzer for Windows (via **Npcap**, including the Npcap Loopback Adapter), macOS, and Linux — most often used on an engineer\'s workstation to dissect `.pcap`/`.pcapng` files captured with `tcpdump -w`. Wireshark reassembles multi-segment TCP streams (`Follow -> TCP Stream`), automatically flags out-of-order segments, duplicate ACKs, retransmissions, and TCP zero-window backpressure, dissects 3,000+ L2–L7 protocols (DNS, ARP, TLS, HTTP/2, gRPC, BGP, VXLAN), and — in controlled local/staging debugging — decrypts TLS 1.2/1.3 streams when you configure a client `SSLKEYLOGFILE`!',
        },
        {
          type: 'paragraph',
          text: '**What it CANNOT prove:**\n1. **No magic TLS 1.3 private-key decryption:** Because TLS 1.3 mandates ephemeral Diffie-Hellman (`ECDHE`) forward secrecy, loading a server\'s `.pem` private key into Wireshark **cannot** decrypt TLS 1.3 captures! Without per-session secrets exported via `SSLKEYLOGFILE` at capture time, HTTP/2 headers and bodies remain mathematically opaque.\n2. **NIC Offload illusions (`TSO`/`LRO`/`GRO`):** When capturing on the sending/receiving host, Wireshark often shows "jumbo" 16 KB–64 KB TCP frames or bad TCP checksums because the kernel hands large buffers to the NIC hardware to segment and checksum *after* the `libpcap` tap — those frames are **not** actually violating 1500-byte Ethernet MTU on the physical wire!',
        },
        {
          type: 'list',
          items: [
            '**When to use it:** Analyzing `.pcap` traces from complex multi-packet incidents: intermittent TCP stalls (`tcp.analysis.zero_window` vs `tcp.analysis.retransmission`), TLS alert codes (`tls.alert_message`), HTTP/2 stream multiplexing bugs, or DNS latency correlations (`dns.time > 0.1`).',
            '**How to interpret the result:** Master the strict distinction between **Capture Filters** (BPF syntax set *before* starting capture to drop unwanted traffic at the kernel level: `tcp port 8080`, `host 10.0.1.5`) and **Display Filters** (Wireshark dissection syntax typed in the top green/red filter bar *after* capture: `tcp.port == 8080`, `tcp.flags.reset == 1`, `tcp.analysis.flags`, `tls.handshake.type == 1`). Right-click any packet -> `Conversation Filter -> TCP` (`tcp.stream eq 0`) to isolate one exact 5-tuple connection.',
            '**Common mistakes:** Typing Display Filter syntax (`tcp.port == 443`) into the Capture Filter box (causing an immediate syntax error — Capture Filters use BPF `tcp port 443`), panicking over `[TCP Checksum Incorrect]` caused by local NIC TX checksum offload, or running unbounded live Wireshark GUI captures on production servers instead of capturing lean `.pcap` files with `tcpdump -w`.',
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Wireshark Display Filters cheat sheet & CLI tshark / SSLKEYLOGFILE workflow (Bash & PowerShell)',
          code: `# Essential Wireshark Display Filters (enter in top Display Filter bar — NOT Capture Filter):
#   tcp.port == 8080                         -> Traffic on TCP port 8080
#   tcp.stream eq 0                          -> Isolate one exact 5-tuple TCP conversation
#   tcp.analysis.retransmission              -> Lost packets retransmitted after RTO / Fast Retransmit
#   tcp.flags.reset == 1                     -> Immediate TCP RST connection aborts/refusals
#   tls.handshake.type == 1                  -> TLS ClientHello (expand Server Name Indication / SNI)
#   dns.flags.rcode != 0                     -> Failed DNS responses (NXDOMAIN=3, SERVFAIL=2)

# Optional controlled local dev TLS decryption (NEVER enable SSLKEYLOGFILE on production servers!):
SSLKEYLOGFILE=/tmp/tls-keys.log curl -s https://example.com > /dev/null
# (In Wireshark: Preferences -> Protocols -> TLS -> (Pre)-Master-Secret log filename -> /tmp/tls-keys.log)

# Windows PowerShell CLI Wireshark (tshark) loopback capture (requires Administrator / Npcap):
# & "C:\\Program Files\\Wireshark\\tshark.exe" -i "Adapter for loopback traffic capture" -f "tcp port 8080" -Y "tcp.port == 8080" -c 20`,
        },
      ],
    },
    {
      heading: 'Master Reference: All 10 Diagnostic Tools and Their Exact Blind Spots',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Tool', 'OS Availability', 'What It Proves', 'What It CANNOT Prove'],
          rows: [
            ['`ipconfig`', 'Windows', 'Adapter IP/mask, default gateway, DNS servers (`/all`), OS DNS cache', 'Upstream gateway reachability, VLAN health, or remote TCP ports'],
            ['`ifconfig` / `ip`', 'Linux (`ip`), macOS (`ifconfig`)', 'NIC carrier (`LOWER_UP`), kernel route choice (`ip route get`), ARP (`ip neigh`)', 'Cloud Security Groups/NACLs, remote routing, or remote app health'],
            ['`nslookup`', 'Windows, Linux, macOS', 'Direct UDP/TCP `:53` DNS answer from a resolver', '`/etc/hosts` overrides, OS `nsswitch.conf`, or target IP/port reachability'],
            ['`dig` (`Resolve-DnsName`)', 'Linux/macOS (`dig`), Windows PS', 'Exact DNS status (`NOERROR`/`NXDOMAIN`/`SERVFAIL`), TTL, CNAME, `+trace`', '`/etc/hosts` / NSS / in-process JVM/Node DNS caches; L3/L4 reachability'],
            ['`ping`', 'Windows, Linux, macOS', 'Bidirectional L3 ICMP Echo RTT, loss, and DF Path MTU (if ICMP allowed)', 'TCP port health (`ping` blocked != `:443` down; `ping` OK != `:443` app alive)'],
            ['`traceroute` / `tracert`', 'Linux/macOS / Windows', 'Forward L3 router hops, routing loops, last reachable hop (`-T -p 443`)', 'Middle-hop `* * *` != transit loss (CoPP); hides asymmetric return path'],
            ['`ss` / `netstat`', 'Linux (`ss`), macOS/Win (`netstat`)', 'Local socket bind (`127.0.0.1` vs `0.0.0.0`), TCP states, `Recv-Q`, PID', 'External firewall/SG/NACL rules or HTTP/application-level errors'],
            ['`curl` (`curl.exe`)', 'Linux, macOS, Windows 10/11', 'End-to-end client DNS -> TCP -> TLS SNI/CA -> HTTP status & timing (`-w`)', 'Which middle hop dropped a timed-out `SYN`; browser CORS enforcement'],
            ['`tcpdump`', 'Linux, macOS (`root`/`CAP_NET_RAW`)', 'Ground-truth frames entering/leaving a NIC (`[S]`, `[S.]`, `[R]`, `.pcap`)', 'Decrypted TLS HTTP headers/bodies; mid-path drop location from one side alone'],
            ['Wireshark (`tshark`)', 'Windows (Npcap), macOS, Linux', 'Deep L2–L7 dissection, TCP stream/retransmit analysis, `SSLKEYLOGFILE` dev TLS', 'Post-hoc TLS 1.3 decryption without session keys; real wire MTU when TSO is on'],
          ],
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-network-diagnostic-toolkit-4',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Interpret ss -tulnp socket bind addresses and Recv-Q/Send-Q state',
      prompt:
        'An API service deployed on VM `10.20.4.38` responds `200 OK` when you SSH in and run `curl http://127.0.0.1:8080/health`, but another VM in the same subnet gets an immediate `Connection refused` (`< 2 ms`) on `curl http://10.20.4.38:8080/health`. Running `sudo ss -tulnp` on `10.20.4.38` prints `tcp LISTEN 0 128 127.0.0.1:8080 0.0.0.0:* users:(("uvicorn",pid=4102,fd=7))`. What proved the root cause?',
      options: [
        {
          id: 'opt-sendq-128',
          label: '`Send-Q = 128` on a `LISTEN` socket means 128 outbound HTTP response packets remain stuck queued inside the NIC ring',
          correct: false,
          explanation:
            'On a `LISTEN` socket in `ss`, `Send-Q` displays the configured maximum listen backlog (`128`), while `Recv-Q` (`0`) shows currently queued unaccepted connections.',
        },
        {
          id: 'opt-loopback-bind',
          label: '`ss -tulnp` proved `uvicorn` bound `127.0.0.1:8080`, so the kernel rejects `eth0` (`10.20.4.38:8080`) with `RST`',
          correct: true,
          explanation:
            'An immediate `Connection refused` proves packets reached the target kernel (routing and firewalls allowed the `SYN`), and `127.0.0.1:8080` in `ss -tulnp` proves no socket is bound to `0.0.0.0:8080` or `10.20.4.38:8080`.',
        },
        {
          id: 'opt-sg-silent-drop',
          label: 'A stateful cloud Security Group intercepted the incoming `SYN` probe and emitted a spoofed `< 2 ms` `TCP RST` reply',
          correct: false,
          explanation:
            'A silent Security Group drop causes `Connection timed out` after multiple `SYN` retransmissions, never an immediate `< 2 ms` `Connection refused` (`RST`).',
        },
        {
          id: 'opt-peer-zero',
          label: '`Peer Address:Port` displaying `0.0.0.0:*` indicates local `iptables` blocked all external source IP subnets from `:8080`',
          correct: false,
          explanation:
            'Every `LISTEN` socket shows `Peer Address:Port` as `0.0.0.0:*` because a passive listener is not connected to a single remote 5-tuple peer.',
        },
      ],
    },
    {
      id: 'net-kc-network-diagnostic-toolkit-5',
      type: 'scenario',
      difficulty: 'advanced',
      learningObjective: 'Understand TLS 1.3 encryption boundaries in tcpdump and Wireshark packet captures',
      prompt:
        'During an incident between two microservices communicating over HTTPS (TLS 1.3 with `ECDHE`), you capture `/tmp/traffic.pcap` using `sudo tcpdump -i eth0 -s 0 -w /tmp/traffic.pcap tcp port 443` and copy the server’s static X.509 private key (`server.key`) into Wireshark on your laptop. Which details CAN and CANNOT be read from that `.pcap`?',
      options: [
        {
          id: 'opt-server-key-decrypts-tls13',
          label: 'Importing `server.key` into Wireshark retroactively decrypts all captured TLS 1.3 HTTP/2 headers and JSON API bodies cleanly',
          correct: false,
          explanation:
            'Retroactive private-key decryption only worked for legacy non-PFS RSA key exchange in TLS 1.2 and older — TLS 1.3 removed static RSA key exchange completely.',
        },
        {
          id: 'opt-tcpdump-sees-nothing',
          label: 'Because TLS 1.3 encrypts Layer 4 segments, `tcpdump` captures cannot inspect TCP ports, sequence offsets, or `RST` flags',
          correct: false,
          explanation:
            'TLS runs *above* Layer 4 TCP: IP addresses, TCP ports, sequence/acknowledgment numbers, window sizes, and `SYN`/`ACK`/`FIN`/`RST` flags are always in cleartext on the wire.',
        },
        {
          id: 'opt-s0-decrypts',
          label: 'Passing `-s 0` to `tcpdump` captures plaintext kernel socket buffers directly before OpenSSL encrypts outbound frames',
          correct: false,
          explanation:
            '`-s 0` sets snapshot length to full packet size so frames are not truncated at 262 KB/96 bytes; `libpcap` still taps encrypted TLS frames at the network interface layer after user-space OpenSSL/BoringSSL encryption.',
        },
        {
          id: 'opt-tls13-forward-secrecy',
          label: 'Wireshark shows L4 flags and TLS `SNI`, but `server.key` cannot decrypt `ECDHE` TLS 1.3 HTTP payloads without session keys',
          correct: true,
          explanation:
            'TLS 1.3 enforces forward secrecy via ephemeral Diffie-Hellman (`ECDHE`). Static server private keys only sign the handshake transcript; decrypting application records in Wireshark requires per-session secrets exported at runtime via `SSLKEYLOGFILE` (used only in controlled dev/test).',
        },
      ],
    },
    {
      id: 'net-kc-network-diagnostic-toolkit-6',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective: 'Use curl -w timing metrics and --resolve to isolate network vs. backend latency',
      prompt:
        'You run `curl -s -o /dev/null -w "dns=%{time_namelookup}s tcp=%{time_connect}s tls=%{time_appconnect}s ttfb=%{time_starttransfer}s\\n" https://orders.example.com/api/list` and observe: `dns=0.003s tcp=0.015s tls=0.038s ttfb=4.820s`. Where is the 4.8-second delay occurring?',
      options: [
        {
          id: 'opt-backend-ttfb',
          label: 'Delay sits in backend processing/DB queries *after* DNS (`3 ms`), TCP (`12 ms`), and TLS (`23 ms`) finished',
          correct: true,
          explanation:
            '`time_appconnect` (`0.038s`) marks completion of DNS + TCP + TLS handshake. The `4.782s` gap between `time_appconnect` (`0.038s`) and `time_starttransfer` (`4.820s`, first HTTP response byte) proves the network and TLS handshake were fast while the backend waited before emitting its response.',
        },
        {
          id: 'opt-dns-slow',
          label: 'Recursive DNS resolvers timed out querying upstream authoritative servers and switched to secondary resolvers cleanly',
          correct: false,
          explanation:
            '`time_namelookup=0.003s` (`3 ms`) proves name resolution completed almost instantaneously.',
        },
        {
          id: 'opt-tcp-syn-retransmit',
          label: 'Network packet loss forced multiple `TCP SYN` retransmission backoffs before completing the 3-way connection handshake',
          correct: false,
          explanation:
            'Even a single `TCP SYN` retransmission adds `>= 1.0s` to `time_connect`; here `time_connect` finished at `0.015s` (`15 ms`).',
        },
        {
          id: 'opt-tls-ocsp-timeout',
          label: 'The TLS 1.3 handshake stalled for 4.8 seconds waiting on external OCSP certificate revocation checks from edge proxies',
          correct: false,
          explanation:
            'The entire TLS handshake completed by `time_appconnect=0.038s` (`38 ms`).',
        },
      ],
    },
  ],
};

const tracerouteAndDiagnosticsLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '25–30 minutes',
  description:
    'Walk a complete, read-only inside-out diagnostic workflow on your own machine across Bash (Linux/macOS) or Windows PowerShell: inspect your kernel default route, run bounded ICMP `ping` checks, trace hop-by-hop router paths with `traceroute` / `tracert` (interpreting `* * *` hops accurately), and measure exact DNS/TCP/TLS/HTTP phase timings with `curl`. All commands run locally in your terminal — Engineering Atlas never executes commands or auto-verifies local output.',
  learningObjectives: [
    'Verify your local egress interface and default gateway route (`ip route` / `netstat -rn` / `Get-NetRoute`) before probing external hosts',
    'Run bounded `ping` and numeric `traceroute` / `tracert` checks against IANA-reserved `example.com` and distinguish benign middle-hop `* * *` ICMP rate-limiting from genuine path failure',
    'Execute `curl -Iv` and `curl -w` phase timing checks to confirm end-to-end DNS -> TCP `:443` -> TLS 1.3 -> HTTP `200` health even when ICMP hops are filtered',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'network-diagnostic-toolkit',
      label: 'The Network Diagnostic Toolkit',
      description: 'Understand what `ip`/`ipconfig`, `ping`, `traceroute`/`tracert`, and `curl` prove and cannot prove.',
    },
    {
      type: 'tool',
      label: 'Local terminal (Linux/macOS Bash or zsh, or Windows PowerShell)',
      description: 'Uses standard non-privileged OS diagnostic utilities against your local routing table and IANA-reserved `example.com`.',
    },
  ],
  content: {
    environment: [
      {
        tool: 'Standard OS networking CLI (`ip`/`netstat`, `ping`, `traceroute`/`tracepath`/`tracert`, `curl`)',
        installUrl: 'https://curl.se/docs/manpage.html',
        verifyCommand: 'curl --version | head -n 1',
      },
    ],
    tasks: [
      {
        id: 'task-1-inspect-default-route',
        title: '1. Inspect your local default gateway route and exact egress path',
        instructions:
          'Before sending a single probe onto the network, inspect your OS kernel routing table (`RIB`) to confirm you have a valid `default` (`0.0.0.0/0`) route, identify your `<DEFAULT_GATEWAY_IP>` and `<INTERFACE>`, and verify how your OS selects a next hop toward a public IP such as illustrative `93.184.215.14` (or substitute a live IP returned by `dig +short example.com | head -n1` since Anycast CDNs rotate `example.com` IPs).',
        commands: [
          {
            command: 'ip route show default && ip route get 93.184.215.14 || netstat -rn | head -n 12',
            platform: 'bash',
            description: 'Display the default route (`0.0.0.0/0`) and exact egress source IP / interface on Linux (falling back to `netstat -rn` on macOS).',
            platformVariants: {
              bash: 'ip route show default && ip route get 93.184.215.14 || netstat -rn | head -n 12',
              powershell:
                "Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Select-Object InterfaceAlias, DestinationPrefix, NextHop, RouteMetric",
            },
            expectedOutput:
              'default via <DEFAULT_GATEWAY_IP> dev <INTERFACE> proto dhcp src <LOCAL_IP> metric 100\n93.184.215.14 via <DEFAULT_GATEWAY_IP> dev <INTERFACE> src <LOCAL_IP>',
          },
        ],
        hints: [
          'On macOS, `route -n get example.com` prints the exact `interface:` and `gateway:` chosen by the XNU kernel.',
          'If a corporate VPN is active, notice whether `ip route get` chooses a tunnel interface (`tun0` / `utun` / `wg0`) instead of physical Wi-Fi/Ethernet!',
        ],
        validationChecklist: [
          'Located my machine’s `default` (`0.0.0.0/0`) route, `<DEFAULT_GATEWAY_IP>`, and egress `<INTERFACE>`',
          'Confirmed `<LOCAL_IP>` is a valid LAN/VPN address (not `169.254.x.x` link-local APIPA)',
        ],
      },
      {
        id: 'task-2-bounded-ping-gateway-and-target',
        title: '2. Run bounded ICMP Echo checks and compare RTT / TTL',
        instructions:
          'Test Layer 3 ICMP Echo reachability to `example.com` with an explicit 4-packet bound (`-c 4` on Linux/macOS; `-n 4` on Windows). Observe the resolved `<DEST_IP>`, the incoming packet `ttl=`, packet loss percentage, and RTT `min/avg/max`.\n\nRemember the golden rule: if your corporate network or cloud sandbox drops outbound ICMP (`100% packet loss`), do **not** stop or assume `example.com` is unreachable — proceed to Task 4 (`curl`) to test TCP `:443`!',
        commands: [
          {
            command: 'ping -c 4 example.com',
            platform: 'bash',
            description: 'Send exactly 4 ICMP Echo Requests to `example.com` and summarize RTT and loss.',
            platformVariants: {
              bash: 'ping -c 4 example.com',
              powershell: 'ping -n 4 example.com',
            },
            expectedOutput:
              'PING example.com (<DEST_IP>) 56(84) bytes of data.\n64 bytes from <DEST_IP>: icmp_seq=1 ttl=<TTL> time=<RTT_MS> ms\n--- example.com ping statistics ---\n4 packets transmitted, 4 received, 0% packet loss',
          },
        ],
        hints: [
          'Look at `ttl=<TTL>` (for example, `54` or `56`): most servers start IPv4 `TTL` at `64`, so `64 - <TTL>` estimates roughly how many Layer 3 router hops the **return** `Echo Reply` traversed!',
          'Containerized cloud devboxes and locked-down corporate Wi-Fi frequently block raw ICMP sockets or drop Echo Requests — compare with Task 4!',
        ],
        validationChecklist: [
          'Ran a bounded 4-packet `ping` command (`-c 4` or `-n 4`) so the command exited cleanly',
          'Recorded whether ICMP Echo succeeded (noting `<RTT_MS>` and `<TTL>`) or was filtered by local/network firewall policy',
        ],
      },
      {
        id: 'task-3-numeric-traceroute',
        title: '3. Trace hop-by-hop L3 routing and interpret * * * hops',
        instructions:
          'Run a numeric hop-by-hop trace (`-n` on Linux/macOS, `-d` on Windows) capped at 15 hops toward `example.com`. Skipping reverse-DNS (`-n` / `-d`) keeps output fast and clean.\n\nInspect the output from the **bottom hop upward**:\n- Identify Hop 1 (usually your `<DEFAULT_GATEWAY_IP>`, unless inside a cloud VM/container hypervisor).\n- Check whether any intermediate hops display `* * *` while later hops respond cleanly — direct real-world proof of Control Plane Policing (`CoPP`) rather than broken transit!',
        commands: [
          {
            command: 'traceroute -n -m 15 example.com || tracepath -n -m 15 example.com',
            platform: 'bash',
            description: 'Trace up to 15 numeric Layer 3 hops toward `example.com` (`tracepath` fallback requires no root privileges on minimal Linux).',
            platformVariants: {
              bash: 'traceroute -n -m 15 example.com || tracepath -n -m 15 example.com',
              powershell: 'tracert -d -h 15 example.com',
            },
            expectedOutput:
              ' 1  <DEFAULT_GATEWAY_IP>   1.120 ms   0.980 ms   0.945 ms\n 2  <ISP_OR_VPC_HOP_IP>    4.310 ms   4.190 ms   4.250 ms\n 3  * * *\n ...\n <N> <DEST_IP>             18.420 ms  18.310 ms  18.505 ms',
          },
        ],
        hints: [
          'If neither `traceroute` nor `tracepath` is installed on a minimal Linux container, check `Task troubleshooting` below or inspect `ping -c 1 -t 1 example.com` / `ping -c 1 -t 2 example.com` (manual TTL stepping!).',
          'Notice how latency should generally rise with geographic distance; a single middle hop showing `85 ms` when the next hop shows `16 ms` only means that router’s control-plane CPU delayed generating the ICMP reply!',
        ],
        validationChecklist: [
          'Executed a numeric, max-hop-bounded path trace (`traceroute -n -m 15`, `tracepath -n -m 15`, or `tracert -d -h 15`)',
          'Evaluated hops from the destination upward rather than misdiagnosing isolated middle-hop `* * *` lines as transit packet loss',
        ],
      },
      {
        id: 'task-4-curl-end-to-end-timing',
        title: '4. Verify DNS + TCP + TLS + HTTP and measure per-layer latency with curl',
        instructions:
          'Now run `curl` (`curl.exe` on Windows PowerShell) to test the actual application protocol stack (`DNS -> TCP :443 -> TLS -> HTTP GET`) and print a quantitative timing breakdown across every layer.\n\nCompare `time_namelookup`, `time_connect`, `time_appconnect`, and `time_starttransfer`: notice how a single `curl` command proves L3 routing, L4 firewall allow, L6 TLS certificate validity, and L7 HTTP `200` in under a second — even on networks where `ping` and `traceroute` were blocked!',
        commands: [
          {
            command:
              'curl -sv -o /dev/null --connect-timeout 5 -w "\\ndns=%{time_namelookup}s tcp=%{time_connect}s tls=%{time_appconnect}s ttfb=%{time_starttransfer}s http=%{http_code}\\n" https://example.com',
            platform: 'bash',
            description: 'Run verbose HTTPS `GET` check and print DNS, TCP handshake, TLS handshake, and TTFB timings.',
            platformVariants: {
              bash: 'curl -sv -o /dev/null --connect-timeout 5 -w "\\ndns=%{time_namelookup}s tcp=%{time_connect}s tls=%{time_appconnect}s ttfb=%{time_starttransfer}s http=%{http_code}\\n" https://example.com',
              powershell:
                'curl.exe -sv -o NUL --connect-timeout 5 -w "`ndns=%{time_namelookup}s tcp=%{time_connect}s tls=%{time_appconnect}s ttfb=%{time_starttransfer}s http=%{http_code}`n" https://example.com',
            },
            expectedOutput:
              '* Trying <DEST_IP>:443...\n* Connected to example.com (<DEST_IP>) port 443\n* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384\n< HTTP/2 200\ndns=<DNS_S>s tcp=<TCP_S>s tls=<TLS_S>s ttfb=<TTFB_S>s http=200',
          },
        ],
        hints: [
          'On Windows PowerShell, you can also run `Test-NetConnection -ComputerName example.com -Port 443 -InformationLevel Detailed` to see local interface, source address, and `TcpTestSucceeded : True` in one PowerShell object.',
          'Subtract `tcp` from `tls` (`time_appconnect - time_connect`) to see the pure TLS 1.3 handshake cost!',
        ],
        validationChecklist: [
          'Observed `* Connected to example.com (<DEST_IP>) port 443`, valid TLS negotiation, and `http=200`',
          'Compared `dns`, `tcp`, `tls`, and `ttfb` timestamps to separate network transport time from server response time',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'ts-lab4-traceroute-missing',
        symptom: '`traceroute: command not found` and `tracepath: command not found` on minimal Linux / container',
        likelyCause:
          'Minimal Debian/Ubuntu/Alpine containers omit `traceroute` and `iputils-tracepath` by default.',
        diagnosticCommand: 'ping -c 1 -t 1 example.com; ping -c 1 -t 2 example.com',
        resolution:
          'Install `iputils-tracepath` (`sudo apt-get install -y iputils-tracepath` on personal Linux VMs) or step `ping -c 1 -t <TTL>` manually (`-i <TTL>` on macOS/Windows) to watch `Time to live exceeded` from each hop!',
      },
      {
        id: 'ts-lab4-icmp-blocked',
        symptom: '`ping` and `traceroute` show 100% timeouts, yet Task 4 `curl https://example.com` returns `http=200`',
        likelyCause:
          'Your corporate firewall, campus network, or cloud container sandbox drops outbound ICMP and high-port UDP while allowing outbound `TCP/443`.',
        resolution:
          'This is expected on ICMP-restricted networks and demonstrates firsthand why `ping` failure never proves `TCP/443` is down! Confirm Task 4 (`curl`) succeeded and mark Tasks 2–3 complete after recording that ICMP was filtered.',
      },
      {
        id: 'ts-lab4-ps-curl-alias',
        symptom: 'PowerShell prints `Invoke-WebRequest : A parameter cannot be found that matches parameter name \'sv\'`',
        likelyCause:
          'Windows PowerShell 5.1 aliases `curl` to `Invoke-WebRequest` unless you include the `.exe` extension (`curl.exe`).',
        diagnosticCommand: 'curl.exe --version',
        resolution:
          'Switch to the PowerShell variant button above and run `curl.exe` explicitly.',
      },
    ],
    cleanupInstructions:
      'No cleanup is needed. Every command in Lab 4 is read-only and sends only standard diagnostic queries to your own OS routing table and IANA-reserved `example.com`.',
  },
};

const safePacketCaptureLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '25–35 minutes',
  description:
    'ETHICAL & LEGAL SAFETY NOTICE: Never capture network traffic or scan ports on shared, corporate, academic, cloud, or third-party networks without explicit ownership or written authorization, and NEVER disable host firewalls. In this lab, you will safely inspect a complete TCP 3-way handshake (`[S]`, `[S.]`, `[.]`), HTTP `GET`/`200 OK` exchange (`[P.]`), and connection teardown (`[F.]`) strictly on your own machine’s isolated loopback interface (`lo` / `127.0.0.1:8080`) using bounded `tcpdump` or Wireshark (`tshark`) filters. Note: raw packet capture requires local `sudo` (`CAP_NET_RAW`) on Linux/macOS or Administrator + Npcap Loopback Adapter on Windows.',
  learningObjectives: [
    'Apply ethical, legal, and operational guardrails for packet capture: strict loopback isolation (`127.0.0.1`), narrow BPF capture filters (`tcp port 8080`), and bounded packet counts (`-c 20`)',
    'Start a benign, loopback-only local HTTP listener (`127.0.0.1:8080`) and verify with `ss` / `netstat` / `Get-NetTCPConnection` that it is NOT exposed on external interfaces',
    'Capture and decode a real local TCP 3-way handshake, HTTP payload push, and `FIN` teardown using `tcpdump` (`-i lo -nn -S -c 20`) or Wireshark loopback display filter `tcp.port == 8080`',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'network-diagnostic-toolkit',
      label: 'Sockets, HTTP/TLS Probing, and Packet Capture',
      description: 'Understand `tcpdump` flags (`[S]`, `[S.]`, `[.]`, `[P.]`, `[F.]`), BPF capture filters vs. Wireshark display filters, and safety boundaries.',
    },
    {
      type: 'tool',
      label: 'Personal workstation/VM with root/sudo (`tcpdump`) or Windows Administrator + Wireshark/Npcap',
      description: 'Raw packet capture requires `sudo` / `CAP_NET_RAW` on Linux/macOS (`lo` / `lo0`) or Wireshark installed with "Npcap Loopback Adapter" on Windows. Never attempt unauthorized privilege elevation on managed machines.',
      installUrl: 'https://www.wireshark.org/download.html',
    },
  ],
  content: {
    environment: [
      {
        tool: 'Python 3 (for benign local 127.0.0.1:8080 test listener)',
        version: '>= 3.8',
        installUrl: 'https://www.python.org/downloads/',
        verifyCommand: 'python3 --version || python --version',
      },
      {
        tool: 'tcpdump (Linux/macOS) or Wireshark / tshark with Npcap Loopback (Windows)',
        installUrl: 'https://www.wireshark.org/download.html',
        verifyCommand: 'tcpdump --version || tshark --version',
      },
    ],
    tasks: [
      {
        id: 'task-1-start-loopback-listener',
        title: '1. Start a strictly loopback-bound local HTTP listener (127.0.0.1:8080)',
        instructions:
          'SAFETY CHECK: Only perform packet capture on a personal machine or isolated lab VM where you have legitimate `sudo` / Administrator privileges. Never disable your OS firewall, and never capture on shared Wi-Fi or corporate LAN interfaces without written authorization.\n\nIn **Terminal 1**, start Python’s built-in HTTP server in an empty temporary folder bound **strictly to `127.0.0.1` port `8080`** (`--bind 127.0.0.1` ensures no other device on your LAN can connect to it). Then in **Terminal 2**, verify with `ss`/`netstat`/`Get-NetTCPConnection` that the listener is bound to `127.0.0.1:8080` and NOT `0.0.0.0:8080`.',
        commands: [
          {
            command: 'mkdir -p /tmp/atlas-loopback-lab && python3 -m http.server 8080 --bind 127.0.0.1 --directory /tmp/atlas-loopback-lab',
            platform: 'bash',
            description: 'Terminal 1: Start a temporary local HTTP server bound exclusively to `127.0.0.1:8080` (leave running during Tasks 2–3).',
            platformVariants: {
              bash: 'mkdir -p /tmp/atlas-loopback-lab && python3 -m http.server 8080 --bind 127.0.0.1 --directory /tmp/atlas-loopback-lab',
              powershell:
                'New-Item -ItemType Directory -Force -Path "$env:TEMP\\atlas-loopback-lab" | Out-Null; python -m http.server 8080 --bind 127.0.0.1 --directory "$env:TEMP\\atlas-loopback-lab"',
            },
            expectedOutput:
              'Serving HTTP on 127.0.0.1 port 8080 (http://127.0.0.1:8080/) ...',
          },
          {
            command: 'ss -tln "( sport = :8080 )" || netstat -an | grep 8080',
            platform: 'bash',
            description: 'Terminal 2: Confirm the socket is bound strictly to `127.0.0.1:8080` (loopback only).',
            platformVariants: {
              bash: 'ss -tln "( sport = :8080 )" || netstat -an | grep 8080',
              powershell:
                'Get-NetTCPConnection -LocalPort 8080 -State Listen | Select-Object LocalAddress, LocalPort, State, OwningProcess',
            },
            expectedOutput:
              'State   Recv-Q  Send-Q   Local Address:Port   Peer Address:Port\nLISTEN  0       5        127.0.0.1:8080       0.0.0.0:*',
          },
        ],
        hints: [
          'If port `8080` is already in use on your machine (`Address already in use`), pick an unused local port like `18080` consistently across Tasks 1–3.',
          'Notice `--bind 127.0.0.1`: omitting `--bind` in `python3 -m http.server` binds `0.0.0.0` (all interfaces) by default — verifying with `ss -tln` catches accidental wildcard exposure immediately!',
        ],
        validationChecklist: [
          'Reviewed the ethical/legal safety boundary: capturing strictly on my own loopback interface (`127.0.0.1`) with host firewall untouched',
          'Verified in Terminal 2 that port `8080` is listening strictly on `127.0.0.1:8080` (not `0.0.0.0:8080`)',
        ],
      },
      {
        id: 'task-2-start-bounded-loopback-capture',
        title: '2. Start a bounded loopback capture with tcpdump or Wireshark',
        instructions:
          'In **Terminal 2**, start a packet capture scoped **exclusively** to the loopback interface (`lo` on Linux, `lo0` on macOS, or `Adapter for loopback traffic capture` in Wireshark / `tshark` on Windows) with BPF capture filter `tcp port 8080` and packet cap `-c 20`.\n\n**Privilege note:** Raw socket capture requires `sudo` (`CAP_NET_RAW`) on Linux/macOS or an Administrator session / Npcap permission on Windows. If you are on a managed corporate device without `sudo`/Npcap permissions, do **not** attempt to bypass access controls — inspect the Wireshark GUI instructions or use the **Mark as Blocked / Need Review** button honestly.\n\nIf you prefer the **Wireshark GUI**:\n1. Select **Adapter for loopback traffic capture** (`lo` / `lo0`).\n2. Set the **Capture Filter** box (before starting) to `tcp port 8080` and click the blue shark-fin Start button.\n3. Set the top **Display Filter** bar to `tcp.port == 8080` (notice `==` in Display Filter vs. space in BPF Capture Filter!).',
        commands: [
          {
            command: "sudo tcpdump -i lo -nn -S -c 20 'tcp port 8080'",
            platform: 'bash',
            description: 'Terminal 2 (Linux; use `-i lo0` on macOS): Capture at most 20 numeric TCP packets on loopback port `8080` (waits for Task 3 request).',
            platformVariants: {
              bash: "sudo tcpdump -i lo -nn -S -c 20 'tcp port 8080'",
              powershell:
                '& "C:\\Program Files\\Wireshark\\tshark.exe" -i "Adapter for loopback traffic capture" -f "tcp port 8080" -Y "tcp.port == 8080" -c 20',
            },
            expectedOutput:
              'tcpdump: verbose output suppressed, use -v[v]... for full protocol decode\nlistening on lo, link-type EN10MB (Ethernet), snapshot length 262144 bytes',
          },
        ],
        hints: [
          'On macOS, the loopback interface is named `lo0` (`sudo tcpdump -i lo0 -nn -S -c 20 \'tcp port 8080\'`).',
          'Notice how `-f "tcp port 8080"` in `tshark` is the kernel BPF **Capture Filter**, while `-Y "tcp.port == 8080"` is the Wireshark **Display Filter**.',
        ],
        validationChecklist: [
          'Started a loopback-only capture (`lo`, `lo0`, or Npcap Loopback Adapter) restricted to `tcp port 8080` (or Wireshark Display Filter `tcp.port == 8080`)',
          'Confirmed the capture is bounded (`-c 20` or manual Stop in Wireshark) and does NOT capture physical Wi-Fi/Ethernet traffic',
        ],
      },
      {
        id: 'task-3-trigger-request-and-decode-flags',
        title: '3. Trigger one local HTTP request and decode the TCP lifecycle',
        instructions:
          'Open **Terminal 3** and run a single `curl` request against `http://127.0.0.1:8080/`. Immediately switch back to **Terminal 2** (or Wireshark) and trace every phase of the TCP connection on the wire:\n1. **3-way handshake:** `127.0.0.1.<EPHEMERAL_PORT> > 127.0.0.1.8080: Flags [S]` (`SYN`) -> `Flags [S.]` (`SYN-ACK`) -> `Flags [.]` (`ACK`).\n2. **HTTP Request & Response:** `Flags [P.]` carrying the `GET / HTTP/1.1` bytes (`length 78`), ACKed by the server, followed by `Flags [P.]` from `:8080` carrying `HTTP/1.0 200 OK`.\n3. **Graceful teardown:** `Flags [F.]` (`FIN-ACK`) and final `Flags [.]` (`ACK`) closing both directions cleanly!',
        commands: [
          {
            command: 'curl -s -i http://127.0.0.1:8080/',
            platform: 'bash',
            description: 'Terminal 3: Send one HTTP `GET` request over `127.0.0.1:8080` to generate loopback packets.',
            platformVariants: {
              bash: 'curl -s -i http://127.0.0.1:8080/',
              powershell: 'curl.exe -s -i http://127.0.0.1:8080/',
            },
            expectedOutput:
              'HTTP/1.0 200 OK\nServer: SimpleHTTP/0.6 Python/3.x\nContent-type: text/html; charset=utf-8',
          },
        ],
        expectedOutput:
          'In Terminal 2 (tcpdump) or Wireshark, you should see ~10 packets on 127.0.0.1:\n127.0.0.1.<EPHEMERAL> > 127.0.0.1.8080: Flags [S], seq <CLIENT_ISN>, length 0\n127.0.0.1.8080 > 127.0.0.1.<EPHEMERAL>: Flags [S.], seq <SERVER_ISN>, ack <CLIENT_ISN+1>, length 0\n127.0.0.1.<EPHEMERAL> > 127.0.0.1.8080: Flags [.], ack <SERVER_ISN+1>, length 0\n127.0.0.1.<EPHEMERAL> > 127.0.0.1.8080: Flags [P.], ... length <REQ_BYTES>\n127.0.0.1.8080 > 127.0.0.1.<EPHEMERAL>: Flags [P.], ... length <RESP_BYTES>\n127.0.0.1.8080 > 127.0.0.1.<EPHEMERAL>: Flags [F.], ... length 0',
        hints: [
          'Because one request generates ~10 packets (less than `-c 20`), press `Ctrl+C` in Terminal 2 once you see the `[F.]` (`FIN`) packets, or run `curl` a second time so `-c 20` exits automatically!',
          'Bonus experiment: stop the Python server in Terminal 1 (`Ctrl+C`), keep `tcpdump` running, and run `curl http://127.0.0.1:8080/` once — watch `127.0.0.1.8080 > 127.0.0.1.<EPHEMERAL>: Flags [R.]` (`TCP RST`) appear in `< 1 ms`!',
        ],
        validationChecklist: [
          'Identified the 3-way handshake (`[S]`, `[S.]`, `[.]`) and verified `<CLIENT_ISN+1>` in the server’s `ack` field',
          'Identified `[P.]` payload segments and `[F.]` connection teardown segments on `127.0.0.1:8080`',
          'Stopped both `tcpdump`/Wireshark and the temporary `127.0.0.1:8080` Python HTTP server when finished',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'ts-lab5-lo-macos',
        symptom: '`tcpdump: lo: No such device exists` on macOS',
        likelyCause: 'macOS names its loopback interface `lo0` rather than `lo`.',
        diagnosticCommand: 'ifconfig lo0',
        resolution:
          "Replace `-i lo` with `-i lo0`: `sudo tcpdump -i lo0 -nn -S -c 20 'tcp port 8080'`.",
      },
      {
        id: 'ts-lab5-perm-denied',
        symptom: '`tcpdump: lo: You don\'t have permission to capture on that device`',
        likelyCause:
          'Opening raw `AF_PACKET` / BPF capture sockets requires `sudo` (`CAP_NET_RAW`) on Linux/macOS or Administrator / Npcap group membership on Windows.',
        resolution:
          'On your own personal machine/VM, prepend `sudo` (Linux/macOS) or launch Wireshark / PowerShell with Administrator rights and Npcap installed. On a restricted corporate/school device without `sudo`, do NOT attempt to circumvent permissions — mark the lab `Blocked / Need Review` until on a personal lab VM.',
      },
      {
        id: 'ts-lab5-wireshark-filter-error',
        symptom: 'Wireshark Capture Filter box turns red when typing `tcp.port == 8080`',
        likelyCause:
          '`tcp.port == 8080` is Wireshark **Display Filter** syntax; the pre-capture **Capture Filter** box requires libpcap BPF syntax (`tcp port 8080`).',
        resolution:
          'Use `tcp port 8080` in the Capture Filter box before starting capture, and `tcp.port == 8080` in the Display Filter bar at the top of the packet list.',
      },
    ],
    cleanupInstructions:
      'Press `Ctrl+C` in Terminal 1 to stop the temporary `python3 -m http.server 8080 --bind 127.0.0.1` listener, press `Ctrl+C` (or click the red Stop square in Wireshark) to ensure packet capture has stopped, and optionally remove the empty `/tmp/atlas-loopback-lab` folder.',
    cleanupSteps: [
      {
        description: 'Verify port 8080 is closed and remove the empty temporary directory',
        command: 'rm -rf /tmp/atlas-loopback-lab && (ss -tln "( sport = :8080 )" || netstat -an | grep 8080 || true)',
        platform: 'bash',
        effect: 'Removes `/tmp/atlas-loopback-lab` and confirms no listener remains on `127.0.0.1:8080`.',
        destructive: false,
      },
      {
        description: 'Windows PowerShell: remove temporary directory and confirm port 8080 is closed',
        command:
          'Remove-Item -Recurse -Force "$env:TEMP\\atlas-loopback-lab" -ErrorAction SilentlyContinue; Get-NetTCPConnection -LocalPort 8080 -ErrorAction SilentlyContinue',
        platform: 'powershell',
        effect: 'Removes `$env:TEMP\\atlas-loopback-lab` and prints nothing once port `8080` is closed.',
        destructive: false,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-network-diagnostic-toolkit': hostDnsAndPathLesson,
    'net-socket-http-and-packet-capture-tools': socketHttpAndCaptureLesson,
  },
  labs: {
    'net-lab-traceroute-and-diagnostics': tracerouteAndDiagnosticsLab,
    'net-lab-safe-packet-capture': safePacketCaptureLab,
  },
  simulations: {},
};

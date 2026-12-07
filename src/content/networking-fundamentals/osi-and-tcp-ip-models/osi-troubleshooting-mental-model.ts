import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const osiDiagnosticIsolationScene: SceneDefinition = {
  id: 'net-osi-troubleshooting-isolation-map',
  type: 'topology',
  title: 'Systematic Layer-by-Layer Fault Isolation Across L1–L7',
  description:
    'Maps concrete outage symptoms — L2 ARP INCOMPLETE, L3 firewall/routing drops, L4 TCP RST vs. SYN timeout, and L6/L7 TLS or HTTP 502 errors — onto the exact network boundary where each occurs and what lower layers it already proves healthy.',
  boundaries: [
    {
      id: 'local-lan-zone',
      label: 'Client & Local Subnet (L1 Carrier · L2 VLAN/ARP)',
      kind: 'network',
      nodeIds: ['clientHost', 'lanSwitchGw'],
    },
    {
      id: 'routed-path-zone',
      label: 'Routed Transit & Firewall Perimeter (L3 IP / SG / NACL)',
      kind: 'trust',
      nodeIds: ['transitFirewall'],
    },
    {
      id: 'service-endpoint-zone',
      label: 'Target Endpoint & Upstream App (L4 TCP · L6 TLS · L7 HTTP)',
      kind: 'scope',
      nodeIds: ['edgeIngress', 'appUpstream'],
    },
  ],
  nodes: [
    {
      id: 'clientHost',
      type: 'client',
      label: 'Client Host (ethtool / dig / curl)',
      position: { x: 30, y: 150 },
      data: {
        L1_Check: 'ip link / ethtool eth0',
        DNS_Check: 'dig +short api.atlas.example',
      },
      status: 'active',
    },
    {
      id: 'lanSwitchGw',
      type: 'network',
      label: 'LAN VLAN & Gateway ARP (L2)',
      position: { x: 195, y: 150 },
      data: {
        L2_Check: 'ip neigh show',
        HealthyState: '10.0.1.1 REACHABLE',
      },
      status: 'active',
    },
    {
      id: 'transitFirewall',
      type: 'firewall',
      label: 'Router & Stateful Firewall (L3/L4)',
      position: { x: 365, y: 150 },
      data: {
        L3_Check: 'ip route get / mtr',
        DropBehavior: 'Silent SYN timeout if blocked',
      },
      status: 'active',
    },
    {
      id: 'edgeIngress',
      type: 'loadbalancer',
      label: 'Edge Reverse Proxy (:443 TCP/TLS)',
      position: { x: 535, y: 80 },
      data: {
        L4_Check: 'ss -tlpn / nc -vz',
        L6_Check: 'openssl s_client -servername',
      },
      status: 'active',
    },
    {
      id: 'appUpstream',
      type: 'server',
      label: 'App Worker (:8080 HTTP)',
      position: { x: 535, y: 235 },
      data: {
        L7_Check: 'curl -v / upstream logs',
        FaultSignal: '502 if :8080 sends TCP RST',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'diag-l1-l2',
      source: 'clientHost',
      target: 'lanSwitchGw',
      edgeType: 'network',
      label: 'L1 Carrier UP + L2 ARP',
      flow: 'allow',
    },
    {
      id: 'diag-l3',
      source: 'lanSwitchGw',
      target: 'transitFirewall',
      edgeType: 'network',
      label: 'L3 Route & SG Policy',
      flow: 'allow',
    },
    {
      id: 'diag-l4-l6',
      source: 'transitFirewall',
      target: 'edgeIngress',
      edgeType: 'request',
      label: 'L4 TCP :443 + L6 TLS 1.3',
      flow: 'allow',
    },
    {
      id: 'diag-l7-upstream',
      source: 'edgeIngress',
      target: 'appUpstream',
      edgeType: 'dependency',
      label: 'Proxy → :8080 HTTP Upstream',
      flow: 'allow',
    },
  ],
  states: [
    {
      id: 'diag-healthy',
      label: 'Baseline: Healthy L1–L7 Path',
      description:
        'Physical link has carrier, gateway ARP is REACHABLE, L3 routing/firewall permit TCP :443, TLS 1.3 validates cleanly, and the :8080 upstream returns HTTP 200 OK.',
      edgeOverrides: {
        'diag-l1-l2': { animated: true, flow: 'allow' },
        'diag-l3': { animated: true, flow: 'allow' },
        'diag-l4-l6': { animated: true, flow: 'allow' },
        'diag-l7-upstream': { animated: true, flow: 'allow' },
      },
    },
    {
      id: 'diag-l2-vlan-arp',
      label: 'L2 Fault: Wrong VLAN / ARP INCOMPLETE',
      description:
        'ip link shows LOWER_UP (L1 healthy), but ip neigh shows 10.0.1.1 INCOMPLETE (`No route to host` / EHOSTUNREACH) because a switch port VLAN mismatch blocks gateway ARP replies.',
      nodeOverrides: {
        lanSwitchGw: { status: 'error', data: { Symptom: '10.0.1.1 INCOMPLETE (VLAN mismatch)' } },
        transitFirewall: { status: 'inactive' },
        edgeIngress: { status: 'inactive' },
        appUpstream: { status: 'inactive' },
      },
      edgeOverrides: {
        'diag-l1-l2': { flow: 'blocked', label: 'ARP Broadcast unanswered' },
        'diag-l3': { flow: 'blocked' },
        'diag-l4-l6': { flow: 'blocked' },
        'diag-l7-upstream': { flow: 'blocked' },
      },
    },
    {
      id: 'diag-l3-drop-vs-l4-rst',
      label: 'L3 Silent DROP (Timeout) vs. L4 Closed Port (RST)',
      description:
        'A Security Group DROP at L3/L4 swallows SYN packets silently (`Operation timed out`), whereas an immediate `Connection refused` (TCP RST) from Edge :443 proves L1–L3 routing works!',
      nodeOverrides: {
        transitFirewall: { status: 'error', data: { Action: 'Silent SYN DROP → Timeout' } },
        edgeIngress: { status: 'inactive' },
        appUpstream: { status: 'inactive' },
      },
      edgeOverrides: {
        'diag-l3': { flow: 'allow' },
        'diag-l4-l6': { flow: 'deny', label: 'Firewall DROP → SYN retransmits & timeout' },
        'diag-l7-upstream': { flow: 'blocked' },
      },
    },
    {
      id: 'diag-l7-502-upstream',
      label: 'L7 HTTP 502: Client L1–L6 Healthy, Upstream Dead',
      description:
        'Receiving HTTP 502 over HTTPS proves DNS, L2 ARP, L3 routing, L4 TCP :443, and L6 TLS between Client and Edge Proxy are 100% healthy — the fault is TCP RST on the internal :8080 backend!',
      nodeOverrides: {
        appUpstream: { status: 'error', data: { Fault: 'Process crashed → TCP RST on :8080' } },
      },
      edgeOverrides: {
        'diag-l1-l2': { flow: 'allow' },
        'diag-l3': { flow: 'allow' },
        'diag-l4-l6': { animated: true, flow: 'allow', label: 'TLS 1.3 + HTTP 502 Delivered' },
        'diag-l7-upstream': { flow: 'deny', label: 'Internal :8080 Connection Refused (RST)' },
      },
    },
  ],
};

const osiDiagnosticMapLesson: LessonBody = {
  learningObjectives: [
    'Attribute concrete error signals (`NO-CARRIER`, ARP `INCOMPLETE`, `ENETUNREACH`, `Connection timed out`, `Connection refused`, `NXDOMAIN`/`SERVFAIL`, TLS alerts, and HTTP `502`/`503`/`504`) to their exact originating layer',
    'Explain the critical diagnostic difference between `Connection refused` (`TCP RST`) and `Connection timed out` (unanswered `SYN` retransmissions)',
    'Use each observed symptom to immediately rule out healthy lower layers instead of guessing blindly',
    'Pair every layer from L1 to L7 with fast, non-destructive Linux/CLI verification commands',
  ],
  analogy:
    'Troubleshooting without a layered mental model is like restarting your kitchen toaster because a city-wide power substation tripped — or calling the electric utility when only the bread slot is jammed. Each error message tells you exactly how high up the building electricity already reached.',
  visualization: osiDiagnosticIsolationScene,
  sections: [
    {
      heading: 'Every Error Message Proves Which Lower Layers Already Work',
      blocks: [
        {
          type: 'paragraph',
          text: 'The true power of the OSI mental model during a 3:00 AM production incident is **deductive elimination**. Because upper layers ride inside lower-layer PDUs, receiving a protocol-specific response from a remote endpoint mathematically **proves** every lower layer along that hop succeeded! Conversely, a failure at Layer 1 or Layer 2 makes every Layer 7 curl/browser test fail simultaneously.',
        },
        {
          type: 'comparisonTable',
          headers: [
            'Layer',
            'Classic Symptom / Error Text',
            'What Is ALREADY Proven Healthy',
            'Targeted Verification Command',
          ],
          rows: [
            [
              '**L1 Physical**',
              '`NO-CARRIER`, `state DOWN`, rising RX `crc_errors` / `frame` drops',
              'Nothing yet — electrical/optical carrier or transceiver link is down or noisy',
              '`ip -s link show eth0`, `ethtool eth0`',
            ],
            [
              '**L2 Data Link / ARP**',
              'Link `LOWER_UP`, but `No route to host` (`EHOSTUNREACH`) & `10.0.1.1 INCOMPLETE`',
              'L1 cable/optics have carrier (`LOWER_UP`), but VLAN tag, STP, or gateway L2 reachability is broken',
              '`ip neigh show`, `tcpdump -ni eth0 arp`',
            ],
            [
              '**L3 Network / Routing**',
              '`Network is unreachable` (`ENETUNREACH`), `TTL expired in transit`, or silent blackhole',
              'Local L1/L2 NIC up (if packet left host), but local route missing, routing loop, or firewall `DROP`',
              '`ip route get <ip>`, `ping <ip>`, `mtr -n <ip>`',
            ],
            [
              '**L4 Transport (`RST`)**',
              '`Connection refused` (`ECONNREFUSED` via `TCP [RST, ACK]`)',
              '**L1, L2, and L3 bidirectional IP routing to the target host are 100% working!** Process not listening on `:port` (or `REJECT` rule)',
              '`ss -tlpn` (on server), `nc -vz <ip> <port>`',
            ],
            [
              '**L4/L3 Timeout**',
              '`Connection timed out` (`ETIMEDOUT` after `SYN` retransmissions)',
              'DNS resolved IP and local route/ARP sent `SYN`, but firewall `DROP`s silently, return route is missing, or host is dead',
              '`tcpdump -ni eth0 "host <ip> and tcp"`, check cloud SG/NACL',
            ],
            [
              '**L7/L4 DNS**',
              '`Could not resolve host` (`NXDOMAIN`, `SERVFAIL`, `EAI_AGAIN` timeout)',
              'Application invoked resolver; if `SERVFAIL`/`NXDOMAIN` arrived, UDP/TCP 53 reachability to resolver works!',
              '`dig @<resolver> <name> +trace`, `resolvectl status`',
            ],
            [
              '**L6 TLS**',
              '`SSL certificate problem: certificate has expired` / `unknown CA` / `unrecognized_name`',
              '**DNS, L2 ARP, L3 routing, and L4 TCP 3-way handshake on `:443` all succeeded!**',
              '`openssl s_client -connect <host>:443 -servername <host>`',
            ],
            [
              '**L7 HTTP**',
              '`401`/`403`/`404` or `500` / `502 Bad Gateway` / `503` / `504 Gateway Timeout`',
              '**Client-to-server (or client-to-ingress) L1–L6 stack is completely healthy!** Fault is auth, routing rule, or internal backend',
              '`curl -v --connect-to ...`, inspect ingress & app logs',
            ],
          ],
        },
      ],
    },
    {
      heading: 'The Golden Distinction: `Connection Refused` vs. `Connection Timed Out`',
      blocks: [
        {
          type: 'paragraph',
          text: 'Junior engineers often lump `Connection refused` and `Connection timed out` together as "can’t connect to the port." Seasoned systems engineers treat them as **opposites** that point to completely different teams and config files:',
        },
        {
          type: 'list',
          items: [
            '**`Connection refused` (`ECONNREFUSED`, ~1 RTT — instant!):** Your `TCP SYN` crossed every switch, router, and firewall, arrived at the destination IP, and the target kernel actively sent back a **`TCP [RST, ACK]`** packet saying *"I am alive and reachable at Layer 3, and nobody has bound a listening socket on port 8080 (or an explicit `iptables -j REJECT` rule fired)."* Stop checking VPC route tables or subnets — check on the server whether the service crashed (`systemctl status`), bound to `127.0.0.1` instead of `0.0.0.0` (`ss -tlpn`), or is listening on `:3000` instead of `:8080`!',
            '**`Connection timed out` (`ETIMEDOUT`, 10–120 seconds — slow!):** Your kernel transmitted `TCP SYN`, waited 1s, retransmitted `SYN`, waited 2s, 4s, 8s... and heard **utter silence** (`0` packets back). Either a stateful firewall / AWS Security Group / Azure NSG **silently `DROP`ped** the `SYN` (cloud security groups drop silently rather than sending `RST` so port scanners are slowed down), an intermediate router blackholed the forward *or return* route, or the target host is powered off.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Binding a containerized Node.js, Python (`uvicorn`/`flask`), or Go dev server to `localhost` (`127.0.0.1:8080`) inside a Docker container or cloud VM is one of the top causes of `Connection refused`! `127.0.0.1` listens **only** on the loopback `lo` interface; external packets arriving on `eth0` hit no matching socket on `0.0.0.0:8080` and receive an instant `TCP RST`.',
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer Perspective: In AWS VPCs, **Security Groups** are stateful (allowing inbound `:443` automatically permits outbound return `[SYN, ACK]` traffic) and silently drop unauthorized inbound `SYN`s (`Connection timed out`), whereas **Network ACLs (NACLs)** are **stateless**! If a custom NACL allows inbound `:443` yet forgets to allow outbound ephemeral ports (`1024–65535`), your `SYN` reaches the server, the server sends `SYN-ACK`, and the NACL drops the return packet — looking identical to a `Connection timed out` on the client!',
        },
      ],
    },
    {
      heading: 'Decoding L6 TLS Errors and L7 HTTP `5xx` Nuances',
      blocks: [
        {
          type: 'paragraph',
          text: 'Once `TCP ESTABLISHED` succeeds, subtle upper-layer errors still trip teams up if they misread what failed:',
        },
        {
          type: 'list',
          items: [
            '**Missing Intermediate Certificate (`unable to get local issuer certificate`):** Works in desktop Chrome (which fetches missing intermediates via AIA URLs or caches them) yet **fails** in `curl`, Go, Python, or Kubernetes webhooks! Always serve the full `fullchain.pem` (leaf + intermediate CA) on the server, verified via `openssl s_client`.',
            '**Speaking TLS to a Plaintext Port (`tls: first record does not look like a TLS handshake` / `wrong version number`):** Occurs when `https://host:8080` connects to a cleartext HTTP port — the server replies `HTTP/1.1 400...` whose ASCII bytes (`0x48 0x54...`) OpenSSL misinterprets as an invalid TLS version header.',
            '**`502 Bad Gateway` vs. `503 Service Unavailable` vs. `504 Gateway Timeout`:** `502` means the reverse proxy received an invalid response or `TCP RST` from its upstream backend; `503` means zero healthy backend targets are registered in the load-balancer pool (e.g., failing Kubernetes `readinessProbe`s!) or rate-limiting/overload shedding is active; `504` means the backend accepted the TCP connection and request but took longer to respond than the proxy’s upstream read timeout (e.g., a 65-second slow SQL lock behind a 60-second ALB timeout).',
          ],
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-osi-troubleshooting-mental-model-1',
      type: 'scenario',
      difficulty: 'beginner',
      learningObjective:
        'Map concrete symptoms across physical links, Ethernet/ARP, IP routing, TCP connections, DNS, TLS, and HTTP to their originating layers',
      prompt:
        'From an application VM, you run `curl -v http://10.20.4.15:8080/health` and within `2 milliseconds` it prints `connect to 10.20.4.15 port 8080 failed: Connection refused`. What have you just proven, and what should you check first?',
      options: [
        {
          id: 'a',
          label: 'The VPC route table toward `10.20.4.0/24` is missing a gateway route; inspect subnet route propagation first',
          correct: false,
          explanation:
            'If routing were missing, no packet could reach `10.20.4.15` and return a `TCP RST` in 2 ms — you would see `ENETUNREACH` or a multi-second timeout.',
        },
        {
          id: 'b',
          label: 'The OS stub resolver cached a stale reverse DNS entry for `10.20.4.15`; flush `systemd-resolved` caches first',
          correct: false,
          explanation:
            '`10.20.4.15` is already an IPv4 literal, so forward DNS resolution was skipped and reverse DNS does not block TCP `connect()`.',
        },
        {
          id: 'c',
          label: 'L1–L3 reachability works; run `ss -tlpn` on `10.20.4.15` to verify a socket listens on `:8080`',
          correct: true,
          explanation:
            'Correct! An immediate `Connection refused` (`TCP RST`) proves packets traveled all the way there and back at L1–L3; no socket is accepting connections on `0.0.0.0:8080` (the app crashed, listens on another port, bound `127.0.0.1`, or a host firewall issued `REJECT`).',
        },
        {
          id: 'd',
          label: 'A stateful AWS Security Group on `10.20.4.15` is silently dropping inbound TCP `SYN` packets on port `8080`',
          correct: false,
          explanation:
            'AWS Security Groups silently `DROP` disallowed `SYN` packets (causing `Connection timed out`), never returning `TCP RST` (`Connection refused`).',
        },
      ],
    },
    {
      id: 'net-kc-osi-troubleshooting-mental-model-2',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Select targeted diagnostic tools (ethtool, ip neigh, ip route, ping, ss, dig, openssl s_client, curl) to prove or rule out each layer',
      prompt:
        'A bare-metal Linux host cannot reach its default gateway `10.0.1.1` or any external IP. `ip link show eth0` reports `<BROADCAST,MULTICAST,UP,LOWER_UP>`, and `ip neighbor show` reports `10.0.1.1 dev eth0 INCOMPLETE`. Which layer is failing and what is the most likely cause?',
      options: [
        {
          id: 'a',
          label: 'Layer 1 physical failure — the optical transceiver has no carrier signal on the fiber link',
          correct: false,
          explanation:
            '`LOWER_UP` confirms Layer 1 optical or electrical carrier link pulses are active between the NIC and the switch port.',
        },
        {
          id: 'b',
          label: 'Layer 2 Data Link failure — ARP Requests left over an active link with zero replies (e.g., VLAN mismatch)',
          correct: true,
          explanation:
            'Correct! `LOWER_UP` proves L1 carrier is healthy, while `INCOMPLETE` in the neighbor table proves outbound ARP Requests went unanswered on that Layer 2 broadcast domain (commonly an 802.1Q access VLAN mismatch on the switch port).',
        },
        {
          id: 'c',
          label: 'Layer 6 TLS failure — system clock skew caused X.509 verification to reject gateway neighbor packets',
          correct: false,
          explanation:
            'TLS operates in user space over established TCP sockets and never participates in local IPv4 gateway ARP resolution.',
        },
        {
          id: 'd',
          label: 'Layer 7 DNS failure — empty `/etc/resolv.conf` prevented resolving `10.0.1.1` to a local interface MAC',
          correct: false,
          explanation:
            'Reaching `10.0.1.1` by IPv4 address uses Layer 2 ARP directly without querying DNS.',
        },
      ],
    },
    {
      id: 'net-kc-osi-troubleshooting-mental-model-3',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective:
        'Map concrete symptoms across physical links, Ethernet/ARP, IP routing, TCP connections, DNS, TLS, and HTTP to their originating layers',
      prompt:
        'Mobile clients work in Chrome on laptops yet a Python backend microservice calling `https://payments.partner.example/charge` fails with `SSL: CERTIFICATE_VERIFY_FAILED (unable to get local issuer certificate)`. What does this diagnose?',
      options: [
        {
          id: 'a',
          label: 'Layer 3 BGP blackhole dropping outbound port `443` packets between the backend VPC and partner edge',
          correct: false,
          explanation:
            'Receiving an SSL certificate verification error proves TCP `:443` and `ServerHello` already arrived over a working L3 path.',
        },
        {
          id: 'b',
          label: 'Layer 4 ephemeral port exhaustion on the Python client host preventing new outbound TLS connections',
          correct: false,
          explanation:
            'Ephemeral port exhaustion fails `connect()` locally (`EADDRNOTAVAIL`) before any TCP handshake or TLS handshake can begin.',
        },
        {
          id: 'c',
          label: 'Layer 2 duplicate MAC conflict on the partner LAN corrupting TLS frames before Python reads headers',
          correct: false,
          explanation:
            'A Layer 2 MAC conflict causes packet loss or ARP flapping, never a deterministic missing-intermediate X.509 verification error.',
        },
        {
          id: 'd',
          label: 'Layer 6 TLS chain issue: the server serves only its leaf cert without the intermediate CA',
          correct: true,
          explanation:
            'Correct! Missing intermediate certificates are a textbook TLS pitfall where desktop browsers mask the misconfiguration via cached intermediates or Authority Information Access (AIA) fetching while strict `curl`/Python/Go/JVM trust stores reject the incomplete chain.',
        },
      ],
    },
  ],
};

const multiLayerFailureInteractionsLesson: LessonBody = {
  learningObjectives: [
    'Compare Bottom-Up (L1 → L7), Top-Down (L7 → L1), and Divide-and-Conquer (L3/L4 bisect) troubleshooting strategies and select the fastest approach per incident type',
    'Explain why real protocols (DNS over UDP/TCP 53, TLS over TCP, HTTP behind L7 reverse proxies) span or split OSI layers during outages',
    'Diagnose cross-layer masquerading faults — including Path MTU blackholes stalling TLS handshakes, DNS UDP truncation failing over to blocked TCP/53, and reverse proxies splitting client vs. upstream TCP sessions',
  ],
  sections: [
    {
      heading: 'Choosing Your Triage Strategy: Bottom-Up, Top-Down, or Divide-and-Conquer',
      blocks: [
        {
          type: 'paragraph',
          text: 'Knowing all seven layers does not mean you should blindly test Layer 1 cables every time an API returns an error! Experienced engineers pick one of three traversal strategies depending on where they have shell access and what symptom triggered the page:',
        },
        {
          type: 'comparisonTable',
          headers: ['Strategy', 'Starting Point & Flow', 'When It Wins Fastest', 'When It Wastes Time'],
          rows: [
            [
              '**Bottom-Up (`L1 → L7`)**',
              'Check NIC carrier → ARP/VLAN → IP route → `ping` → TCP port → TLS/HTTP',
              'Newly racked bare-metal servers, fresh VM/VPC subnet bootstrapping, total host isolation',
              'Debugging a single broken API route when SSH and other services on the host already work!',
            ],
            [
              '**Top-Down (`L7 → L1`)**',
              'Run `curl -v https://...` first; read HTTP/TLS/TCP/DNS output and drop down only if transport fails',
              'Remote SaaS/cloud APIs where you have zero access to switches/cables and 90% of bugs are auth, DNS, TLS, or `5xx`',
              'Total datacenter power/link cuts where every high-level tool blocks on 30-second timeouts',
            ],
            [
              '**Divide-and-Conquer (Bisect at `L3/L4`)**',
              'Test `nc -vz <ip> 443` (or `ping <ip>`). If it **passes**, L1–L4 are healthy → jump UP to L6/L7 & DNS! If it **fails**, jump DOWN to L1–L3!',
              'High-pressure production incidents — cuts a 7-layer search space in half in under 2 seconds!',
              'Requires knowing the target IP (run `dig +short` alongside `nc` so DNS doesn’t muddy the bisect)',
            ],
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'A 10-second Divide-and-Conquer one-liner sequence during an incident',
          code: `# 1. Isolate DNS (L7 over L4/53) from IP reachability:
$ dig +short api.atlas.example
198.51.100.42

# 2. Bisect L1–L4 by IP & TCP port (2s timeout, bypasses TLS & HTTP):
$ nc -vz -w 2 198.51.100.42 443
Connection to 198.51.100.42 443 port [tcp/https] succeeded!

# 3. L1–L4 proven healthy! Inspect L6 TLS + L7 HTTP timing breakdown in one pass:
$ curl -svo /dev/null -w "dns:%{time_namelookup}s tcp:%{time_connect}s tls:%{time_appconnect}s ttfb:%{time_starttransfer}s http:%{http_code}\n" https://api.atlas.example/v1/health`,
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'DevOps Engineer Perspective: That `curl -w` timing string above (`time_namelookup`, `time_connect`, `time_appconnect`, `time_starttransfer`) is pure gold in CI/CD and incident response. In a single command, it tells you whether latency lives in **DNS** (`namelookup`), **L3/L4 RTT or SYN retransmits** (`connect - namelookup`), **TLS handshake** (`appconnect - connect`), or **backend database/compute** (`starttransfer - appconnect`)!',
        },
      ],
    },
    {
      heading: 'Four Classic Cross-Layer Traps Where Lower Faults Masquerade as Upper Bugs',
      blocks: [
        {
          type: 'paragraph',
          text: 'The hardest outages happen when a failure at one layer produces a misleading symptom three layers higher, or when a protocol spans multiple layers at once:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Trap 1 — DNS Spans L7, L4 (`UDP/53` *and* `TCP/53`), and L3:** Engineers often remember `UDP/53` and block `TCP/53` on firewalls. Small `A` record lookups work fine over UDP, until a large DNSSEC response or a Kubernetes headless service with 30 Pod IPs exceeds the UDP payload limit and sets the **`TC=1` (Truncated)** flag — instructing the client to retry over **`TCP/53`**. Suddenly, *only specific large hostnames* fail to resolve while every other domain works!',
            '**Trap 2 — L3 Path MTU Blackholes Masquerading as "TLS Handshake Hangs":** Over VPNs, PPPoE, or cloud VXLAN/Geneve overlays (`1,400–1,450 B` MTU) where an overzealous firewall drops `ICMP Fragmentation Needed`, `ping` (`84 B`), SSH login banners, and `TCP SYN/SYN-ACK` (`60 B`) succeed effortlessly. Then `curl https://...` prints `Connected to ... port 443` and **freezes forever** during `TLS ClientHello/ServerHello` because the server’s `3,500 B` X.509 certificate chain triggers `1,500 B` `DF=1` segments that silently die at the tunnel router! Application teams spend days blaming OpenSSL for what is actually an L3 MTU + ICMP bug.',
            '**Trap 3 — Reverse Proxies & Load Balancers Split L4/L6 Into Two Separate Networks:** Behind AWS ALB, Cloudflare, Envoy, or Kubernetes Ingress, `Client ↔ Load Balancer` and `Load Balancer ↔ Backend Pod` are **two independent TCP connections**! Seeing clean TLS + `HTTP 502` or `504` in `curl -v` proves the public Internet path to the load balancer is 100% fine, while an L3 Security Group block, crashed Pod (`TCP RST`), or exhausted connection pool exists on the *internal* leg.',
            '**Trap 4 — L1/L2 Micro-Loss Masquerading as "Slow Database Queries" at L7:** A dirty optical transceiver or overloaded ToR switch queue dropping just **1–2% of Ethernet frames** triggers TCP retransmission timeouts (`RTO = 200 ms+`) and congestion-window halving at Layer 4. Application APM dashboards report *"99th-percentile SQL query latency spiked to 800 ms"*, sending developers hunting for missing database indexes while `ethtool -S eth0` or `ss -ti` (`retrans`) would immediately expose physical/queue packet loss!',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Before rewriting an API endpoint for "random 1.0-second or 3.0-second latency spikes," check `ss -ti` or kernel TCP retransmit counters! On Linux, an initial lost `TCP SYN` retransmission backs off by **1.0 second** (then 3.0s, 7.0s). Mysterious latency cliffs clustered tightly around `1,005 ms` or `3,010 ms` are almost always dropped `SYN` packets at L2/L3, not slow application garbage collection!',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: In Kubernetes clusters, a single service call (`curl http://orders.prod.svc.cluster.local`) traverses **CoreDNS** (`UDP/TCP 53`), **kube-proxy IPVS/iptables or eBPF** (rewriting ClusterIP `dstIP` via DNAT at L3/L4), a **CNI overlay** (VXLAN/WireGuard MTU at L2/L3), **NetworkPolicy** (L3/L4 firewall), and optional **Service Mesh mTLS sidecars** (splitting L4/L6/L7). Bisecting Pod IP directly vs. Service ClusterIP vs. DNS name isolates which Kubernetes subsystem failed in seconds.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-osi-troubleshooting-mental-model-4',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Compare bottom-up, top-down, and divide-and-conquer troubleshooting strategies and choose the fastest starting point for a given outage',
      prompt:
        'During an outage, `curl https://198.51.100.42` fails. Using a divide-and-conquer approach, you run `nc -vz -w 2 198.51.100.42 443` and it immediately prints `Connection to 198.51.100.42 443 port [tcp/https] succeeded!`. Which layers can you rule out as the primary break, and where should you focus next?',
      options: [
        {
          id: 'a',
          label: 'Rule out L1–L4 port reachability; focus upward on L6 TLS (SNI, cert validity) and L7 HTTP responses',
          correct: true,
          explanation:
            'Correct! `nc -vz` bisected the stack at Layer 4 and proved TCP `:443` opens cleanly. Calling `https://198.51.100.42` by IP literal commonly fails TLS certificate SAN/SNI verification at L6 (missing `-servername`), HTTP `Host` routing at L7, or L3 PMTUD when large certificate records hit an MTU drop.',
        },
        {
          id: 'b',
          label: 'Rule out L5–L7 entirely; inspect local NIC optics, VLAN tags, and gateway ARP tables for link loss',
          correct: false,
          explanation:
            'A successful TCP 3-way handshake on port 443 proves L1 physical links, L2 ARP/switching, L3 routing, and L4 port reachability are already working!',
        },
        {
          id: 'c',
          label: 'Rule out TLS and HTTP; adjust the host’s Layer 3 default gateway and subnet mask configuration first',
          correct: false,
          explanation:
            'Your packets already crossed the local default gateway to complete the TCP handshake with `198.51.100.42`.',
        },
        {
          id: 'd',
          label: 'Rule out nothing at Layer 4 yet; `nc -vz` tests reachability via ICMP Echo rather than a real TCP `connect()`',
          correct: false,
          explanation:
            '`nc -vz` (without `-u`) performs a real kernel TCP `connect()` 3-way handshake on the specified port.',
        },
      ],
    },
    {
      id: 'net-kc-osi-troubleshooting-mental-model-5',
      type: 'scenario',
      difficulty: 'advanced',
      learningObjective:
        'Explain how lower-layer faults masquerade as upper-layer application timeouts or TLS stalls',
      prompt:
        'In a corporate VPC, `dig short-service.corp` resolves instantly every time, yet `dig large-headless-pool.corp` (which returns 35 `A` records + DNSSEC signatures totaling `1,800 bytes`) consistently times out. What cross-layer interaction is most likely responsible?',
      options: [
        {
          id: 'a',
          label: 'Authoritative DNS zones cap round-robin `A` record sets at 16 entries, forcing resolvers to drop larger responses',
          correct: false,
          explanation:
            'DNS zone files routinely serve dozens of `A` records; transport truncation between `UDP/53` and `TCP/53` is what differentiates large responses from small ones.',
        },
        {
          id: 'b',
          label: 'The VPC subnet router drops any `UDP/53` reply above `512 bytes` unless IPv4 `DF=1` is cleared on the resolver',
          correct: false,
          explanation:
            'EDNS0 allows UDP DNS responses up to ~1,232–1,500 B within standard MTU; here `1,800 B` exceeds safe UDP payload sizing so the server sets `TC=1` for `TCP/53` fallback.',
        },
        {
          id: 'c',
          label: 'A firewall permits `UDP/53` but drops `TCP/53`, breaking mandatory TCP retries after `TC=1` truncation',
          correct: true,
          explanation:
            'Correct! DNS uses `UDP/53` by default for speed, but RFC 5966 mandates `TCP/53` fallback whenever responses exceed the negotiated UDP/EDNS0 payload size (`TC=1`). Blocking `TCP/53` breaks only large DNSSEC or multi-record responses!',
        },
        {
          id: 'd',
          label: 'DNSSEC verification upgrades oversized `dig` queries to DNS over TLS (`TCP/853`), which lacks an X.509 trust chain',
          correct: false,
          explanation:
            'DNSSEC signs DNS resource records inside standard `UDP/53` and `TCP/53` messages; it does not automatically switch `dig` onto DoT port `853`.',
        },
      ],
    },
    {
      id: 'net-kc-osi-troubleshooting-mental-model-6',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective:
        'Explain how lower-layer faults masquerade as upper-layer application timeouts or TLS stalls',
      prompt:
        'External users report `HTTP 502 Bad Gateway` when loading `https://app.atlas.example/dashboard` fronted by a cloud Layer 7 Application Load Balancer (ALB). Where should the on-call engineer investigate FIRST?',
      options: [
        {
          id: 'a',
          label: 'Public DNS `A` records and external ISP BGP routing paths carrying user traffic toward the ALB public VIP',
          correct: false,
          explanation:
            'Because users received a valid TLS-encrypted `HTTP 502` generated by the ALB itself, public DNS, Internet routing, TCP `:443`, and edge TLS termination all succeeded!',
        },
        {
          id: 'b',
          label: 'The internal ALB-to-backend leg: crashed target processes, HTTP parse errors, or backend Security Groups',
          correct: true,
          explanation:
            'Correct! An L7 load balancer splits the network into two TCP connections; `502 Bad Gateway` specifically reports that the ALB hit an error (`TCP RST`, premature close, or malformed HTTP header) on its internal upstream leg.',
        },
        {
          id: 'c',
          label: 'Client-side browser HTTP/2 connection pools and user LAN MTU settings causing truncated TLS gateway frames',
          correct: false,
          explanation:
            'Receiving a formatted HTTP `502` response proves client-side LAN framing, MTU, and TLS termination at the ALB succeeded cleanly.',
        },
        {
          id: 'd',
          label: 'The public X.509 certificate chain and SNI listener configuration attached to the ALB frontend port `:443`',
          correct: false,
          explanation:
            'An expired public ALB listener certificate triggers a client-side TLS fatal alert before any HTTP `502` status page can be received.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-osi-troubleshooting-mental-model': osiDiagnosticMapLesson,
    'net-multi-layer-failure-interactions': multiLayerFailureInteractionsLesson,
  },
  labs: {},
  simulations: {},
};

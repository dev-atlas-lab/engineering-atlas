import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const snatPatSequenceScene: SceneDefinition = {
  id: 'net-scene-snat-pat-translation',
  type: 'sequence',
  title: 'Outbound SNAT / PAT Rewrite, Checksum Recalculation, and Reverse Return Lookup',
  description:
    'A private VM initiates an outbound TCP connection through a NAT Gateway that rewrites source IP and ephemeral port, recalculates L3/L4 checksums, reverse-translates the server reply, and drops an unsolicited inbound packet with no translation entry.',
  nodes: [
    {
      id: 'priv-vm',
      type: 'server',
      label: 'Private App VM (10.20.2.18)',
      position: { x: 40, y: 60 },
      data: { 'RFC 1918 IP': '10.20.2.18', 'Local Port': 51024 },
      status: 'active',
    },
    {
      id: 'nat-gw',
      type: 'gateway',
      label: 'NAT Gateway (203.0.113.50)',
      position: { x: 300, y: 60 },
      data: { 'Public IP': '203.0.113.50', 'PAT Table': '0 mappings' },
      status: 'active',
    },
    {
      id: 'pub-api',
      type: 'server',
      label: 'External API (54.192.88.14)',
      position: { x: 560, y: 60 },
      data: { Listener: '54.192.88.14:443', Scope: 'Public internet' },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'nat-e1',
      source: 'priv-vm',
      target: 'nat-gw',
      edgeType: 'request',
      label: '1. SYN src=10.20.2.18:51024 → dst=54.192.88.14:443',
      flow: 'allow',
    },
    {
      id: 'nat-e2',
      source: 'nat-gw',
      target: 'pub-api',
      edgeType: 'request',
      label: '2. SNAT/PAT rewrite src=203.0.113.50:61001 (+ IP/TCP checksum)',
      flow: 'allow',
    },
    {
      id: 'nat-e3',
      source: 'pub-api',
      target: 'nat-gw',
      edgeType: 'response',
      label: '3. SYN-ACK src=54.192.88.14:443 → dst=203.0.113.50:61001',
      flow: 'allow',
    },
    {
      id: 'nat-e4',
      source: 'nat-gw',
      target: 'priv-vm',
      edgeType: 'response',
      label: '4. PAT lookup :61001 → rewrite dst=10.20.2.18:51024',
      flow: 'allow',
    },
    {
      id: 'nat-e5',
      source: 'pub-api',
      target: 'nat-gw',
      edgeType: 'request',
      label: '5. Unsolicited SYN → 203.0.113.50:443 (No PAT entry → DROP)',
      flow: 'blocked',
    },
  ],
  // Sequence invariant: states.length (6) === edges.length (5) + 1
  states: [
    {
      id: 'nat-st-0',
      label: 'Initial state — Private VM has no public IP; PAT table empty',
      description:
        'RFC 1918 address 10.20.2.18 is non-routable on the public internet. Its subnet default route 0.0.0.0/0 points to NAT Gateway 203.0.113.50.',
    },
    {
      id: 'nat-st-1',
      label: '1. Private VM sends outbound TCP SYN from 10.20.2.18:51024',
      description:
        'The private host transmits a normal IP packet with its own private source IP (10.20.2.18) and local ephemeral port (51024) toward 54.192.88.14:443.',
      edgeOverrides: { 'nat-e1': { animated: true, flow: 'allow' } },
    },
    {
      id: 'nat-st-2',
      label: '2. NAT Gateway rewrites L3 srcIP + L4 srcPort and recomputes checksums',
      description:
        'The NAT Gateway allocates public port 61001, records {10.20.2.18:51024 ↔ 203.0.113.50:61001}, rewrites IPv4 Source IP and TCP Source Port, and recomputes both IPv4 and TCP pseudo-header checksums.',
      nodeOverrides: {
        'nat-gw': {
          status: 'active',
          data: { 'Public IP': '203.0.113.50', 'PAT Table': ':61001 ↔ 10.20.2.18:51024' },
        },
      },
      edgeOverrides: { 'nat-e2': { animated: true, flow: 'allow' } },
    },
    {
      id: 'nat-st-3',
      label: '3. External API replies to public NAT address 203.0.113.50:61001',
      description:
        'The external server has zero visibility into 10.20.2.18 — it sees only 203.0.113.50:61001 and addresses its SYN-ACK there.',
      edgeOverrides: { 'nat-e3': { animated: true, flow: 'allow' } },
    },
    {
      id: 'nat-st-4',
      label: '4. NAT Gateway reverse-translates destination back to 10.20.2.18:51024',
      description:
        'Matching destination port 61001 in its PAT table, the NAT Gateway rewrites Destination IP back to 10.20.2.18 and Destination Port to 51024, updates checksums, and forwards into the private subnet.',
      edgeOverrides: { 'nat-e4': { animated: true, flow: 'allow' } },
    },
    {
      id: 'nat-st-5',
      label: '5. Unsolicited inbound connection has no PAT mapping (dropped, not policy-filtered)',
      description:
        'An inbound packet arriving at 203.0.113.50:443 finds no inbound DNAT rule or active PAT entry and cannot be demultiplexed — a translation miss, not an egress or east-west security policy!',
      nodeOverrides: {
        'nat-gw': {
          status: 'error',
          data: { 'Public IP': '203.0.113.50', 'PAT Table': '1 mapping · Miss on :443' },
        },
      },
      edgeOverrides: { 'nat-e5': { animated: true, flow: 'blocked' } },
    },
  ],
};

const vpnDmzZeroTrustTopologyScene: SceneDefinition = {
  id: 'net-scene-vpn-dmz-zero-trust',
  type: 'topology',
  title: 'VPN Encapsulation, Screened DMZ Perimeter, and Zero Trust Microsegmentation',
  description:
    'Public traffic terminates at a DMZ reverse proxy while partner traffic arrives over an encrypted VPN tunnel; inside the private network, Zero Trust mTLS and microsegmentation block lateral movement from a compromised peer VM despite its private source IP.',
  nodes: [
    {
      id: 'internet-user',
      type: 'client',
      label: 'Public Browser',
      position: { x: 20, y: 60 },
      data: { Network: 'Untrusted Internet', Protocol: 'HTTPS :443' },
      status: 'active',
    },
    {
      id: 'onprem-peer',
      type: 'gateway',
      label: 'On-Premises VPN Peer',
      position: { x: 20, y: 280 },
      data: { Tunnel: 'IPsec ESP / WireGuard', 'Inner CIDR': '172.16.0.0/16' },
      status: 'active',
    },
    {
      id: 'dmz-proxy',
      type: 'loadbalancer',
      label: 'DMZ Reverse Proxy / WAF',
      position: { x: 260, y: 60 },
      data: { Subnet: '10.20.1.0/24 (DMZ)', Terminates: 'Public TLS + L7 inspection' },
      status: 'active',
    },
    {
      id: 'vpn-gw',
      type: 'gateway',
      label: 'Cloud VPN Gateway',
      position: { x: 260, y: 280 },
      data: { Decapsulates: 'Outer UDP 4500 / ESP', InnerMTU: '1400 B (MSS 1360)' },
      status: 'active',
    },
    {
      id: 'app-service',
      type: 'server',
      label: 'Orders API (SPIFFE mTLS)',
      position: { x: 500, y: 120 },
      data: { IP: '10.20.2.18', Identity: 'spiffe://prod/orders-api' },
      status: 'active',
    },
    {
      id: 'compromised-vm',
      type: 'host',
      label: 'Compromised Peer VM (10.20.2.99)',
      position: { x: 500, y: 310 },
      data: { IP: '10.20.2.99 (Inside LAN!)', Identity: 'No DB cert / wrong SG' },
      status: 'error',
    },
    {
      id: 'prod-db',
      type: 'database',
      label: 'Payments DB (10.20.3.30)',
      position: { x: 700, y: 190 },
      data: { Subnet: '10.20.3.0/24', Policy: 'Require orders-api SG + mTLS' },
      status: 'active',
    },
  ],
  boundaries: [
    {
      id: 'bnd-dmz',
      label: 'Screened DMZ Zone (10.20.1.0/24)',
      kind: 'zone',
      nodeIds: ['dmz-proxy'],
    },
    {
      id: 'bnd-app-zone',
      label: 'Private Workload Subnet (10.20.2.0/24)',
      kind: 'network',
      nodeIds: ['app-service', 'compromised-vm'],
    },
    {
      id: 'bnd-data-zone',
      label: 'Zero Trust Data Microsegment (10.20.3.0/24)',
      kind: 'trust',
      nodeIds: ['prod-db'],
    },
  ],
  edges: [
    {
      id: 'pub-to-dmz',
      source: 'internet-user',
      target: 'dmz-proxy',
      edgeType: 'request',
      label: 'HTTPS :443',
      flow: 'allow',
    },
    {
      id: 'pub-bypass-blocked',
      source: 'internet-user',
      target: 'app-service',
      edgeType: 'request',
      label: 'Direct bypass (BLOCKED)',
      flow: 'blocked',
    },
    {
      id: 'vpn-encrypted-tunnel',
      source: 'onprem-peer',
      target: 'vpn-gw',
      edgeType: 'network',
      label: 'Encrypted ESP / UDP 4500 tunnel',
      flow: 'allow',
    },
    {
      id: 'dmz-to-app',
      source: 'dmz-proxy',
      target: 'app-service',
      edgeType: 'request',
      label: 'Authenticated mTLS :8443',
      flow: 'allow',
    },
    {
      id: 'vpn-to-app',
      source: 'vpn-gw',
      target: 'app-service',
      edgeType: 'request',
      label: 'Decapsulated private RPC',
      flow: 'allow',
    },
    {
      id: 'app-to-db-mtls',
      source: 'app-service',
      target: 'prod-db',
      edgeType: 'data',
      label: 'mTLS + SG verified :5432',
      flow: 'allow',
    },
    {
      id: 'lateral-move-denied',
      source: 'compromised-vm',
      target: 'prod-db',
      edgeType: 'request',
      label: 'Lateral :5432 from 10.20.2.99 (DENY)',
      flow: 'deny',
    },
  ],
  states: [
    {
      id: 'zt-overview',
      label: '1. Screened DMZ ingress + Encrypted VPN hybrid link',
      description:
        'Internet callers reach only the DMZ reverse proxy (direct private-tier access is blocked), while on-premises workloads traverse an encrypted IPsec/WireGuard tunnel into the Cloud VPN Gateway.',
    },
    {
      id: 'zt-lateral-blocked',
      label: '2. Zero Trust blocks east-west lateral movement inside 10.20.2.0/24',
      description:
        'Even though Compromised Peer VM (10.20.2.99) sits inside the same private /24 subnet as Orders API, Payments DB rejects its connection because Zero Trust enforces workload SG + mTLS identity rather than trusting private RFC 1918 source IPs!',
      edgeOverrides: {
        'app-to-db-mtls': { animated: true, flow: 'allow' },
        'lateral-move-denied': { animated: true, flow: 'deny' },
      },
    },
  ],
};

const natPatAndNotAFirewallLesson: LessonBody = {
  learningObjectives: [
    'Trace how Source NAT / Port Address Translation (SNAT/PAT) and Destination NAT (DNAT) rewrite L3 IP addresses, L4 ports, and both IPv4 and TCP/UDP pseudo-header checksums',
    'Explain how PAT multiplexes thousands of RFC 1918 hosts onto a single public IPv4 address and diagnose SNAT ephemeral port exhaustion',
    'Prove why NAT is an address translation mechanism rather than a security firewall across egress exfiltration, DNAT/1:1 NAT, east-west traffic, and IPv6',
  ],
  analogy:
    'PAT is a corporate mailroom that replaces internal desk numbers on outgoing envelopes with the company’s single street address plus a unique extension (`Suite #61001`) so replies find the right employee — helpful for routing mail, yet the mailroom never inspects whether an employee is mailing out company secrets.',
  visualization: snatPatSequenceScene,
  sections: [
    {
      heading: 'Why NAT and PAT Exist — and How Translation Tables Work',
      blocks: [
        {
          type: 'paragraph',
          text: 'IPv4 provides $2^{32}$ (~4.29 billion) addresses — far too few for every VM, container, phone, and laptop on Earth to hold a globally routable IP. **RFC 1918** solved internal addressing by reserving `10.0.0.0/8`, `172.16.0.0/12`, and `192.168.0.0/16` for private networks, but internet routers immediately drop packets carrying RFC 1918 source or destination addresses. **Network Address Translation (NAT)** bridges private and public address spaces by rewriting IP headers in flight.',
        },
        {
          type: 'paragraph',
          text: 'In practice, almost every home router, Kubernetes node (`iptables`/`nftables` `MASQUERADE`), and cloud **NAT Gateway** implements **PAT (Port Address Translation)**, formally called **NAPT (RFC 2663)** — a many-to-one **Source NAT (SNAT)** that rewrites *both* the Layer 3 source IP and the Layer 4 source port:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'PAT resolves identical private ephemeral ports (51024) from two different VMs cleanly',
          code: `VM A (10.20.2.18:51024) -> 54.192.88.14:443   ==>  Rewritten to 203.0.113.50:61001 -> 54.192.88.14:443
VM B (10.20.2.19:51024) -> 54.192.88.14:443   ==>  Rewritten to 203.0.113.50:61002 -> 54.192.88.14:443

NAT Translation Table on 203.0.113.50:
  PROTO  INSIDE LOCAL          INSIDE GLOBAL         OUTSIDE DESTINATION   STATE
  TCP    10.20.2.18:51024  <-> 203.0.113.50:61001    54.192.88.14:443      ESTABLISHED
  TCP    10.20.2.19:51024  <-> 203.0.113.50:61002    54.192.88.14:443      ESTABLISHED`,
        },
        {
          type: 'paragraph',
          text: 'While **SNAT/PAT** rewrites the *source* of outbound packets so private clients can reach external servers, **DNAT (Destination NAT / Port Forwarding)** rewrites the *destination* of inbound packets so callers can reach a service behind a virtual or public IP. When you publish a container port (`docker run -p 8080:80`), expose a Kubernetes `ClusterIP` Service (`10.96.0.10:80 -> Pod 10.244.2.7:8080`), or forward a home router port, DNAT rewrites `dstIP:dstPort` on the inbound request and automatically reverse-translates `srcIP:srcPort` on the outbound reply.',
        },
      ],
    },
    {
      heading: 'Under the Hood: L3 + L4 Header Mutation, Checksums, and SNAT Port Exhaustion',
      blocks: [
        {
          type: 'paragraph',
          text: 'Pure routers operate strictly at Layer 3 (decrementing `TTL`, recomputing the IPv4 header checksum, and wrapping a new Layer 2 Ethernet frame). A PAT device intentionally crosses into **Layer 4** on every single packet:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**L3 IPv4 Header Rewrite:** Replaces the 32-bit `Source IP` (SNAT) or `Destination IP` (DNAT), decrements `TTL`, and incrementally updates the **16-bit IPv4 Header Checksum** (RFC 1624).',
            '**L4 TCP/UDP Header Rewrite:** Replaces the 16-bit `Source Port` or `Destination Port` **and** updates the **16-bit TCP or UDP Checksum**. Why must the L4 checksum change even if only the IP address changed? Because TCP and UDP compute their checksum over a **12-byte L3 pseudo-header** containing `Source IP`, `Destination IP`, `Protocol`, and `Segment Length`! If a NAT box forgot to update the TCP checksum, the remote OS kernel would silently discard every translated segment as corrupted.',
            '**Embedded ICMP Error Translation:** If an intermediate router returns `ICMP Fragmentation Needed` referencing `203.0.113.50:61001`, the NAT gateway must reach inside the ICMP payload, rewrite the quoted inner TCP/IP header back to `10.20.2.18:51024`, and forward the error to VM A.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: A single public IPv4 on a NAT Gateway has roughly **64,512 usable ports** (`1024–65535`) per destination `{IP, port, protocol}` tuple (and on Azure SNAT / some enterprise NAT pools, a single VM is pre-allocated a much smaller slice like 1,024 SNAT ports!). If a Node.js, Go, or Python service creates a brand-new TCP connection per outbound HTTP call instead of reusing an HTTP keep-alive connection pool, thousands of sockets linger in `TIME_WAIT` on the NAT Gateway and trigger **SNAT port exhaustion** — causing sporadic outbound timeouts under load. Always reuse keep-alive pools and attach multiple public IPs to high-scale NAT Gateways!',
        },
      ],
    },
    {
      heading: 'Critical Distinction: Why NAT Is Address Translation — NOT a Firewall',
      blocks: [
        {
          type: 'paragraph',
          text: 'Because an outbound-only PAT gateway drops unsolicited packets from the internet when it finds no matching entry in its translation table, a pervasive myth arose that *"putting servers behind NAT acts as a firewall."* Relying on NAT as a security control is a dangerous architectural mistake for four concrete reasons:',
        },
        {
          type: 'comparisonTable',
          headers: ['Dimension', 'NAT / PAT Gateway', 'Stateful Firewall / Security Group'],
          rows: [
            [
              'Primary Engineering Purpose',
              '**Address translation** between private (RFC 1918) and public routable IP spaces',
              '**Access-control policy enforcement** (`ALLOW` / `DENY` by 5-tuple, identity, or state)',
            ],
            [
              'Outbound Exfiltration & C2 Protection',
              '**None.** Translates malware reverse shells and data exfiltration right out to the internet!',
              'Explicitly restricts outbound destinations, ports, and protocols (`DENY` unauthorized egress)',
            ],
            [
              '1:1 Static NAT & DNAT Behavior',
              '**Forwards unsolicited inbound traffic!** An AWS Internet Gateway performs 1:1 NAT for Elastic IPs and delivers every internet scan unless an SG/NACL blocks it',
              'Blocks all unsolicited inbound ports not explicitly permitted by policy',
            ],
            [
              'East-West Intra-VPC / LAN Isolation & IPv6',
              '**Zero effect** inside routed private subnets (`10.20.1.x -> 10.20.3.x`), and **does not exist in standard IPv6**',
              'Enforces east-west tier isolation across both IPv4 and globally routable IPv6 (`::/0`)',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Notice how cleanly AWS and Azure prove that NAT ≠ Firewall in **IPv6**! In dual-stack cloud VPCs, instances receive globally unique IPv6 addresses (`2600:...`) with zero NAT rewrite. To preserve "outbound-only private subnet" semantics without NAT, AWS provides an **Egress-Only Internet Gateway** — which is literally a **stateful IPv6 firewall** (allowing outbound `NEW` + inbound `ESTABLISHED`), proving that stateful filtering was always the real security mechanism!',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-nat-pat-and-network-segmentation-1',
      type: 'single-choice',
      prompt:
        'When a NAT Gateway performs outbound PAT (`10.20.2.18:51024 -> 203.0.113.50:61001`), which header checksums must the gateway recalculate before transmitting the packet onto the internet link?',
      difficulty: 'intermediate',
      learningObjective:
        'Explain why SNAT/PAT must recompute both the L3 IPv4 header checksum and the L4 TCP/UDP pseudo-header checksum',
      options: [
        {
          id: 'a',
          label:
            'Both the Layer 3 IPv4 header checksum **and** the Layer 4 TCP/UDP checksum (plus a new Layer 2 Ethernet FCS on the egress NIC)',
          correct: true,
          explanation:
            'Changing `Source IP` invalidates the IPv4 header checksum, and changing *either* `Source IP` (included in the L4 pseudo-header) or `Source Port` invalidates the TCP/UDP checksum.',
        },
        {
          id: 'b',
          label:
            'Only the Layer 3 IPv4 header checksum, because TCP checksums cover only application payload bytes',
          correct: false,
          explanation:
            'TCP and UDP checksums cover the L4 header, payload, and a 12-byte IPv4 pseudo-header containing Source and Destination IP addresses.',
        },
        {
          id: 'c',
          label:
            'Neither checksum, because TLS 1.3 authentication tags replace transport checksums',
          correct: false,
          explanation:
            'OS kernels validate IPv4 and TCP checksums in the network stack *before* delivering bytes to user-space TLS libraries.',
        },
      ],
    },
    {
      id: 'net-kc-nat-pat-and-network-segmentation-2',
      type: 'single-choice',
      prompt:
        'Why is placing a database VM inside a private subnet behind a NAT Gateway **not** a substitute for configuring Security Group / firewall rules on that database?',
      difficulty: 'intermediate',
      learningObjective:
        'Articulate why NAT is address translation rather than an east-west or egress security firewall',
      options: [
        {
          id: 'a',
          label:
            'NAT neither blocks lateral east-west connections from compromised VMs inside peered/local private subnets nor prevents the database host from initiating unauthorized outbound C2/exfiltration connections through the NAT Gateway',
          correct: true,
          explanation:
            'Intra-VPC traffic routes directly via the `local` route without touching the NAT Gateway at all, and the NAT Gateway happily translates any outbound connection initiated from inside the private subnet unless firewall rules restrict it.',
        },
        {
          id: 'b',
          label:
            'NAT Gateways broadcast all private RFC 1918 routing tables onto public BGP peers by default',
          correct: false,
          explanation:
            'NAT Gateways translate private source IPs to their own public Elastic IP; they never advertise RFC 1918 prefixes to the internet.',
        },
        {
          id: 'c',
          label:
            'PAT only translates UDP packets and forwards all inbound TCP `SYN` packets untouched',
          correct: false,
          explanation:
            'PAT translates TCP, UDP, and ICMP Query IDs.',
        },
      ],
    },
    {
      id: 'net-kc-nat-pat-and-network-segmentation-3',
      type: 'scenario',
      prompt:
        'A microservice in a private subnet makes 3,000 unpooled outbound HTTPS calls per second to a single third-party payment gateway IP (`198.51.100.80:443`) without HTTP keep-alive. After 25 seconds, `curl` and app requests to `198.51.100.80:443` start failing with connection timeouts while internal database queries remain sub-millisecond. Cloud NAT metrics show `ErrorPortAllocation > 0`. What happened?',
      difficulty: 'advanced',
      learningObjective:
        'Diagnose SNAT ephemeral port exhaustion and remediate via connection pooling',
      options: [
        {
          id: 'a',
          label:
            'Opening and closing 3,000 short-lived TCP sockets/sec exhausted the NAT Gateway’s ~64,512 ephemeral source ports toward `{198.51.100.80, 443, TCP}` while closed sockets lingered in `TIME_WAIT`',
          correct: true,
          explanation:
            '25 seconds × 3,000 connections/sec = 75,000 sockets — exceeding the 65,535 16-bit port ceiling for a single `{natPublicIP, dstIP, dstPort, TCP}` tuple before `TIME_WAIT` timers recycle ports! Enabling HTTP/1.1 keep-alive or HTTP/2 connection pooling reuses a handful of sockets.',
        },
        {
          id: 'b',
          label:
            'The private subnet ran out of `/24` IPv4 host addresses because every TCP connection consumes a new IP address',
          correct: false,
          explanation:
            'Outbound sockets consume 16-bit ephemeral *port* numbers on the NAT IP, not subnet IP addresses.',
        },
        {
          id: 'c',
          label:
            'Stateless NACLs blocked port `443` after 65,535 bytes of payload',
          correct: false,
          explanation:
            '`ErrorPortAllocation` is specifically a NAT Gateway SNAT port-pool exhaustion metric, not a byte-quota firewall rule.',
        },
      ],
    },
  ],
};

const vpnDmzAndZeroTrustLesson: LessonBody = {
  learningObjectives: [
    'Explain how encrypted VPN tunnels (IPsec ESP / NAT-T and WireGuard) encapsulate inner private packets inside authenticated outer headers and why tunnel overhead requires MTU / TCP MSS clamping',
    'Compare Layer 2 VLAN segmentation (802.1Q tags) with Layer 3 subnet segmentation and screened DMZ perimeters',
    'Apply Zero Trust networking principles (never trusting private source IPs alone, enforcing cryptographic workload identity via mTLS, and microsegmenting east-west traffic)',
  ],
  visualization: vpnDmzZeroTrustTopologyScene,
  sections: [
    {
      heading: 'Encrypted VPN Tunnels: Inner vs. Outer Headers and the MTU Trap',
      blocks: [
        {
          type: 'paragraph',
          text: 'How do two private networks (`10.20.0.0/16` in the cloud and `172.16.0.0/16` on-premises) — or a remote engineer’s laptop on hotel Wi-Fi — exchange packets privately across the untrusted public internet? A **Virtual Private Network (VPN)** builds an authenticated, encrypted **overlay tunnel** by wrapping the entire original IP packet as encrypted payload inside a brand-new outer packet:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'VPN tunnel encapsulation wraps the inner private L3/L4 packet inside outer routable + cryptographic headers',
          code: `[ Outer IPv4 Header: 203.0.113.50 -> 198.51.100.200 ]
  [ Outer UDP 4500 (IPsec NAT-T) or UDP 51820 (WireGuard) ]
    [ ESP / AEAD Cipher Header + Nonce ]
      === ENCRYPTED & AUTHENTICATED INNER PACKET ===
      | Inner IPv4: 10.20.2.18 -> 172.16.4.10       |
      | Inner TCP:  52190 -> 5432 + App Data        |
      ==============================================
    [ Poly1305 / HMAC-SHA256 Auth Tag ]`,
        },
        {
          type: 'list',
          items: [
            '**Site-to-Site VPN (IPsec IKEv2 + ESP):** Links two network gateways (such as an on-premises firewall and a Cloud VPN Gateway) continuously, often exchanging dynamic routes over **BGP** across the tunnel. When a NAT device sits in front of an IPsec peer, IPsec wraps ESP inside **UDP port 4500 (`NAT-Traversal` / `NAT-T`)** so PAT gateways have L4 ports to translate.',
            '**Point-to-Site / Client VPN (WireGuard, OpenVPN, IPsec):** Attaches a virtual network interface (`utun0` / `wg0`) on an individual device. **Split-tunnel** configurations route only corporate CIDRs (`10.20.0.0/16`) into `wg0`, whereas **full-tunnel** configurations push `0.0.0.0/0` through the VPN for centralized egress inspection.',
            '**Failure Mode — Tunnel MTU Exhaustion:** Adding outer IP + UDP + cipher/auth headers consumes **32–80 bytes** of every `1500`-byte Ethernet frame, shrinking the inner tunnel MTU to `1400–1420` bytes! If a firewall along the path foolishly blocks `ICMP Fragmentation Needed`, small commands (`ssh` login prompt, `ping`) succeed while large payloads (`git clone`, TLS certificate chains, large SQL result sets) hang silently! VPN gateways mitigate this with **TCP MSS Clamping**, rewriting the TCP `SYN` Maximum Segment Size option down to `1360` bytes so endpoints never send oversized segments.',
          ],
        },
      ],
    },
    {
      heading: 'Network Segmentation (VLANs & Subnets) and Screened DMZs',
      blocks: [
        {
          type: 'paragraph',
          text: 'A flat network (`10.0.0.0/16` in one giant L2/L3 broadcast domain with allow-all internal routing) means compromising a single printer, CI runner, or edge container hands an attacker direct Layer 2/3 reachability to every production database. **Network segmentation** carves infrastructure into isolated security zones so every cross-zone flow must traverse an explicit policy choke point:',
        },
        {
          type: 'list',
          items: [
            '**Layer 2 VLANs (IEEE 802.1Q):** Inserts a 4-byte tag containing a 12-bit **VLAN ID (`1–4094`)** into the Ethernet header, partitioning a physical switch fabric into separate L2 broadcast domains (`VLAN 10` Corp Wi-Fi, `VLAN 20` Prod Servers, `VLAN 30` Storage). Hosts in different VLANs cannot ARP or talk directly at Layer 2 even if plugged into adjacent ports on the same switch — traffic *must* hairpin through a Layer 3 router/firewall interface where ACLs inspect it.',
            '**Layer 3 Subnets:** In cloud VPCs/VNets (where customers do not manage L2 Ethernet VLAN tags), segmentation is built from distinct CIDR subnets (`10.20.1.0/24` public edge, `10.20.2.0/24` private app, `10.20.3.0/24` isolated data) paired with dedicated route tables, NACLs, and Security Groups.',
            '**DMZ (Demilitarized Zone / Screened Subnet):** An isolated buffer subnet holding internet-exposed components (reverse proxies, WAFs, public load balancers, bastion jump hosts). External users terminate TLS in the DMZ; direct routes or firewall paths from the internet to internal app/data subnets are blocked. Even if an attacker compromises a DMZ proxy, tight inner firewall rules restrict what the DMZ can reach inside the private core.',
          ],
        },
      ],
    },
    {
      heading: 'Zero Trust Architecture: Never Trust a Private Source IP',
      blocks: [
        {
          type: 'paragraph',
          text: 'Traditional perimeter ("castle-and-moat") security assumed everything outside the firewall was hostile and everything inside the corporate LAN or VPN (`10.x.x.x`) was trustworthy. Cloud-native microservices, remote workforces, supply-chain attacks, and SSRF vulnerabilities shattered that assumption: once an attacker phishes one VPN laptop or compromises one pod inside `10.20.2.0/24`, an IP-perimeter model grants them free lateral movement across the interior.',
        },
        {
          type: 'paragraph',
          text: '**Zero Trust Architecture (formalized in NIST SP 800-207)** replaces implicit network-location trust with explicit, per-request verification:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Network location never implies trust:** A packet arriving from `10.20.2.99` inside your own private subnet is treated with the exact same skepticism as a packet arriving over public Wi-Fi.',
            '**Cryptographic workload & user identity over IP addresses:** Because container and VM IPs are ephemeral and recycled in seconds, authorization binds to cryptographic identity — short-lived X.509 **mutual TLS (mTLS)** certificates (e.g., SPIFFE IDs `spiffe://prod/ns/checkout/sa/orders-api` via Istio/Linkerd/Cilium), cloud IAM workload tokens, and MFA-backed device posture.',
            '**Microsegmentation:** Instead of coarse perimeter firewalls alone, granular workload-level policies (cloud Security-Group-to-Security-Group rules, Kubernetes `NetworkPolicy`, eBPF host enforcement) restrict each service to the exact upstream callers and downstream ports it genuinely requires.',
            '**Encrypt all east-west traffic in transit:** TLS does not terminate permanently at the DMZ edge load balancer while flowing as cleartext HTTP inside the VPC — east-west service-to-service calls stay encrypted and authenticated end-to-end.',
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Developer Perspective: Zero Trust is why modern cloud databases (AWS RDS IAM auth, Azure SQL Entra ID auth) and service meshes combine **network microsegmentation** (`sg-orders -> sg-payments-db:5432`) with **mTLS + short-lived cryptographic tokens** instead of trusting `host all all 10.20.0.0/16 trust` in `pg_hba.conf`. Defense in depth means an attacker needs both an authorized network path *and* a valid short-lived workload credential!',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-nat-pat-and-network-segmentation-4',
      type: 'scenario',
      prompt:
        'After establishing a Site-to-Site IPsec VPN between an on-premises office and a cloud VPC, engineers verify that `ping 10.20.2.18` and interactive `ssh` login prompts work cleanly, yet `git clone` and HTTPS responses larger than 1,420 bytes hang indefinitely until timing out. What is the most likely root cause?',
      difficulty: 'advanced',
      learningObjective:
        'Diagnose VPN tunnel encapsulation MTU exhaustion and Path MTU Discovery blackholes',
      options: [
        {
          id: 'a',
          label:
            'Outer IPsec/UDP encapsulation headers reduced the effective tunnel MTU below `1500` bytes while a firewall blocked `ICMP Fragmentation Needed`, causing full-sized TCP segments to drop; clamping TCP `MSS` (e.g. `1360` bytes) resolves the stall',
          correct: true,
          explanation:
            'Tiny `ping` and keystroke SSH packets easily fit under `1400` bytes, whereas bulk TLS/Git transfers fill the full segment size (`1460` MSS + `40` TCP/IP + `60+` IPsec > `1500` link MTU). Clamping TCP MSS on `SYN` packets ensures endpoints size segments to fit inside the encrypted tunnel.',
        },
        {
          id: 'b',
          label:
            'IPsec ESP only encrypts ICMP and port `22`, dropping port `443` by protocol design',
          correct: false,
          explanation:
            'IPsec tunnel mode encapsulates entire Layer 3 IP packets regardless of upper-layer TCP port.',
        },
        {
          id: 'c',
          label:
            'VLAN 802.1Q tags stripped the TCP sequence numbers from packets exceeding 1,024 bytes',
          correct: false,
          explanation:
            '802.1Q adds a 4-byte Layer 2 VLAN header on local switch trunks and never modifies Layer 4 TCP sequence fields.',
        },
      ],
    },
    {
      id: 'net-kc-nat-pat-and-network-segmentation-5',
      type: 'single-choice',
      prompt:
        'What specific security problem does a **DMZ (screened subnet)** solve compared to placing a public web server directly inside the same private subnet as internal application and database servers?',
      difficulty: 'beginner',
      learningObjective:
        'Explain how a DMZ contains blast radius when an internet-facing edge proxy or web tier is compromised',
      options: [
        {
          id: 'a',
          label:
            'It isolates internet-reachable edge proxies in a perimeter zone separated by strict firewall policies from internal subnets, preventing a compromised edge host from having unrestricted local reachability to internal databases',
          correct: true,
          explanation:
            'Internet-facing services carry the highest exposure surface. Housing them in a DMZ ensures that any traffic moving deeper into the private core must pass a second internal firewall boundary restricted to narrow application APIs.',
        },
        {
          id: 'b',
          label:
            'It eliminates the need for TLS encryption on public HTTPS traffic',
          correct: false,
          explanation:
            'Public callers still require HTTPS/TLS over the untrusted internet to the DMZ endpoint.',
        },
        {
          id: 'c',
          label:
            'It allows RFC 1918 addresses to be routed directly across the public internet without NAT',
          correct: false,
          explanation:
            'DMZ hosts still require public IPs or DNAT/load-balancer VIPs to receive internet traffic.',
        },
      ],
    },
    {
      id: 'net-kc-nat-pat-and-network-segmentation-6',
      type: 'single-choice',
      prompt:
        'Which architecture decision best reflects **Zero Trust networking** inside a cloud VPC (`10.20.0.0/16`)?',
      difficulty: 'intermediate',
      learningObjective:
        'Contrast Zero Trust workload authentication and microsegmentation with IP-subnet perimeter trust',
      options: [
        {
          id: 'a',
          label:
            'Requiring every east-west microservice call to pass both per-workload microsegmentation rules **and** mutual TLS (`mTLS`) cryptographic identity verification rather than trusting any caller with a `10.20.x.x` source IP',
          correct: true,
          explanation:
            'Zero Trust never equates private subnet membership (`10.20.0.0/16`) with authorization; it verifies workload cryptographic identity, encrypts east-west traffic, and enforces least-privilege microsegmentation on every connection.',
        },
        {
          id: 'b',
          label:
            'Replacing all internal Security Groups with a single perimeter VPN concentrator that grants authenticated users full `/16` access',
          correct: false,
          explanation:
            'Broad `/16` access once inside the VPN is the exact "castle-and-moat" anti-pattern Zero Trust replaces.',
        },
        {
          id: 'c',
          label:
            'Using obscure private CIDR blocks like `172.29.84.0/24` so attackers cannot guess internal IP addresses',
          correct: false,
          explanation:
            'Obscuring RFC 1918 ranges provides zero real security once a workload inside the network is compromised and inspects local routes or DNS.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-nat-pat-and-network-segmentation': natPatAndNotAFirewallLesson,
    'net-vpn-dmz-and-zero-trust-architecture': vpnDmzAndZeroTrustLesson,
  },
  labs: {},
  simulations: {},
};

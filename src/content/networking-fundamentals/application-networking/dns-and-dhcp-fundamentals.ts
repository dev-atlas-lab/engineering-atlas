import type { ConceptContentModule, LabBody, LessonBody, ValidationRule } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import {
  dnsResolutionSimulation,
  hasCleanDnsTransportDelivery,
  hasCompletedDnsLookup,
  hasResolvedRoutableIpv4,
} from './dns-resolution-simulation';
import { renderDnsResolutionState } from './dns-resolution-view';

const dnsResolutionHierarchyScene: SceneDefinition = {
  id: 'net-scene-dns-recursive-hierarchy',
  type: 'sequence',
  title: 'End-to-End DNS Resolution: Stub → Recursive Resolver → Root → TLD → Authoritative',
  description:
    'Traces a cold DNS lookup from the OS stub resolver through the recursive resolver’s condensed Root (.) + TLD referral stage and Authoritative nameserver lookup (use the interactive simulator below to step through individual Root vs. TLD referrals and explicit TC=1 TCP/53 retries).',
  nodes: [
    {
      id: 'stub',
      type: 'client',
      label: 'OS Stub Resolver',
      position: { x: 0, y: 0 },
      data: { Role: 'getaddrinfo() Forwarder' },
    },
    {
      id: 'recursor',
      type: 'server',
      label: 'Recursive Resolver (1.1.1.1)',
      position: { x: 0, y: 0 },
      data: { Role: 'Iterative Walker & TTL Cache' },
    },
    {
      id: 'root-tld',
      type: 'network',
      label: 'Root (.) → .com TLD NS (2 steps condensed)',
      position: { x: 0, y: 0 },
      data: { Role: 'NS Referrals Only (AA=0)' },
    },
    {
      id: 'auth-ns',
      type: 'database',
      label: 'Authoritative NS',
      position: { x: 0, y: 0 },
      data: { Role: 'Zone Source of Truth (AA=1)' },
    },
  ],
  edges: [
    {
      id: 'dns-1',
      source: 'stub',
      target: 'recursor',
      edgeType: 'request',
      label: '1. Recursive Query: api.example.com IN A (RD=1, UDP/53)',
      flow: 'allow',
    },
    {
      id: 'dns-2',
      source: 'recursor',
      target: 'root-tld',
      edgeType: 'request',
      label: '2. Iterative Queries (RD=0) to Root (.) then .com TLD',
      flow: 'allow',
    },
    {
      id: 'dns-3',
      source: 'root-tld',
      target: 'recursor',
      edgeType: 'response',
      label: '3. NS Delegations → ns1.example.com',
      flow: 'allow',
    },
    {
      id: 'dns-4',
      source: 'recursor',
      target: 'auth-ns',
      edgeType: 'request',
      label: '4. Query Authoritative NS (UDP/53; falls back to TCP/53 on TC=1)',
      flow: 'allow',
    },
    {
      id: 'dns-5',
      source: 'recursor',
      target: 'stub',
      edgeType: 'response',
      label: '5. Cache Answer (TTL 300s) & Return 198.51.100.42 (RA=1)',
      flow: 'allow',
    },
  ],
  // Sequence invariant: states.length (6) === edges.length (5) + 1
  states: [
    {
      id: 'dns-init',
      label: 'Overview — Separation of stub, recursive, and authoritative roles',
      description:
        'Applications never walk the global DNS tree directly. The OS stub asks a recursive resolver (RD=1), which walks Root, TLD, and Authoritative servers iteratively (RD=0) and caches TTL results.',
    },
    {
      id: 'dns-s1',
      label: '1. OS Stub sends recursive query (RD = 1) over UDP/53',
      description:
        'After checking /etc/hosts and the local OS cache, the stub resolver sends a single UDP/53 query with Recursion Desired (RD=1) to its configured recursive resolver.',
      nodeOverrides: { stub: { status: 'active' }, recursor: { status: 'active' } },
      edgeOverrides: { 'dns-1': { animated: true, flow: 'allow' } },
    },
    {
      id: 'dns-s2',
      label: '2. Recursive resolver walks Root (`.`) and `.com` TLD',
      description:
        'On a cold cache miss, the recursive resolver queries a Root server (learning `.com` NS) and then a `.com` TLD server with RD=0.',
      nodeOverrides: { recursor: { status: 'active' }, 'root-tld': { status: 'active' } },
      edgeOverrides: { 'dns-2': { animated: true, flow: 'allow' } },
    },
    {
      id: 'dns-s3',
      label: '3. TLD returns NS delegation for `example.com`',
      description:
        'Neither Root nor `.com` TLD holds leaf A records — they return NS referrals (+ glue IPs) pointing to `ns1.example.com`, cached for 24–48 hours.',
      nodeOverrides: { 'root-tld': { status: 'active' }, recursor: { status: 'active' } },
      edgeOverrides: { 'dns-3': { animated: true, flow: 'allow' } },
    },
    {
      id: 'dns-s4',
      label: '4. Authoritative NS answers (`AA=1`) over UDP/53 or TCP/53',
      description:
        'The authoritative server returns the signed RRset with AA=1. If the payload exceeds the UDP buffer limit and sets TC=1 (Truncated), the resolver immediately retries over TCP/53!',
      nodeOverrides: { recursor: { status: 'active' }, 'auth-ns': { status: 'active' } },
      edgeOverrides: { 'dns-4': { animated: true, flow: 'allow' } },
    },
    {
      id: 'dns-s5',
      label: '5. Recursive resolver caches TTL & answers OS Stub (`RA=1`)',
      description:
        'Both the recursive resolver and OS stub cache `198.51.100.42` for `TTL = 300s` so thousands of subsequent lookups resolve without touching authoritative servers.',
      nodeOverrides: { recursor: { status: 'active' }, stub: { status: 'active' } },
      edgeOverrides: { 'dns-5': { animated: true, flow: 'allow' } },
    },
  ],
};

const dhcpDoraScene: SceneDefinition = {
  id: 'net-scene-dhcp-dora-lifecycle',
  type: 'sequence',
  title: 'DHCP DORA Lifecycle: Bootstrapping IP, Mask, Gateway & DNS From Zero',
  description:
    'A newly connected host with IP 0.0.0.0 exchanges Discover, Offer, Request, and Acknowledge messages over UDP ports 68 and 67 to lease its network configuration.',
  nodes: [
    {
      id: 'dhcp-client',
      type: 'host',
      label: 'New Host (UDP/68 · IP 0.0.0.0)',
      position: { x: 0, y: 0 },
      data: { MAC: 'aa:bb:cc:11:22:33', IP: '0.0.0.0' },
    },
    {
      id: 'dhcp-server',
      type: 'server',
      label: 'DHCP Server / Router (UDP/67)',
      position: { x: 0, y: 0 },
      data: { Pool: '10.0.1.100–250/24', Lease: '86400s' },
    },
  ],
  edges: [
    {
      id: 'dora-1',
      source: 'dhcp-client',
      target: 'dhcp-server',
      edgeType: 'request',
      label: '1. DHCPDISCOVER (0.0.0.0:68 → 255.255.255.255:67 Broadcast)',
      flow: 'allow',
    },
    {
      id: 'dora-2',
      source: 'dhcp-server',
      target: 'dhcp-client',
      edgeType: 'response',
      label: '2. DHCPOFFER (Proposes 10.0.1.105/24, GW .1, DNS 1.1.1.1)',
      flow: 'allow',
    },
    {
      id: 'dora-3',
      source: 'dhcp-client',
      target: 'dhcp-server',
      edgeType: 'request',
      label: '3. DHCPREQUEST (Broadcasts selection of Server ID 10.0.1.1)',
      flow: 'allow',
    },
    {
      id: 'dora-4',
      source: 'dhcp-server',
      target: 'dhcp-client',
      edgeType: 'response',
      label: '4. DHCPACK (Commits 24h lease; T1=12h, T2=21h)',
      flow: 'allow',
    },
  ],
  // Sequence invariant: states.length (5) === edges.length (4) + 1
  states: [
    {
      id: 'dora-init',
      label: 'Initial bootstrap problem — Host has MAC only, IP = 0.0.0.0',
      description:
        'When a laptop joins Wi-Fi or a cloud VM boots, its NIC has a 48-bit MAC address but no IPv4 address, subnet mask, gateway, or DNS server.',
    },
    {
      id: 'dora-s1',
      label: '1. Discover — Client shouts L2/L3 broadcast on UDP 68 → 67',
      description:
        'Using source IP 0.0.0.0 and destination 255.255.255.255 (L2 ff:ff:ff:ff:ff:ff), the client broadcasts DHCPDISCOVER containing its MAC address and Transaction ID.',
      nodeOverrides: {
        'dhcp-client': { status: 'active', data: { MAC: 'aa:bb:cc:11:22:33', IP: '0.0.0.0 (Discovering)' } },
      },
      edgeOverrides: { 'dora-1': { animated: true, flow: 'allow' } },
    },
    {
      id: 'dora-s2',
      label: '2. Offer — Server tentatively reserves IP 10.0.1.105/24',
      description:
        'Any reachable DHCP server (or DHCP Relay agent) replies with DHCPOFFER proposing an IP address, subnet mask (/24), Option 3 Default Gateway, Option 6 DNS servers, and lease duration.',
      nodeOverrides: { 'dhcp-server': { status: 'active' } },
      edgeOverrides: { 'dora-2': { animated: true, flow: 'allow' } },
    },
    {
      id: 'dora-s3',
      label: '3. Request — Client broadcasts formal acceptance of one Offer',
      description:
        'Because multiple HA DHCP servers may have sent Offers, the client still broadcasts DHCPREQUEST with Option 54 (Server Identifier) so the chosen server commits and other servers free their unused offers!',
      nodeOverrides: { 'dhcp-client': { status: 'active' }, 'dhcp-server': { status: 'active' } },
      edgeOverrides: { 'dora-3': { animated: true, flow: 'allow' } },
    },
    {
      id: 'dora-s4',
      label: '4. Acknowledge — Lease committed & interface configured',
      description:
        'Server records the lease in persistent storage and returns DHCPACK. Client runs an ARP probe to verify no duplicate IP exists on the LAN, binds 10.0.1.105/24, and sets renewal timer T1 (50%).',
      nodeOverrides: {
        'dhcp-client': { status: 'active', data: { MAC: 'aa:bb:cc:11:22:33', IP: '10.0.1.105/24 (Leased)' } },
        'dhcp-server': { status: 'active' },
      },
      edgeOverrides: { 'dora-4': { animated: true, flow: 'allow' } },
    },
  ],
};

const dnsFundamentalsLesson: LessonBody = {
  learningObjectives: [
    'Select and interpret core DNS resource records (A, AAAA, CNAME, MX, TXT, NS, SOA) including the zone-apex CNAME restriction',
    'Trace DNS resolution across `/etc/hosts`, OS stub resolver, recursive resolver, Root (`.`), TLD, and authoritative nameservers',
    'Explain positive TTL caching, negative NXDOMAIN caching (SOA minimum TTL), and pre-cutover TTL reduction',
    'Explain why DNS uses BOTH UDP/53 and TCP/53 (truncation TC=1 above 512B/EDNS0 limits, DNSSEC, and zone transfers) plus encrypted DoT (TCP/853) and DoH (HTTPS/443)',
  ],
  analogy:
    'DNS is a globally federated, time-cached directory hierarchy: nobody prints one giant phonebook for the entire planet. Instead, 13 logical Root registries know who runs `.com` and `.org`, each TLD registry knows which authoritative company nameservers run `stripe.com` or `github.com`, and local recursive resolvers memoize every answer on a countdown timer (`TTL`) so 99% of lookups finish in milliseconds.',
  visualization: dnsResolutionHierarchyScene,
  sections: [
    {
      heading: 'Why DNS Exists & Core Resource Record Types',
      blocks: [
        {
          type: 'paragraph',
          text: 'Routers forward packets strictly by numeric IPv4/IPv6 addresses, yet hard-coding IP addresses into browsers, mobile apps, or microservice configs would make cloud engineering impossible: every load-balancer replacement, multi-region failover, or CDN edge shift would break millions of clients. **DNS (Domain Name System, RFC 1034/1035)** provides a distributed, hierarchical naming database that maps human-readable domain names (`api.example.com.`) to dynamic infrastructure metadata.',
        },
        {
          type: 'comparisonTable',
          headers: ['Record Type', 'Maps Domain To', 'Engineering Purpose & Key Rules'],
          rows: [
            ['`A`', '32-bit IPv4 address (`198.51.100.42`)', 'Primary IPv4 endpoint mapping; multiple `A` records form simple round-robin sets'],
            ['`AAAA`', '128-bit IPv6 address (`2001:db8::42`)', 'IPv6 counterpart to `A`; modern dual-stack clients query `A` and `AAAA` in parallel (Happy Eyeballs RFC 8305)'],
            ['`CNAME`', 'Another domain name (`edge.cdn.net.`)', 'Canonical alias — **strictly forbidden at the zone apex** (`example.com`) alongside `SOA`/`NS`! Cloud DNS providers offer proprietary `ALIAS` / `ANAME` records that synthesize `A`/`AAAA` answers at the apex'],
            ['`MX`', 'Mail server hostname + numeric priority (`10 mail1.example.com.`)', 'Directs SMTP email delivery (lower integer = higher priority); **must point to an `A`/`AAAA` hostname, never a `CNAME`**'],
            ['`TXT`', 'Arbitrary text strings (up to 255B per string chunk)', 'Workhorse of internet trust: **SPF**, **DKIM**, **DMARC** email anti-spoofing, plus **ACME DNS-01** (`_acme-challenge`) TLS certificate verification'],
            ['`NS` & `SOA`', 'Authoritative nameservers & zone parameters', '`NS` delegates authority for a zone/subzone; `SOA` stores primary NS, serial number, refresh timers, and **negative-cache TTL**'],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer Perspective: Never try to put a standard `CNAME` record on a bare root/apex domain (`example.com` without `www`)! RFC 1034 states a `CNAME` owner name cannot have any other record types — yet every zone apex **must** hold `SOA` and `NS` records (and often `MX`/`TXT`). Adding an apex `CNAME` breaks email or gets rejected outright; use Route 53 `Alias`, Cloudflare CNAME Flattening, or Azure Alias records instead.',
        },
      ],
    },
    {
      heading: 'The Resolution Path: Stub → Recursive → Root → TLD → Authoritative',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every fully qualified domain name (FQDN) ends in an implicit trailing dot (`api.example.com.`), representing the **Root (`.`)** of the inverted tree. Trace what happens on a completely cold lookup:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Local Overrides & OS Stub Resolver:** Your application calls `getaddrinfo()`. The OS checks `/etc/hosts` (`C:\\Windows\\System32\\drivers\\etc\\hosts`) and its local stub cache (`systemd-resolved` on `127.0.0.53`, macOS `mDNSResponder`, Windows DNS Client). On a miss, the stub sends **1 recursive query (`RD=1` — Recursion Desired)** to its configured **Recursive Resolver** (`1.1.1.1`, `8.8.8.8`, corporate Unbound, AWS VPC `+2` resolver, or Kubernetes CoreDNS).',
            '**Recursive Resolver → Root Nameserver (`.`):** If the recursive resolver’s cache is cold, it sends an **iterative query (`RD=0`)** to one of the 13 logical Root server identities (`a.root-servers.net` – `m.root-servers.net`, served globally by 1,700+ BGP Anycast nodes). The Root server replies: *"I don’t know `api.example.com`, ask the `.com` TLD servers (`a.gtld-servers.net`)."*',
            '**Recursive Resolver → TLD Nameserver (`.com`):** The recursive resolver asks `.com` TLD, which replies with the `NS` delegation (plus glue `A`/`AAAA` IPs if the nameserver lives inside the domain itself) for `example.com`: *"Ask `ns1.example.com`."*',
            '**Recursive Resolver → Authoritative Nameserver (`AA=1`):** Finally, `ns1.example.com` returns the authoritative (`AA=1` flag set) `A` record `198.51.100.42` with `TTL = 300`. If it instead returns a `CNAME` pointing to `d111.cloudfront.net`, the recursive resolver automatically chases the `.net` target before replying to the stub!',
          ],
        },
      ],
    },
    {
      heading: 'TTL Caching, Negative Caching (`NXDOMAIN`), and Cutover Hygiene',
      blocks: [
        {
          type: 'paragraph',
          text: 'Without aggressive caching, Root and authoritative servers would melt under trillions of repeated queries per second. Every DNS record carries a 32-bit **TTL (Time To Live)** in seconds:',
        },
        {
          type: 'list',
          items: [
            '**Positive Caching:** Recursive and OS stub caches decrement the TTL every second (`300 → 299 → … → 0`) and serve cached hits with `AA=0` (Non-Authoritative) in `0–8 ms`. Deleting or editing a record in your cloud console **cannot reach out and purge** millions of ISP/browser caches worldwide — you must wait for cached TTLs to expire!',
            '**Negative Caching (`NXDOMAIN` via `SOA`):** When a domain does not exist (`RCODE = NXDOMAIN`), RFC 2308 mandates that resolvers cache that *non-existence* using the negative TTL in the zone’s `SOA` record! Testing `new-api.example.com` *before* creating the record in Terraform can stick `NXDOMAIN` in your local/VPC cache for minutes.',
            '**Zero-Downtime Migration Pattern:** If your production `A` record currently has `TTL = 86400` (24 hours), lower `TTL` to `60` seconds **at least 24 hours BEFORE** migration day so every cache ages out the old 24h timer; cut over the IP; verify health; then raise `TTL` back up.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Even when DNS TTL is `60s`, some runtime configurations ignore dynamic shifts: legacy JVMs (when a SecurityManager is enabled) or explicit app startup lookups resolve `getaddrinfo()` once and cache forever, while modern JVMs without a SecurityManager default `networkaddress.cache.ttl` to `30s` — and HTTP pools keeping long-lived connections open bypass DNS re-resolution until connections cycle. Configure max connection lifetime on HTTP pools and verify JVM `networkaddress.cache.ttl` in dynamic Kubernetes/cloud deployments.',
        },
      ],
    },
    {
      heading: 'Why DNS Uses BOTH `UDP/53` AND `TCP/53` (Plus DoT & DoH)',
      blocks: [
        {
          type: 'paragraph',
          text: 'One of the classic networking myths is stating *"DNS is a UDP protocol."* **DNS has required BOTH `UDP/53` AND `TCP/53` since RFC 1035 (1987)**, and blocking `TCP/53` on firewalls causes baffling, intermittent outages in modern infrastructure:',
        },
        {
          type: 'comparisonTable',
          headers: ['DNS Transport', 'Port & Protocol', 'When & Why DNS Uses It'],
          rows: [
            [
              'Standard Unencrypted Query',
              '`UDP/53`',
              'Default first attempt: 1-packet query + 1-packet reply completes in **1 RTT** with zero connection state on authoritative servers.',
            ],
            [
              'Truncated Payload Fallback (`TC=1`) & Zone Transfers',
              '`TCP/53`',
              '1. **Payload Truncation (`TC=1`):** Classic DNS capped UDP replies at `512 bytes`. **EDNS0 (RFC 6891)** advertises larger UDP buffers (`1232–4096 B`), yet **DNSSEC** cryptographic signatures (`RRSIG`/`DNSKEY`), large `TXT` records, or large service-discovery RRsets frequently exceed safe UDP MTU limits. The server sets header flag **`TC=1` (Truncated)**, and every compliant resolver **immediately retries over `TCP/53`**!\n2. **Zone Transfers (`AXFR` / `IXFR`):** Replicating full zones between primary and secondary nameservers always runs over `TCP/53`.',
            ],
            [
              'DNS over TLS (**DoT**)',
              '`TCP/853`',
              'Wraps standard DNS wire frames inside a dedicated TLS 1.2+ (preferably TLS 1.3) tunnel on port `853` — encrypting queries against Wi-Fi/ISP snooping while keeping DNS identifiable to network admins.',
            ],
            [
              'DNS over HTTPS (**DoH**)',
              '`TCP/443` or `UDP/443` (HTTP/3)',
              'Sends binary DNS wire messages via HTTPS `POST`/`GET` (`application/dns-message`) on `:443`, blending DNS into standard HTTPS web traffic (used by browsers on untrusted networks).',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: In Kubernetes (`CoreDNS`) and cloud VPCs, whenever you write NetworkPolicies, Security Groups, or `iptables` rules permitting DNS, **always allow BOTH `UDP/53` AND `TCP/53`**! Allowing `UDP/53` alone works in tiny hello-world tests and then fails mysteriously in production the day a partner enables DNSSEC or adds a 6th `TXT`/verification record.',
        },
      ],
    },
  ],
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-cli-dns-lookup',
      title: 'Query DNS Records with dig',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-dns-and-dhcp-fundamentals-1',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective: 'Explain why DNS requires both UDP/53 and TCP/53 and how TC=1 truncation works',
      prompt:
        'A security engineer writes a firewall policy allowing outbound `UDP/53` to a recursive resolver while blocking outbound `TCP/53`, arguing that "DNS only uses TCP for authoritative zone transfers, which clients never perform." Two weeks later, lookups to several DNSSEC-signed partner domains start failing. Why?',
      options: [
        {
          id: 'opt-dnssec-port-853',
          label: 'DNSSEC validation forces all stub and recursive resolvers to query `TCP/853` (DNS over TLS) rather than plaintext UDP port `53`',
          correct: false,
          explanation:
            '`TCP/853` is DNS over TLS (DoT), which is orthogonal to DNSSEC record signing.',
        },
        {
          id: 'opt-tc1-truncation-tcp53',
          label: 'Oversized DNSSEC/TXT replies set `TC=1` over UDP, prompting a `TCP/53` retry that the egress firewall silently dropped',
          correct: true,
          explanation:
            'Large responses (such as DNSSEC `RRSIG` signatures or large `TXT` sets) set `TC=1` (`Truncated`) over `UDP/53`, requiring RFC 1035 / RFC 7766 fallback retries over `TCP/53`. Both `UDP/53` and `TCP/53` are mandatory for compliant DNS operation.',
        },
        {
          id: 'opt-aaaa-tcp-only',
          label: 'Signed DNSSEC chains exceed single-datagram limits only when querying 128-bit IPv6 `AAAA` records over dual-stack resolvers',
          correct: false,
          explanation:
            'A 16-byte `AAAA` record fits effortlessly inside standard `UDP/53` payloads; DNSSEC signature size affects both `A` and `AAAA`.',
        },
        {
          id: 'opt-root-tcp',
          label: 'Enabling DNSSEC requires stub resolvers to query the 13 Root nameservers directly over `TCP/53` for zone trust anchors',
          correct: false,
          explanation:
            'Stub resolvers forward recursive queries (`RD=1`) to their recursive resolver rather than walking Root servers directly.',
        },
      ],
    },
    {
      id: 'net-kc-dns-and-dhcp-fundamentals-2',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Apply DNS zone-apex CNAME rules and TTL caching mechanics',
      prompt:
        'You want your bare apex domain `example.com` (which already has `MX` records for Google Workspace email and `NS`/`SOA` records) to point to a SaaS load balancer hostname `lb-prod.saas-vendor.net`. Why does your DNS provider reject creating `example.com IN CNAME lb-prod.saas-vendor.net`?',
      options: [
        {
          id: 'opt-cname-same-tld',
          label: 'RFC 1034 restricts `CNAME` aliases to targets within the same `.com` TLD unless cross-zone DNSSEC signatures are published',
          correct: false,
          explanation:
            '`CNAME` records routinely point across arbitrary TLDs (`www.example.com` → `edge.vendor.net`).',
        },
        {
          id: 'opt-cname-ipv6-only',
          label: 'Zone apex `CNAME` records break dual-stack lookup resolution whenever both IPv4 `A` and IPv6 `AAAA` records exist upstream',
          correct: false,
          explanation:
            '`CNAME` works identically for `A`, `AAAA`, and any other record type on non-apex subdomains (`www`, `api`, `app`).',
        },
        {
          id: 'opt-ttl-zero-required',
          label: 'Apex `CNAME` records are rejected unless the authoritative zone `TTL` is set to `0` so recursive caches never pin stale IPs',
          correct: false,
          explanation:
            'Subdomain `CNAME` records support normal positive TTLs (`60s–86400s`), and `TTL = 0` still violates the apex coexistence rule.',
        },
        {
          id: 'opt-apex-cname-conflict',
          label: 'RFC 1034 forbids a `CNAME` alongside mandatory apex `SOA`/`NS`/`MX` records; use `ALIAS`/`ANAME` flattening instead',
          correct: true,
          explanation:
            'Because `CNAME` redirects *all* record-type queries for that owner name to the target, placing a `CNAME` at `example.com` would shadow its mandatory `SOA`, `NS`, and `MX` records — requiring `ALIAS`/`ANAME` flattening or a `www` redirect.',
        },
      ],
    },
  ],
};

const dhcpDoraLesson: LessonBody = {
  learningObjectives: [
    'Explain the chicken-and-egg host bootstrap problem solved by DHCP (`UDP/67` & `UDP/68`)',
    'Walk packet-by-packet through the 4-stage DHCP DORA exchange (`Discover`, `Offer`, `Request`, `Acknowledge`)',
    'Explain lease timers (`T1` 50% unicast renew, `T2` 87.5% broadcast rebind), `169.254.0.0/16` link-local fallback, and cross-subnet DHCP Relay (`ip helper-address`)',
  ],
  visualization: dhcpDoraScene,
  sections: [
    {
      heading: 'Why DHCP Exists: Solving the Zero-Configuration Bootstrap Problem',
      blocks: [
        {
          type: 'paragraph',
          text: 'Before a laptop, phone, IoT sensor, or cloud VM can send a single DNS query or TCP `SYN`, it needs at least **four** parameters aligned with its physical/VLAN subnet: (1) a unique **IPv4 address**, (2) a **subnet mask** (`/24`), (3) a **default gateway IP**, and (4) at least one **DNS recursive resolver IP**. Typing static IPs manually across 5,000 office laptops or ephemeral autoscaling VMs would guarantee duplicate-IP collisions and operational chaos.',
        },
        {
          type: 'paragraph',
          text: '**DHCP (Dynamic Host Configuration Protocol, RFC 2131)** automates this lease lifecycle over **UDP** (`client port 68` ↔ `server port 67`). Why **must** DHCP use UDP rather than TCP? Because a freshly booted NIC has **no IP address (`0.0.0.0`)** and does not know the DHCP server’s IP — it must shout a Layer 2/Layer 3 **broadcast**, and TCP strictly requires known unicast IP endpoints!',
        },
      ],
    },
    {
      heading: 'The 4-Step DORA Exchange (`Discover → Offer → Request → Acknowledge`)',
      blocks: [
        {
          type: 'list',
          ordered: true,
          items: [
            '**D — `DHCPDISCOVER` (Client Broadcast):** Client transmits from `0.0.0.0:68` to `255.255.255.255:67` inside an Ethernet broadcast frame (`dst MAC ff:ff:ff:ff:ff:ff`), carrying its 48-bit client MAC address (`chaddr`) and random `Transaction ID (xid)`.',
            '**O — `DHCPOFFER` (Server Proposal):** One or more DHCP servers see the Discover, tentatively reserve an unused pool IP (e.g. `10.0.1.105`), and return `DHCPOFFER` carrying Option 1 (Subnet Mask `255.255.255.0`), Option 3 (Router/Gateway `10.0.1.1`), Option 6 (DNS Servers), Option 51 (Lease Time, e.g. `86400s`), and Option 54 (Server Identifier).',
            '**R — `DHCPREQUEST` (Client Broadcast Selection):** Why doesn’t the client just start using the IP right after `Offer`? Because on high-availability Enterprise/Cloud networks, **two** redundant DHCP servers may both reply with Offers! By broadcasting `DHCPREQUEST` naming the chosen `Server Identifier`, the client simultaneously asks Server A to commit the lease AND tells Server B *"thank you, I picked Server A — return your offered IP back to your free pool!"*',
            '**A — `DHCPACK` (Server Commit + Duplicate IP Check):** The chosen server commits the lease to disk and replies with `DHCPACK` (or `DHCPNAK` if the requested IP became invalid). Before binding the IP, a well-behaved OS sends an **ARP Probe** (`Sender IP 0.0.0.0`, `Target IP 10.0.1.105`, RFC 5227) to verify no misconfigured static host already stole `10.0.1.105`!',
          ],
        },
      ],
    },
    {
      heading: 'Lease Renewal Timers (`T1` / `T2`), `169.254.x.x` APIPA, and DHCP Relay',
      blocks: [
        {
          type: 'list',
          items: [
            '**`T1` Renewal Timer (`50%` of lease):** Halfway through a 24-hour lease (at hour 12), the client already has a working IP and knows its DHCP server’s IP — so it sends a quiet **unicast** `DHCPREQUEST` straight to that server (`Request → ACK` only, skipping Discover/Offer) to reset the clock with **zero network blip**.',
            '**`T2` Rebinding Timer (`87.5%` of lease):** If the original DHCP server went offline and ignored `T1`, at 87.5% (hour 21) the client falls back to **broadcasting** `DHCPREQUEST` so a surviving standby DHCP server can extend the lease.',
            '**`169.254.0.0/16` Link-Local Fallback (APIPA):** If DORA completely times out with zero DHCP answers, Windows/macOS/Linux desktop stacks often self-assign an RFC 3927 link-local address in **`169.254.1.0–169.254.254.255` (`/16`)** with **no default gateway**. Seeing `169.254.x.x` on a workstation NIC is an instant diagnostic fingerprint: *"L1 link is up, but DHCP failed (wrong VLAN, exhausted DHCP scope, or broken DHCP Relay)!"*',
            '**DHCP Relay (`ip helper-address`) Across Subnets:** Because routers drop `255.255.255.255` broadcasts at subnet boundaries, enterprise networks do not deploy 50 separate DHCP servers for 50 VLANs. Instead, the VLAN’s Layer 3 router/SVI acts as a **DHCP Relay Agent**: it catches the client’s broadcast `Discover`, stamps its own subnet interface IP into the `giaddr` (Gateway IP Address) field so the central DHCP server knows *which subnet pool* to allocate from, and forwards the packet via **unicast** to the central DHCP cluster!',
            '**DHCP Failure Modes — `DHCPNAK`, Scope Exhaustion, and Rogue Servers:** When a laptop wakes on a different VLAN and sends `DHCPREQUEST` for its old IP, the server responds with **`DHCPNAK`**, forcing the client back to `DHCPDISCOVER`. If a high-churn subnet runs out of free leases before timers expire, new hosts fall back to `169.254.x.x`. Worst of all, an accidental **rogue DHCP server** (e.g., an unauthorized router plugged into an office switch) can win the `DHCPOFFER` race and hijack clients’ default gateway or DNS server unless switches enforce **DHCP Snooping** (allowing `Offer`/`Ack` replies only on trusted uplink ports).',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Even in AWS VPC and Azure VNet — where you assign a "fixed" private IP like `10.0.2.15` to an instance ENI in Terraform — the guest Linux/Windows OS inside the VM still runs a normal DHCP client! The hypervisor/SDN fabric intercepts `UDP/67` locally and answers `DORA` deterministically with that ENI’s exact assigned IP, subnet MTU (`9001` jumbo or `1500`), default router, and VPC DNS server.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-dns-and-dhcp-fundamentals-3',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective: 'Explain why Step 3 (DHCPREQUEST) of DORA is broadcast and why DHCP runs over UDP',
      prompt:
        'During the DHCP DORA lifecycle, why does the client send Step 3 (`DHCPREQUEST`) as a broadcast after already receiving a `DHCPOFFER` in Step 2?',
      options: [
        {
          id: 'opt-notify-all-dhcp-servers',
          label: 'The host still lacks an IP (`0.0.0.0`), and broadcasting `DHCPREQUEST` accepts one server while releasing other offers',
          correct: true,
          explanation:
            'In redundant multi-server DHCP deployments, multiple servers respond with `DHCPOFFER`. A single broadcast `DHCPREQUEST` carrying the chosen Server ID informs both the winner and the non-selected servers cleanly.',
        },
        {
          id: 'opt-update-dns-root',
          label: 'Broadcasting `DHCPREQUEST` propagates the client’s MAC-to-IP mapping upward to authoritative internal CoreDNS servers on VLAN 1',
          correct: false,
          explanation:
            'Layer 2/3 LAN broadcasts never leave the local subnet (except as unicast via a configured DHCP Relay to an internal DHCP server).',
        },
        {
          id: 'opt-tcp-handshake-step',
          label: 'Client `DHCPREQUEST` acts as the final `ACK` packet completing a stateful 3-way connection handshake on server port `67`',
          correct: false,
          explanation:
            'DHCP runs strictly over connectionless `UDP/68` ↔ `UDP/67`.',
        },
        {
          id: 'opt-router-arp-flush',
          label: 'First-hop routers drop unicast `UDP/67` renewals during DORA until a gratuitous ARP frame refreshes the switch CAM table',
          correct: false,
          explanation:
            'In fact, once leased, mid-lease `T1` (50%) renewals DO use unicast `DHCPREQUEST` directly to the leasing server!',
        },
      ],
    },
    {
      id: 'net-kc-dns-and-dhcp-fundamentals-4',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Diagnose 169.254.0.0/16 APIPA self-assigned addresses and cross-VLAN DHCP Relay failures',
      prompt:
        'After creating a new office VLAN 40 (`10.40.0.0/24`) whose central DHCP server lives in Datacenter VLAN 10 (`10.10.0.50`), every laptop plugged into VLAN 40 shows link `UP` and IPv4 address `169.254.88.14/16` with no internet access. Laptops in VLAN 20 (`10.20.0.0/24`) still lease IPs normally from `10.10.0.50`. What is the most likely root cause?',
      options: [
        {
          id: 'opt-isp-cgnat',
          label: 'The upstream router misconfigured Carrier-Grade NAT (`169.254.0.0/16`) on VLAN 40 without injecting a default `0.0.0.0/0` route',
          correct: false,
          explanation:
            'Carrier-Grade NAT uses `100.64.0.0/10`; `169.254.0.0/16` is strictly non-routable IPv4 Link-Local (APIPA).',
        },
        {
          id: 'opt-dns-ttl-expired',
          label: 'CoreDNS or public `1.1.1.1` cached stale private `A` records pointing VLAN 40 hostnames to `169.254.88.14` link-local IPs',
          correct: false,
          explanation:
            'Host interface IP assignment happens via DHCP before any DNS queries can be routed.',
        },
        {
          id: 'opt-missing-dhcp-relay',
          label: 'VLAN 40 lacks DHCP Relay (`ip helper-address 10.10.0.50`) or a `10.40.0.0/24` scope, causing DORA timeout into APIPA',
          correct: true,
          explanation:
            'Routers block `255.255.255.255` broadcasts by default; without DHCP Relay forwarding `Discover` (with `giaddr = 10.40.0.1`) to `10.10.0.50` and a matching `10.40.0.0/24` scope on the DHCP server, DORA times out and OSes self-assign RFC 3927 `169.254.x.x`.',
        },
        {
          id: 'opt-bad-ethernet-cable',
          label: 'Every access port on VLAN 40 lost Layer 1 physical link carrier, causing OS NICs to fall back to `169.254.0.0/16` link-local',
          correct: false,
          explanation:
            'If Layer 1 physical carrier is down (`NO-CARRIER`), interfaces remain `DOWN` rather than timing out DORA into link-local `169.254.x.x`.',
        },
      ],
    },
  ],
};

const dnsValidationRules: ValidationRule[] = [
  {
    id: 'rule-dns-lookup-completed',
    label: 'Complete the DNS lookup path and inspect populated TTL cache entries',
    check: hasCompletedDnsLookup,
  },
  {
    id: 'rule-dns-routable-ipv4',
    label: 'Resolve the queried hostname to a valid routable IPv4 A record (Direct A or CNAME → A)',
    check: hasResolvedRoutableIpv4,
  },
  {
    id: 'rule-dns-clean-transport',
    label: 'Complete clean DNS transport delivery (including automatic TCP/53 fallback whenever TC=1 truncation occurs)',
    check: hasCleanDnsTransportDelivery,
  },
];

const dnsResolutionLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '20–25 minutes',
  description:
    'Simulate DNS resolution across OS Stub, Recursive Resolver, Root (`.`), `.com` TLD, and Authoritative nameservers — comparing 0 ms OS cache hits, CNAME alias chains, NXDOMAIN negative caching, and `TC=1` truncation fallback from `UDP/53` to `TCP/53`.',
  learningObjectives: [
    'Contrast wire-packet and latency costs across Cold Cache (`~72 ms`), Recursive Resolver Cached (`8 ms`), and OS Stub Cached (`0 ms`) lookups',
    'Observe how a `CNAME` record triggers an extra authoritative lookup and why downstream caches adopt the shortest TTL in the chain',
    'Verify why DNS requires `TCP/53` alongside `UDP/53` by triggering a `TC=1` truncated DNSSEC response and stepping through the `TCP/53` retry',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'ports-sockets-and-udp',
      label: 'Ports, Sockets, and UDP Fundamentals',
      description: 'Understand stateless 1-RTT UDP/53 datagrams versus stateful TCP/53 connections.',
    },
  ],
  content: {
    simulationId: 'net-sim-dns-resolution',
    parameters: [],
    instructions: [
      {
        id: 'instr-1-cold-hierarchy',
        label: '1. Walk a Cold Cache Direct A lookup across all 4 steps',
        description:
          'Keep Cache Warmth on Cold Cache, Direct A Record, and Standard UDP/53. Step from 1 to 4 to watch RD=1 from the stub vs. RD=0 iterative referrals across Root (`.`), `.com` TLD, and Authoritative (`AA=1`).',
      },
      {
        id: 'instr-2-cache-warmth',
        label: '2. Compare OS Stub Cached (0 ms) vs. Recursive Resolver Cached (8 ms)',
        description:
          'Switch Cache Warmth to OS Stub Cached (0 wire packets!) and then Recursive Resolver Cached (AA=0 warm answer in 1 UDP round trip).',
      },
      {
        id: 'instr-3-cname-and-nxdomain',
        label: '3. Test CNAME Alias Chasing and NXDOMAIN Negative Caching',
        description:
          'Select Cold Cache + CNAME Alias → A Record (`app.atlas-cloud.example.com` → `edge.atlas-cdn.net` → `203.0.113.77`) to inspect dual-TTL caching (`600s` vs. `60s`), then inspect `NXDOMAIN` negative SOA caching.',
      },
      {
        id: 'instr-4-tcp53-fallback',
        label: '4. Trigger TC=1 Truncation and Automatic TCP/53 Fallback',
        description:
          'Set Cache Warmth to Cold Cache, Record Chain to Direct A (or CNAME → A), and Payload Size to Large DNSSEC Payload (`TC=1 → TCP/53 Fallback`). Step all the way to Step 5 so all 3 validation rules pass!',
      },
    ],
    validationRules: dnsValidationRules,
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-dns-and-dhcp-fundamentals': dnsFundamentalsLesson,
    'net-dhcp-dora-lifecycle': dhcpDoraLesson,
  },
  labs: {
    'net-sim-dns-resolution': dnsResolutionLab,
  },
  simulations: {
    'net-sim-dns-resolution': bindSimulation(dnsResolutionSimulation, renderDnsResolutionState),
  },
};

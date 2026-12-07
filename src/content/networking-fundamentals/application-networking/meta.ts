import type { ConceptMeta } from '../../types';

export const dnsAndDhcpFundamentals: ConceptMeta = {
  id: 'dns-and-dhcp-fundamentals',
  title: 'DNS and DHCP Fundamentals',
  description:
    'How the Domain Name System resolves human-readable names across stub resolvers, recursive resolvers, Root, TLD, and authoritative servers with TTL caching over both UDP/53 and TCP/53 (plus DoT/DoH), and how DHCP automates host network configuration via the DORA lifecycle.',
  status: 'available',
  learningObjectives: [
    'Compare core DNS resource record types (A, AAAA, CNAME, MX, TXT, NS, SOA) and explain rules such as why CNAME cannot coexist at a zone apex',
    'Trace end-to-end DNS resolution from OS stub resolver through recursive resolver, Root (`.`), TLD (`.com`), and authoritative nameservers, including TTL caching and NXDOMAIN negative caching',
    'Explain why DNS requires BOTH UDP/53 AND TCP/53 (truncation flag TC=1 above 512B/EDNS0 buffer limits, DNSSEC payloads, and AXFR/IXFR zone transfers) alongside encrypted DoT (TCP/853) and DoH (HTTPS/443)',
    'Trace the 4-packet DHCP DORA lifecycle (Discover, Offer, Request, Acknowledge), lease renewal timers (T1/T2), and DHCP Relay (`ip helper-address`) across routed subnets',
  ],
  prerequisites: ['subnets-cidr-and-gateways', 'ports-sockets-and-udp'],
  relatedConcepts: ['http-https-request-packet-journey', 'kubernetes-networking-bridge'],
  estimatedMinutes: 35,
  lessons: [
    {
      id: 'net-dns-and-dhcp-fundamentals',
      title: 'DNS Architecture, Record Types, Caching, and UDP/53 vs. TCP/53',
      kind: 'concept',
    },
    {
      id: 'net-dhcp-dora-lifecycle',
      title: 'DHCP Automatic Host Configuration and the DORA Lifecycle',
      kind: 'concept',
    },
  ],
  labs: [
    {
      id: 'net-sim-dns-resolution',
      title: 'DNS Recursive Resolution & TTL Cache Simulator',
      type: 'simulation',
    },
  ],
};

export const httpHttpsTlsAndWebsockets: ConceptMeta = {
  id: 'http-https-tls-and-websockets',
  title: 'HTTP, HTTPS, TLS 1.3, and WebSockets',
  description:
    'How HTTP structures stateless request/response semantics, why HTTPS is HTTP layered over TLS over TCP/QUIC rather than a separate transport protocol, how TLS 1.3 delivers confidentiality, integrity, and X.509 certificate authentication (CA chains, SAN, SNI), and how WebSockets upgrade HTTP into full-duplex framing.',
  status: 'available',
  learningObjectives: [
    'Inspect HTTP request/response message semantics (methods, headers, status code classes 1xx–5xx) and protocol evolution from HTTP/1.1 keep-alive to HTTP/2 stream multiplexing and HTTP/3 over QUIC',
    'Explain why HTTPS is HTTP over TLS over TCP (or QUIC) and articulate all three cryptographic guarantees of TLS 1.3: confidentiality (AEAD encryption), integrity (authentication tags), and authentication (X.509 signatures)',
    'Walk through the 1-RTT TLS 1.3 handshake, Server Name Indication (SNI), X.509 certificate chain validation (Root CA → Intermediate CA → Leaf), and Subject Alternative Name (SAN) matching',
    'Explain how WebSockets reuse ports 80/443 via an HTTP `101 Switching Protocols` upgrade to establish persistent bidirectional framing',
  ],
  prerequisites: ['tcp-connections-and-reliability', 'dns-and-dhcp-fundamentals'],
  relatedConcepts: ['http-https-request-packet-journey', 'proxies-load-balancers-and-cdns'],
  estimatedMinutes: 40,
  lessons: [
    {
      id: 'net-http-https-tls-and-websockets',
      title: 'HTTP Semantics, Protocol Evolution, and WebSocket Upgrades',
      kind: 'concept',
    },
    {
      id: 'net-tls-handshake-and-certificate-validation',
      title: 'HTTPS, TLS 1.3 Handshake, SNI, and X.509 Certificate Validation',
      kind: 'concept',
    },
  ],
  labs: [
    {
      id: 'net-lab-dns-and-curl-tls',
      title: 'Lab 3: Perform DNS Lookups and Inspect HTTP/TLS with curl',
      type: 'hands-on',
    },
  ],
};

export const proxiesLoadBalancersAndCdns: ConceptMeta = {
  id: 'proxies-load-balancers-and-cdns',
  title: 'Proxies, Load Balancers, CDNs, and End-to-End Web Architecture',
  description:
    'How forward proxies, reverse proxies, Layer 4 vs. Layer 7 load balancers, active/passive health checks, and global Content Delivery Networks (CDNs) scale and secure modern traffic — culminating in a complete synthesis walkthrough of what happens when you enter a domain into a browser.',
  status: 'available',
  learningObjectives: [
    'Distinguish client-side forward proxies (egress control, CONNECT tunneling) from server-side reverse proxies (TLS termination, routing, X-Forwarded-For)',
    'Compare Layer 4 (TCP/UDP packet/connection) load balancers against Layer 7 (HTTP/TLS-terminating) load balancers, routing algorithms, and active vs. passive health checks',
    'Explain how Anycast edge CDNs cache static/dynamic assets at nearby Points of Presence (PoPs), honor Cache-Control headers, and shield origin servers',
    'Synthesize every layer from Category 1 through Category 6 to trace exactly what happens from keystroke to rendered pixels when you enter a URL into a browser',
  ],
  prerequisites: ['http-https-tls-and-websockets'],
  relatedConcepts: [
    'nat-pat-and-network-segmentation',
    'cloud-connectivity-security-and-reference-architectures',
  ],
  estimatedMinutes: 35,
  lessons: [
    {
      id: 'net-proxies-load-balancers-and-cdns',
      title: 'Forward vs. Reverse Proxies and L4 vs. L7 Load Balancing',
      kind: 'concept',
    },
    {
      id: 'net-cdns-and-what-happens-when-you-type-a-url',
      title: 'Edge CDNs and Synthesis: What Happens When You Enter a Domain Into a Browser',
      kind: 'practical',
    },
  ],
};

import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import {
  httpRequestLifecycleSimulation,
  isFailureAccuratelyAttributed,
  isHealthyEncryptedResponse,
  type HttpRequestLifecycleState,
} from './http-request-lifecycle-simulation';
import { renderHttpRequestLifecycleState } from './http-request-lifecycle-view';

const httpsPacketJourneySequenceScene: SceneDefinition = {
  id: 'net-https-request-chronological-sequence',
  type: 'sequence',
  title: 'End-to-End HTTPS Request Packet Journey: DNS → Gateway ARP → TCP → TLS 1.3 → HTTP GET/200',
  description:
    'Six-stage chronological sequence tracing every prerequisite exchange and routed packet hop when a client fetches https://api.atlas.example/v1/deployments across a local gateway router.',
  nodes: [
    {
      id: 'client',
      type: 'client',
      label: 'Client (10.0.1.44)',
      position: { x: 40, y: 120 },
      data: { MAC: '02:42:0a:00:01:2c', EphemeralPort: 52410 },
      status: 'active',
    },
    {
      id: 'dnsResolver',
      type: 'server',
      label: 'DNS Resolver (192.0.2.53)',
      position: { x: 210, y: 120 },
      data: { Protocol: 'UDP/53', Record: 'A 198.51.100.42' },
      status: 'active',
    },
    {
      id: 'gatewayRouter',
      type: 'gateway',
      label: 'Gateway R1 (10.0.1.1)',
      position: { x: 400, y: 120 },
      data: { LAN_MAC: '00:1c:73:aa:bb:01', Role: 'L3 FIB & L2 Rewrite' },
      status: 'active',
    },
    {
      id: 'httpsServer',
      type: 'server',
      label: 'API Server (198.51.100.42)',
      position: { x: 600, y: 120 },
      data: { Port: '443/TCP', TLS: 'TLS 1.3 (X25519 + AES-GCM)' },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'journey-1-dns',
      source: 'client',
      target: 'dnsResolver',
      edgeType: 'request',
      label: '1. DNS UDP/53: A? api.atlas.example → 198.51.100.42',
      flow: 'allow',
    },
    {
      id: 'journey-2-arp',
      source: 'client',
      target: 'gatewayRouter',
      edgeType: 'network',
      label: '2. LAN ARP: Who has 10.0.1.1? → 00:1c:73:aa:bb:01',
      flow: 'allow',
    },
    {
      id: 'journey-3-tcp',
      source: 'client',
      target: 'httpsServer',
      edgeType: 'network',
      label: '3. TCP 3-Way Handshake (:52410 ↔ :443 SYN / SYN-ACK / ACK)',
      flow: 'allow',
    },
    {
      id: 'journey-4-tls',
      source: 'client',
      target: 'httpsServer',
      edgeType: 'dependency',
      label: '4. TLS 1.3 1-RTT (ClientHello SNI/X25519 ↔ ServerHello + Cert)',
      flow: 'allow',
    },
    {
      id: 'journey-5-get',
      source: 'client',
      target: 'httpsServer',
      edgeType: 'data',
      label: '5. Encrypted HTTP GET (TLS 0x17, R1 rewrites MACs & TTL-1)',
      flow: 'allow',
    },
    {
      id: 'journey-6-resp',
      source: 'httpsServer',
      target: 'client',
      edgeType: 'response',
      label: '6. Encrypted HTTP 200 OK JSON + TCP ACK (Keep-Alive warm)',
      flow: 'allow',
    },
  ],
  states: [
    {
      id: 'j-0-start',
      label: 'Initial: URL Invoked in Application',
      description:
        'Application requests https://api.atlas.example/v1/deployments. Zero HTTP bytes can leave until hostname, next-hop MAC, TCP state, and TLS keys exist.',
    },
    {
      id: 'j-1-dns',
      label: 'Stage 1: DNS Name Resolution',
      description:
        'If not cached locally, OS stub resolver queries 192.0.2.53 over UDP/53 and learns api.atlas.example = 198.51.100.42.',
    },
    {
      id: 'j-2-arp',
      label: 'Stage 2: Subnet Check & Gateway ARP',
      description:
        '198.51.100.42 is outside 10.0.1.0/24! Client resolves local default gateway 10.0.1.1 → MAC 00:1c:73:aa:bb:01 via ARP (never the remote server’s MAC).',
    },
    {
      id: 'j-3-tcp',
      label: 'Stage 3: TCP 3-Way Handshake',
      description:
        'Client sends SYN (DstMAC=Gateway, DstIP=198.51.100.42, DstPort=443), receives SYN-ACK, and replies ACK to synchronize sequence numbers and MSS.',
    },
    {
      id: 'j-4-tls',
      label: 'Stage 4: TLS 1.3 Key Exchange & Auth',
      description:
        'Client sends ClientHello (SNI, X25519 key share, ALPN); Server returns ServerHello + encrypted X.509 Certificate & Finished; Client verifies cert and derives AEAD keys.',
    },
    {
      id: 'j-5-get',
      label: 'Stage 5: HTTP GET Encapsulation & Routing',
      description:
        'GET /v1/deployments is sealed in TLS 0x17 ciphertext, wrapped in TCP/IPv4/Ethernet, routed across R1 (L2 MACs rewritten, TTL decremented), and decapsulated L1→L7 at the server.',
    },
    {
      id: 'j-6-resp',
      label: 'Stage 6: HTTP 200 OK Return & Reuse',
      description:
        'Server encrypts and encapsulates HTTP 200 OK down L7→L1, routers forward it back to 10.0.1.44, client decapsulates L1→L7, and keeps the TCP/TLS socket open for reuse.',
    },
  ],
};

const chronologicalPacketJourneyLesson: LessonBody = {
  learningObjectives: [
    'Place every prerequisite exchange — DNS, route lookup, default gateway ARP, TCP 3-way handshake, and TLS 1.3 handshake — in exact chronological order before the first HTTP GET byte hits the wire',
    'Explain how each protocol exchange depends on outputs produced by the immediately preceding step',
    'Trace downward encapsulation on the client, L2/TTL rewriting across routers, upward decapsulation on the server, and the reverse path for the HTTP 200 OK response',
  ],
  analogy:
    'Sending an HTTPS GET request is like placing a confidential international courier order: first you look up the recipient’s street address in a directory (DNS), hand parcels to your building’s front-desk mailroom clerk (Gateway ARP), confirm the recipient’s loading dock is open and tracking numbers match (TCP 3-Way Handshake), agree on a shared combination lock and verify their corporate seal (TLS 1.3), and only then send the locked briefcase across transit hubs (HTTP GET & 200 OK).',
  visualization: httpsPacketJourneySequenceScene,
  sections: [
    {
      heading: 'Why HTTP Cannot Be Packet #1 on a Cold Connection',
      blocks: [
        {
          type: 'paragraph',
          text: 'One of the fastest ways to test real systems mastery — both in architecture interviews and live production outages — is tracing what happens when a browser, CLI (`curl`), or microservice calls `https://api.atlas.example/v1/deployments` on a **cold cache**. Application code sees a single function call (`await fetch(url)`), yet the operating system and TLS library must solve four prerequisite problems in strict causal order before a single byte of `GET /v1/deployments` can leave the machine:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**URL Parsing & Local Cache Inspection (User Space):** The HTTP client parses scheme `https` (implying TLS over default TCP port `443`), host `api.atlas.example`, and path `/v1/deployments`. It checks for an already-open idle HTTP/1.1 `keep-alive` or HTTP/2 connection in its connection pool. On a cold start, none exists.',
            '**DNS Resolution (`L7 DNS over L4 UDP/53`):** IP headers require a numeric 32-bit IPv4 or 128-bit IPv6 address — routers cannot route ASCII hostnames. If the browser and OS stub caches miss, the client sends a DNS query (`A` / `AAAA`) to its configured recursive resolver (`192.0.2.53`) and receives `198.51.100.42`. *(Note: if the DNS resolver itself is off-subnet or even on-subnet with a cold ARP table, sending the DNS packet also triggers ARP for the gateway/resolver first!)*',
            '**Route Lookup & Default Gateway ARP (`L3 FIB + L2 ARP`):** Armed with `dstIP = 198.51.100.42`, the client kernel masks it against its local interface `10.0.1.44/24`. Because `198.51.100.42` is off-subnet, the kernel selects `default via 10.0.1.1` and uses ARP (`EtherType 0x0806`) to resolve the **local gateway’s MAC (`00:1c:73:aa:bb:01`)** — never the remote web server’s MAC!',
            '**TCP 3-Way Handshake (`L4 Transport, 1 RTT`):** The kernel allocates an ephemeral port (e.g., `52410`) and exchanges `SYN → SYN,ACK → ACK` with `198.51.100.42:443` to synchronize Initial Sequence Numbers (ISNs), advertise receive windows, and negotiate Maximum Segment Size (`MSS = 1460`). Zero HTTP or TLS bytes travel in a standard 3-way handshake.',
            '**TLS 1.3 Handshake (`L6 Security / Session, 1 RTT`):** Over the `ESTABLISHED` TCP stream, the client sends `ClientHello` carrying **SNI** (`api.atlas.example` so one server IP can host many domains), an ephemeral **X25519** Diffie-Hellman key share, and **ALPN** (`h2, http/1.1`). The server replies with `ServerHello` plus its encrypted `Certificate`, `CertificateVerify` signature, and `Finished` MAC. The client validates the X.509 trust chain, hostname, and expiration date before sending its own `Finished` record.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Count the round-trips before your backend even sees the request! On a cold connection across a `60 ms` cross-country link, DNS (`60 ms` if uncached) + TCP (`60 ms`) + TLS 1.3 (`60 ms`) + HTTP request/response (`60 ms`) costs **`240 ms`** before rendering a byte. Reusing connections via HTTP `Keep-Alive` / connection pools eliminates DNS, TCP, and TLS overhead on subsequent calls, cutting latency 4×!',
        },
      ],
    },
    {
      heading: 'The Data Exchange: Encapsulation, Routing, Decapsulation, and Response',
      blocks: [
        {
          type: 'paragraph',
          text: 'Only after `tcpState == ESTABLISHED` and `tlsState == ESTABLISHED` does the HTTP client hand `GET /v1/deployments HTTP/1.1` down the stack:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Client Downward Encapsulation (`L7 → L1`):** TLS 1.3 seals the HTTP request inside an AEAD `0x17 Application Data` record; TCP prepends `:52410 → :443 [PSH, ACK]`; IPv4 prepends `10.0.1.44 → 198.51.100.42 (TTL=64, DF=1)`; Ethernet wraps `02:42:0a:00:01:2c → 00:1c:73:aa:bb:01` + `FCS` and serializes bits onto the client LAN.',
            '**Transit Router Hop-by-Hop Forwarding (`L1–L3`):** Gateway R1 (and each upstream ISP/cloud router) strips the incoming Ethernet header/FCS, matches `198.51.100.42` via Longest-Prefix Match, decrements `TTL` (`64 → 63 → 62...`), and wraps a brand-new Ethernet header for the next link while leaving `srcIP`, `dstIP`, TCP ports, and TLS ciphertext completely untouched.',
            '**Server Upward Decapsulation (`L1 → L7`):** The API server’s NIC verifies FCS, strips Ethernet, validates IPv4, demultiplexes TCP `:443` (sending a TCP `ACK`), verifies and decrypts the TLS 1.3 record, and routes `GET /v1/deployments` to the application handler.',
            '**HTTP `200 OK` Return Journey:** The server serializes the JSON payload, encrypts it into a server-to-client TLS record, encapsulates down `L7 → L1` with reversed addresses (`198.51.100.42:443 → 10.0.1.44:52410`), routes back across the Internet, and wakes the client’s `await fetch()` promise.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer Perspective: Notice how **SNI (`Server Name Indication`)** in `ClientHello` and the HTTP **`Host` header** operate at two different layers! Cloud Ingress controllers (AWS ALB, NGINX Ingress, Envoy, Cloudflare) read **TLS SNI** during Stage 4 to choose which X.509 certificate to present, and then decrypt Stage 5 to read the **HTTP `Host` and path** for upstream microservice routing.',
        },
      ],
    },
  ],
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-ordering-packet-journey',
      title: 'Order the End-to-End HTTPS Packet Journey',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-http-https-request-packet-journey-1',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective:
        'Order every network exchange required before the first byte of an HTTPS GET request leaves the client application',
      prompt:
        'On a completely cold machine (empty DNS cache, empty ARP cache, no open sockets), what is the correct chronological order of protocol milestones to fetch `https://api.atlas.example/health` across a local router?',
      options: [
        {
          id: 'a',
          label: 'TCP 3-Way Handshake → DNS Hostname Lookup → TLS 1.3 Handshake → Default Gateway ARP → Encrypted HTTP GET',
          correct: false,
          explanation:
            'A host cannot send a TCP `SYN` before DNS resolves the destination IP or before ARP resolves the next-hop gateway MAC needed to frame the packet on Ethernet.',
        },
        {
          id: 'b',
          label: 'TLS 1.3 Key Exchange → TCP 3-Way Handshake → DNS Resolution → Encrypted HTTP GET → Default Gateway ARP',
          correct: false,
          explanation:
            'TLS 1.3 (over TCP) runs inside an established TCP stream, and neither can start without an IP address from DNS and a next-hop MAC from ARP.',
        },
        {
          id: 'c',
          label: 'DNS Resolution → Remote Server ARP (`198.51.100.42`) → HTTP GET Request → TCP 3-Way Handshake → TLS 1.3',
          correct: false,
          explanation:
            'Clients never ARP for an off-subnet server IP (`198.51.100.42`), and HTTP GET cannot precede the TCP or TLS handshakes.',
        },
        {
          id: 'd',
          label: 'DNS Resolution → Gateway ARP → TCP 3-Way Handshake → TLS 1.3 Handshake → Encrypted HTTP GET',
          correct: true,
          explanation:
            'Correct! DNS supplies `dstIP`, route lookup + gateway ARP supply the local next-hop `dstMAC`, TCP establishes reliable byte-stream state, TLS 1.3 authenticates the server and derives session keys, and finally the encrypted HTTP GET travels over the secure stream.',
        },
      ],
    },
    {
      id: 'net-kc-http-https-request-packet-journey-2',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Inspect how DNS, ARP, TCP, TLS 1.3, and HTTP interact across Layers 1–7 during an end-to-end request/response cycle',
      prompt:
        'A client connects to `https://api.atlas.example/v1/orders`, and the server presents an X.509 certificate that expired yesterday. Which network stages HAVE already succeeded on the wire before the client aborts?',
      options: [
        {
          id: 'a',
          label: 'DNS, gateway ARP, and the TCP 3-way handshake succeeded; the client aborts in TLS before sending HTTP headers',
          correct: true,
          explanation:
            'Correct! TCP establishes cleanly at Layer 4 first; the client receives the server’s certificate during the TLS handshake, sends a fatal `certificate_expired` alert, and tears down TCP without ever exposing sensitive HTTP headers or bearer tokens.',
        },
        {
          id: 'b',
          label: 'None — recursive DNS resolvers validate the target endpoint’s X.509 certificate expiry before returning an `A` record',
          correct: false,
          explanation:
            'Standard DNS (`A`/`AAAA`) resolves hostnames to IP addresses with zero awareness of the web server’s X.509 certificate dates.',
        },
        {
          id: 'c',
          label: 'DNS, TCP, and HTTP `GET /v1/orders` succeed; the client validates the TLS certificate only after reading `200 OK`',
          correct: false,
          explanation:
            'Sending bearer tokens or request headers before authenticating the server’s certificate would allow trivial credential theft by any on-path attacker.',
        },
        {
          id: 'd',
          label: 'Only DNS succeeded — Layer 3 gateway routers refuse ARP and drop `TCP SYN` packets targeting expired TLS servers',
          correct: false,
          explanation:
            'Transit Layer 3 routers neither inspect nor terminate end-to-end TLS certificates; ARP and TCP complete normally.',
        },
      ],
    },
    {
      id: 'net-kc-http-https-request-packet-journey-3',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective:
        'Explain why ARP resolves the local default gateway MAC rather than the remote web server MAC',
      prompt:
        'Why does a client on `10.0.1.44/24` broadcast an ARP Request for `10.0.1.1` rather than `198.51.100.42` when opening an HTTPS connection to `198.51.100.42`?',
      options: [
        {
          id: 'a',
          label: 'Public internet IPv4 addresses routed outside private RFC 1918 blocks do not bind Layer 2 MAC addresses',
          correct: false,
          explanation:
            'The remote server NIC has its own MAC address on its own datacenter subnet (`02:42:c6:33:64:2a`), which the final-hop router resolves on that remote LAN.',
        },
        {
          id: 'b',
          label: 'The default gateway `10.0.1.1` always terminates the client’s TCP 3-way handshake on behalf of remote hosts',
          correct: false,
          explanation:
            'A standard default gateway router forwards IP packets at Layer 3 without terminating the end-to-end TCP connection.',
        },
        {
          id: 'c',
          label: 'Since `198.51.100.42` is off-subnet, ARP stays local and Ethernet needs the on-link gateway MAC (`10.0.1.1`)',
          correct: true,
          explanation:
            'Correct! Because `198.51.100.42` sits outside `10.0.1.0/24` and ARP broadcasts cannot cross Layer 3 routers, Layer 2 Ethernet frames must address the immediate on-link next-hop router (`10.0.1.1`) that forwards the IP packet onward.',
        },
        {
          id: 'd',
          label: 'Standard ARP resolves MACs only for UDP datagrams, whereas TCP connections always rely on proxy ARP',
          correct: false,
          explanation:
            'Standard on-link ARP resolves IPv4 next-hop addresses to Ethernet MACs regardless of whether the IPv4 payload is TCP, UDP, or ICMP, without needing proxy ARP.',
        },
      ],
    },
  ],
};

const conceptualVsWireCapturesLesson: LessonBody = {
  learningObjectives: [
    'Distinguish simplified textbook packet diagrams from real `tcpdump` / Wireshark (`pcap`) traces',
    'Explain why warm DNS/ARP caches, parallel `A` + `AAAA` queries, HTTP keep-alive, and NIC TSO/GRO offloads alter what appears in a capture',
    'Explain how TCP Maximum Segment Size (`MSS`) splits large HTTP bodies across multiple packets and how TLS 1.3 record encryption conceals certificates and HTTP headers on the wire',
  ],
  sections: [
    {
      heading: 'Why Your First Real `tcpdump` Capture Looks Surprising',
      blocks: [
        {
          type: 'paragraph',
          text: 'Architecture diagrams draw an HTTPS call as neat, one-to-one arrows: one DNS query, one ARP exchange, three TCP packets, one HTTP request packet, and one HTTP response packet. The first time you run `sudo tcpdump -ni eth0` or open a production `.pcap` in Wireshark, real wire behavior looks noticeably different — sometimes **fewer** packets appear than expected, and other times **dozens more** appear!',
        },
        {
          type: 'comparisonTable',
          headers: [
            'Phenomenon',
            'Clean Conceptual Diagram',
            'Real `tcpdump` / Wireshark (`pcap`) Reality',
            'Underlying Engineering Cause',
          ],
          rows: [
            [
              'Missing DNS or ARP packets',
              'Every request starts with DNS + ARP',
              'Capture starts directly with `TCP [SYN]` on port 443 (`0` port-53 or ARP frames!)',
              'OS/browser DNS cache (`TTL > 0`) and kernel neighbor cache (`REACHABLE`) served answers from RAM.',
            ],
            [
              'Double DNS queries',
              '1 outbound DNS query → 1 reply',
              '2 outbound UDP/53 queries back-to-back with different IDs (`A?` and `AAAA?`)',
              'Dual-stack (`getaddrinfo` / Happy Eyeballs RFC 8305) queries IPv4 and IPv6 in parallel.',
            ],
            [
              'Missing TCP & TLS handshakes',
              'Every API call runs `SYN` + `ClientHello`',
              'Capture shows an immediate `[PSH, ACK]` TLS `0x17` record on an already-open port',
              'HTTP/1.1 `keep-alive` or HTTP/2 stream multiplexing reused a pooled warm socket.',
            ],
            [
              'Multi-packet HTTP responses',
              'One "HTTP 200 OK" box',
              '45 consecutive `1,514 B` TCP segments (`[ACK]`, `[ACK]`, ..., `[PSH, ACK]`)',
              'Kernel TCP segments a `64 KB` JSON body into `1,460 B` MSS chunks so each fits the `1,500 B` MTU.',
            ],
            [
              '"Impossible" `8,000 B` frames on `1,500 B` NIC',
              'Every frame ≤ `1,514 B`',
              'Local `tcpdump` shows `length 8760` outbound TCP segments without errors!',
              '**TSO / GSO** (TCP Segmentation Offload): `libpcap` taps the skb *before* NIC hardware slices it into `1,460 B` wire frames.',
            ],
            [
              'Invisible certs & HTTP headers',
              'Readable `Server Certificate` & `GET /v1`',
              'After `ServerHello`, every record says `TLSv1.2 Record Layer: Application Data (0x17)`',
              'TLS 1.3 encrypts handshake certificates *and* HTTP data inside opaque `0x17` records (with legacy `0x0303` outer version!).',
            ],
          ],
        },
      ],
    },
    {
      heading: 'Reading an Annotated Real-World HTTPS `tcpdump` Trace',
      blocks: [
        {
          type: 'paragraph',
          text: 'Below is an authentic sequence captured on `eth0` after flushing local DNS caches (`resolvectl flush-caches`), showing how separate protocols interleave on the wire for a single `curl https://api.atlas.example/v1/deployments`:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'Annotated tcpdump capture of a cold HTTPS 1.3 request',
          code: `# 1. Parallel Dual-Stack DNS over UDP/53 (L7 DNS inside L4 UDP)
12:00:01.001120 IP 10.0.1.44.55120 > 192.0.2.53.53: 35602+ A? api.atlas.example. (35)
12:00:01.001145 IP 10.0.1.44.55120 > 192.0.2.53.53: 61044+ AAAA? api.atlas.example. (35)
12:00:01.014802 IP 192.0.2.53.53 > 10.0.1.44.55120: 35602 1/0/0 A 198.51.100.42 (51)

# 2. TCP 3-Way Handshake on Port 443 (Flags [S] = SYN, [S.] = SYN-ACK, [.] = ACK)
12:00:01.015010 IP 10.0.1.44.52410 > 198.51.100.42.443: Flags [S], seq 2948104112, win 64240, options [mss 1460,sackOK,TS,nop,wscale 7], length 0
12:00:01.031220 IP 198.51.100.42.443 > 10.0.1.44.52410: Flags [S.], seq 841920100, ack 2948104113, win 65160, options [mss 1460,sackOK,TS,nop,wscale 7], length 0
12:00:01.031290 IP 10.0.1.44.52410 > 198.51.100.42.443: Flags [.], ack 1, win 502, length 0

# 3. TLS 1.3 Handshake + Encrypted HTTP GET & 200 OK (all payload bytes opaque on wire!)
12:00:01.031650 IP 10.0.1.44.52410 > 198.51.100.42.443: Flags [P.], seq 1:518, ack 1, length 517   # TLS ClientHello (SNI visible)
12:00:01.048900 IP 198.51.100.42.443 > 10.0.1.44.52410: Flags [.], seq 1:1449, ack 518, length 1448 # ServerHello + Cert (MSS Segment 1)
12:00:01.048940 IP 198.51.100.42.443 > 10.0.1.44.52410: Flags [P.], seq 1449:2190, ack 518, length 741 # Cert + Finished (MSS Segment 2)
12:00:01.049810 IP 10.0.1.44.52410 > 198.51.100.42.443: Flags [P.], seq 518:830, ack 2190, length 312 # Client Finished + Encrypted GET!
12:00:01.069400 IP 198.51.100.42.443 > 10.0.1.44.52410: Flags [P.], seq 2190:2610, ack 830, length 420 # Encrypted HTTP 200 OK`,
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'DevOps Engineer Perspective: Notice `length 1448` on the server’s first certificate segment (`1460 B` MSS minus `12 B` TCP Timestamps option = `1448 B` payload)! Also notice you cannot read HTTP status codes inside encrypted TLS `pcap` files unless you capture ephemeral session secrets on the client (`SSLKEYLOGFILE=/tmp/keys.log curl ...`) and configure Wireshark’s TLS protocol preferences — because ECDHE forward secrecy prevents decrypting captures using the server’s static private key!',
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Developer Perspective: In TLS 1.3 (`12:00:01.049810` above), the client sends its `Finished` handshake message and the encrypted `HTTP GET` **in the very same flight** immediately upon verifying the server’s certificate — saving a full network round-trip compared to legacy TLS 1.2 (which required 2 RTTs before sending HTTP data).',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-http-https-request-packet-journey-4',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective:
        'Distinguish clean conceptual packet walkthroughs from real-world wire captures (pcap) involving TCP segmentation, TLS record encryption, and connection reuse',
      prompt:
        'You start `sudo tcpdump -ni eth0` on a Linux server and then immediately run `curl https://api.atlas.example/status` (which returns `200 OK`). In the capture, you see TCP port 443 `SYN`, `SYN-ACK`, `ACK`, and TLS records — yet ZERO UDP/TCP port 53 DNS packets and ZERO ARP packets appear. Why?',
      options: [
        {
          id: 'a',
          label: 'Running `tcpdump` without `-A` captures only Layer 4 TCP segments and omits Layer 2 ARP and UDP packets',
          correct: false,
          explanation:
            '`-A` prints ASCII payload data; without restrictive BPF filters, `tcpdump -ni eth0` captures ARP, UDP, TCP, and ICMP alike.',
        },
        {
          id: 'b',
          label: 'Both the hostname IP and default gateway MAC were already cached locally, requiring zero wire packets',
          correct: true,
          explanation:
            'Correct! Warm local DNS caches (`systemd-resolved` / `/etc/hosts`) and a `REACHABLE` kernel ARP neighbor entry satisfy Stages 1 and 2 entirely in RAM without sending UDP/53 or ARP frames.',
        },
        {
          id: 'c',
          label: 'Modern `curl` skips DNS and ARP by embedding hostnames inside TCP `SYN` option fields for router lookup',
          correct: false,
          explanation:
            'TCP `SYN` headers carry only numeric IP addresses and transport options (MSS, WScale, SACK); they never carry DNS hostname lookups.',
        },
        {
          id: 'd',
          label: 'TLS 1.3 wraps initial DNS and gateway ARP discovery frames inside encrypted port `443` handshake records',
          correct: false,
          explanation:
            'ARP operates at Layer 2 and DNS runs before the TCP/443 socket can even be opened, so neither can ride inside a TLS 1.3 port 443 session.',
        },
      ],
    },
    {
      id: 'net-kc-http-https-request-packet-journey-5',
      type: 'single-choice',
      difficulty: 'advanced',
      learningObjective:
        'Distinguish clean conceptual packet walkthroughs from real-world wire captures (pcap) involving TCP segmentation, TLS record encryption, and connection reuse',
      prompt:
        'While inspecting an outbound `tcpdump` on a cloud VM with a standard `1,500-byte` MTU, you see an outgoing TCP packet reported as `length 14480` with zero ICMP fragmentation errors, and the remote peer receives everything cleanly. What explains this?',
      options: [
        {
          id: 'a',
          label: 'HTTP/2 and TLS 1.3 stream multiplexing automatically negotiates jumbo frames with internet transit routers',
          correct: false,
          explanation:
            'No upper-layer protocol can negotiate or transmit a frame larger than the underlying link MTU without NIC segmentation or IP fragmentation.',
        },
        {
          id: 'b',
          label: 'Cloud hypervisors disable Ethernet MTU checks on outbound VM traffic, letting 14 KB IPv4 packets cross unmodified',
          correct: false,
          explanation:
            'Standard `1,500 B` Ethernet switches immediately drop true physical oversize frames (`> 1,518 B`) unless Jumbo Frames are enabled end-to-end.',
        },
        {
          id: 'c',
          label: 'The `tcpdump` tool automatically aggregates contiguous TCP ACKed segments from one flight into one display line',
          correct: false,
          explanation:
            'Raw `tcpdump` prints one line per captured kernel `sk_buff`, never merging separate already-transmitted wire frames.',
        },
        {
          id: 'd',
          label: 'TCP Segmentation Offload (TSO/GSO): `libpcap` sees the kernel super-buffer before NIC splits it to MTU',
          correct: true,
          explanation:
            'Correct! Modern kernels hand multi-kilobyte buffers to the NIC via GSO/TSO to save CPU cycles; `tcpdump` hooks just above the NIC driver, seeing the pre-segmented super-buffer before the NIC slices it into standard <= 1,500 B wire frames.',
        },
      ],
    },
    {
      id: 'net-kc-http-https-request-packet-journey-6',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective:
        'Distinguish clean conceptual packet walkthroughs from real-world wire captures (pcap) involving TCP segmentation, TLS record encryption, and connection reuse',
      prompt:
        'In a Wireshark capture of a TLS 1.3 HTTPS session, why can’t an engineer decrypt the HTTP headers afterward simply by copying the server’s static RSA/ECDSA private `.key` file into Wireshark?',
      options: [
        {
          id: 'a',
          label: 'TLS 1.3 mandates ephemeral ECDHE key exchange; the static `.key` only signs the handshake and never derives session keys',
          correct: true,
          explanation:
            'Correct! Ephemeral Diffie-Hellman (ECDHE) forward secrecy guarantees that even if a server’s static certificate private key is later compromised or copied, historical `.pcap` captures cannot be decrypted unless per-session secrets were exported via `SSLKEYLOGFILE`.',
        },
        {
          id: 'b',
          label: 'Wireshark forbids loading private `.key` files into its TLS dissector and only decrypts traffic using OS kernel debug symbols',
          correct: false,
          explanation:
            'Wireshark supports decrypting legacy RSA key-exchange TLS 1.2 with a `.key` file and decrypts TLS 1.3 when supplied with an `SSLKEYLOGFILE` traffic-secret log.',
        },
        {
          id: 'c',
          label: 'Cloud reverse proxies rotate the server’s X.509 certificate private key on every TCP packet using inline hardware HSM offloading',
          correct: false,
          explanation:
            'The server’s X.509 certificate keypair remains static across connections; what changes per session are the ephemeral ECDHE key shares discarded after setup.',
        },
        {
          id: 'd',
          label: 'TLS 1.3 protects HTTP headers with one-way SHA-256 HMAC hashes rather than reversible symmetric AEAD encryption ciphers',
          correct: false,
          explanation:
            'HTTP headers are symmetrically encrypted with AEAD ciphers (AES-GCM or ChaCha20-Poly1305) so the peer can decrypt and read them.',
        },
      ],
    },
  ],
};

const httpRequestLifecycleLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '20 min',
  description:
    'Walk chronologically through all 8 stages of an end-to-end HTTP/HTTPS request — comparing cold vs. warm DNS/ARP caches, encrypted TLS 1.3 vs. cleartext HTTP, and fault attribution across DNS timeouts, expired TLS certificates, and upstream `502 Bad Gateway` errors.',
  learningObjectives: [
    'Trace every header summary (`L2`, `L3`, `L4`, `L5–L7`) and real `pcap` wire visibility note across DNS, Gateway ARP, TCP 3-way handshake, TLS 1.3, HTTP GET, Router forwarding, Server decapsulation, and HTTP Response',
    'Observe how warm DNS and ARP caches save 4 wire packets on setup, and why plaintext HTTP exposes headers/tokens on the wire',
    'Contrast which network stages execute versus halt under `dns-timeout` (stops at Stage 1), `tls-cert-expired` (TCP succeeds, aborts at Stage 4 before sending HTTP headers), and `http-502-upstream` (client-to-edge L1–L6 healthy, fails behind reverse proxy)',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'encapsulation-and-decapsulation',
      label: 'Encapsulation, Decapsulation, and Addressing Layers',
      description: 'Understand nested L2–L7 headers and router MAC/TTL rewriting.',
    },
  ],
  content: {
    simulationId: 'net-sim-http-request-lifecycle',
    parameters: [],
    instructions: [
      {
        id: 'step-compare-fault-stages',
        label: '1. Inject DNS, TLS, and HTTP 502 faults to observe exact stage cutoff',
        description:
          'Test "Injected Layer Fault" across "DNS Resolution Timeout", "TLS Certificate Expired", and "HTTP 502 Bad Gateway" while stepping to Stage 8. Notice that TLS expiration still completes DNS, ARP, and TCP first, whereas HTTP 502 completes the entire client-to-edge TLS channel cleanly!',
      },
      {
        id: 'step-compare-warm-caches-and-http',
        label: '2. Compare Cold vs. Warm DNS/ARP caches and HTTPS vs. Plaintext HTTP',
        description:
          'Toggle "Warm DNS & ARP Caches" on and step through Stages 1–2 to verify why real pcap captures often show 0 DNS/ARP frames. Briefly switch Protocol Scheme to HTTP to see cleartext exposure at Stage 5.',
      },
      {
        id: 'step-complete-healthy-https-200',
        label: '3. Complete a full healthy HTTPS (TLS 1.3) 200 OK journey to pass validation',
        description:
          'Set Protocol Scheme to "HTTPS (TLS 1.3 over TCP/443)" and Injected Layer Fault to "None (Healthy 200 OK)", then step all the way to Stage 8 (HTTP Response Journey Back to Client) to verify all prerequisites, TLS 1.3 session state, and encrypted 200 OK delivery.',
      },
    ],
    validationRules: [
      {
        id: 'prerequisites-and-tcp-ready',
        label: 'Prerequisites & transport established: hostname IP resolved, local gateway MAC resolved, and TCP socket ESTABLISHED',
        check: (state) => {
          const s = state as HttpRequestLifecycleState;
          return (
            s.resolvedServerIp !== null &&
            s.resolvedGatewayMac !== null &&
            s.tcpState === 'ESTABLISHED'
          );
        },
      },
      {
        id: 'encrypted-tls13-200-response',
        label: 'Encrypted end-to-end HTTPS lifecycle completed: TLS 1.3 session established and HTTP 200 OK delivered at Stage 8',
        check: isHealthyEncryptedResponse,
      },
      {
        id: 'accurate-outcome-attribution',
        label: 'End-to-end response state verified with zero unattributed faults',
        check: isFailureAccuratelyAttributed,
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-http-https-request-packet-journey': chronologicalPacketJourneyLesson,
    'net-conceptual-journey-vs-wire-captures': conceptualVsWireCapturesLesson,
  },
  labs: {
    'net-sim-http-request-lifecycle': httpRequestLifecycleLab,
  },
  simulations: {
    'net-sim-http-request-lifecycle': bindSimulation(
      httpRequestLifecycleSimulation,
      renderHttpRequestLifecycleState,
    ),
  },
};

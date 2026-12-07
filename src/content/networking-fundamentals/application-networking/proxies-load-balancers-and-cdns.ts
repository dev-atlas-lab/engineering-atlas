import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const reverseProxyLoadBalancerScene: SceneDefinition = {
  id: 'net-scene-reverse-proxy-l7-lb',
  type: 'topology',
  title: 'Reverse Proxy & L7 Load Balancer: TLS Termination, Path Routing & Health Failover',
  description:
    'Shows internet clients terminating TLS 1.3 at an L7 Reverse Proxy / Load Balancer inside a public DMZ, which injects X-Forwarded-For headers, routes /api/orders and /api/catalog to private backend pools, and ejects an unhealthy replica when /healthz fails.',
  nodes: [
    {
      id: 'ext-client',
      type: 'client',
      label: 'Internet Client',
      position: { x: 60, y: 180 },
      data: { SourceIP: '198.51.100.84', Protocol: 'HTTPS (TLS 1.3 / h2)' },
    },
    {
      id: 'l7-lb',
      type: 'loadbalancer',
      label: 'L7 Reverse Proxy / ALB',
      position: { x: 310, y: 180 },
      data: { TLS: 'Terminated (:443)', Headers: 'X-Forwarded-For + WAF' },
    },
    {
      id: 'orders-a',
      type: 'server',
      label: 'orders-svc-1 (10.0.2.11:8080)',
      position: { x: 600, y: 60 },
      data: { Route: '/api/orders/*', Health: '200 OK (/healthz)' },
    },
    {
      id: 'orders-b',
      type: 'server',
      label: 'orders-svc-2 (10.0.2.12:8080)',
      position: { x: 600, y: 180 },
      data: { Route: '/api/orders/*', Health: '200 OK (/healthz)' },
    },
    {
      id: 'catalog-a',
      type: 'server',
      label: 'catalog-svc-1 (10.0.3.21:8080)',
      position: { x: 600, y: 300 },
      data: { Route: '/api/catalog/*', Health: '200 OK (/healthz)' },
    },
  ],
  boundaries: [
    {
      id: 'dmz-tier',
      label: 'Public Edge Subnet (TLS Termination & WAF)',
      kind: 'network',
      nodeIds: ['l7-lb'],
    },
    {
      id: 'private-app-tier',
      label: 'Private Application Subnets (No Public IPs)',
      kind: 'trust',
      nodeIds: ['orders-a', 'orders-b', 'catalog-a'],
    },
  ],
  edges: [
    {
      id: 'client-to-lb',
      source: 'ext-client',
      target: 'l7-lb',
      edgeType: 'request',
      label: 'HTTPS :443 (SNI: api.example.com)',
      flow: 'allow',
    },
    {
      id: 'lb-to-orders-a',
      source: 'l7-lb',
      target: 'orders-a',
      edgeType: 'request',
      label: '/api/orders → 10.0.2.11',
      flow: 'allow',
    },
    {
      id: 'lb-to-orders-b',
      source: 'l7-lb',
      target: 'orders-b',
      edgeType: 'request',
      label: '/api/orders → 10.0.2.12',
      flow: 'allow',
    },
    {
      id: 'lb-to-catalog',
      source: 'l7-lb',
      target: 'catalog-a',
      edgeType: 'request',
      label: '/api/catalog → 10.0.3.21',
      flow: 'allow',
    },
  ],
  states: [
    {
      id: 'lb-overview',
      label: '1. Steady State — Single public VIP shields private backend fleet',
      description:
        'Clients connect only to the L7 Reverse Proxy / Load Balancer VIP on TCP/443. Private backend servers have no public IPs and accept traffic exclusively from the load balancer security group.',
      nodeOverrides: {
        'ext-client': { status: 'active' },
        'l7-lb': { status: 'active' },
        'orders-a': { status: 'active' },
        'orders-b': { status: 'active' },
        'catalog-a': { status: 'active' },
      },
    },
    {
      id: 'lb-path-routing',
      label: '2. L7 Inspection — TLS termination, X-Forwarded-For & URL path routing',
      description:
        'Because an L7 load balancer terminates TLS and parses HTTP/2 frames, it appends X-Forwarded-For: 198.51.100.84 and X-Forwarded-Proto: https, sending /api/orders/* to the Orders pool and /api/catalog/* to the Catalog pool over separate backend TCP sockets.',
      nodeOverrides: {
        'ext-client': { status: 'active' },
        'l7-lb': { status: 'active', data: { TLS: 'Decrypted HTTP/2', Headers: 'XFF: 198.51.100.84' } },
        'orders-a': { status: 'active' },
        'catalog-a': { status: 'active' },
      },
      edgeOverrides: {
        'client-to-lb': { animated: true, flow: 'allow' },
        'lb-to-orders-a': { animated: true, flow: 'allow' },
        'lb-to-catalog': { animated: true, flow: 'allow' },
      },
    },
    {
      id: 'lb-health-failover',
      label: '3. Active Health Check Failure — Ejecting degraded replica automatically',
      description:
        'orders-svc-2 returns 503 on GET /healthz (or times out). The load balancer marks 10.0.2.12 unhealthy, blocks new requests to it, and shifts 100% of /api/orders/* traffic to healthy orders-svc-1 with zero DNS TTL wait!',
      nodeOverrides: {
        'ext-client': { status: 'active' },
        'l7-lb': { status: 'active', data: { TLS: 'Terminated (:443)', Headers: 'Pool: 1/2 Healthy' } },
        'orders-a': { status: 'active', data: { Route: '/api/orders/* (100%)', Health: '200 OK (/healthz)' } },
        'orders-b': { status: 'error', data: { Route: 'Ejected from Pool', Health: '503 Unhealthy!' } },
        'catalog-a': { status: 'active' },
      },
      edgeOverrides: {
        'client-to-lb': { animated: true, flow: 'allow' },
        'lb-to-orders-a': { animated: true, flow: 'allow', label: '100% of /api/orders' },
        'lb-to-orders-b': { animated: false, flow: 'blocked', label: 'Blocked (Failed /healthz)' },
      },
    },
  ],
};

const urlEndToEndJourneyScene: SceneDefinition = {
  id: 'net-scene-url-end-to-end-synthesis',
  type: 'sequence',
  title: 'End-to-End Synthesis: Entering https://app.example.com/dashboard Into a Browser',
  description:
    'Synthesizes DNS resolution, local ARP + NAT routing, Anycast CDN TCP + TLS 1.3 termination, immutable static Edge Cache HITs, and Origin L7 Load Balancer pass-through for dynamic API data.',
  nodes: [
    {
      id: 'user-browser',
      type: 'client',
      label: 'Browser + OS Stack (192.168.1.25)',
      position: { x: 0, y: 0 },
      data: { Gateway: '192.168.1.1 (PAT)', Ephemeral: ':54321' },
    },
    {
      id: 'dns-hierarchy',
      type: 'network',
      label: 'Recursive & Authoritative DNS',
      position: { x: 0, y: 0 },
      data: { Transport: 'UDP/53 (+ TCP/53)', Answer: 'Anycast Edge IP' },
    },
    {
      id: 'cdn-pop',
      type: 'gateway',
      label: 'Nearest Anycast CDN Edge PoP',
      position: { x: 0, y: 0 },
      data: { VIP: '198.51.100.10:443', RTT: '12 ms from User' },
    },
    {
      id: 'origin-lb-app',
      type: 'loadbalancer',
      label: 'Cloud L7 LB + Origin App Fleet',
      position: { x: 0, y: 0 },
      data: { Region: 'us-east-1 Private VPC', Backbone: 'Warm mTLS/TLS Pool' },
    },
  ],
  edges: [
    {
      id: 'url-1',
      source: 'user-browser',
      target: 'dns-hierarchy',
      edgeType: 'request',
      label: '1. DNS Lookup app.example.com → 198.51.100.10 (TTL 300s)',
      flow: 'allow',
    },
    {
      id: 'url-2',
      source: 'user-browser',
      target: 'cdn-pop',
      edgeType: 'network',
      label: '2. ARP + NAT → TCP Handshake + 1-RTT TLS 1.3 (SNI, ALPN=h2)',
      flow: 'allow',
    },
    {
      id: 'url-3',
      source: 'user-browser',
      target: 'cdn-pop',
      edgeType: 'data',
      label: '3. GET /assets/app.8f3a.js → CDN Edge Cache HIT (12 ms)',
      flow: 'allow',
    },
    {
      id: 'url-4',
      source: 'cdn-pop',
      target: 'origin-lb-app',
      edgeType: 'request',
      label: '4. Cache MISS GET /api/me → Warm Origin TLS + L7 LB (XFF)',
      flow: 'allow',
    },
    {
      id: 'url-5',
      source: 'cdn-pop',
      target: 'user-browser',
      edgeType: 'response',
      label: '5. 200 OK Dynamic JSON (Cache-Control: private, no-store)',
      flow: 'allow',
    },
  ],
  // Sequence invariant: states.length (6) === edges.length (5) + 1
  states: [
    {
      id: 'url-init',
      label: 'Keystroke to Enter — Connecting Categories 1 through 6 into one story',
      description:
        'Pressing Enter on https://app.example.com/dashboard triggers a tightly choreographed cascade across URL parsing, HSTS, DNS, Ethernet/ARP, IP/NAT routing, TCP, TLS 1.3 PKI, Anycast CDN caching, and L7 origin load balancing.',
    },
    {
      id: 'url-s1',
      label: '1. HSTS Check & DNS Resolution → Nearest Anycast Edge IP',
      description:
        'Browser checks HSTS preload, verifies OS stub cache, resolves Default Gateway MAC via ARP if cold, and queries the Recursive Resolver (UDP/53, retrying TCP/53 if TC=1) to obtain Anycast CDN IP 198.51.100.10.',
      nodeOverrides: { 'user-browser': { status: 'active' }, 'dns-hierarchy': { status: 'active' } },
      edgeOverrides: { 'url-1': { animated: true, flow: 'allow' } },
    },
    {
      id: 'url-s2',
      label: '2. PAT Translation, BGP Anycast Routing, TCP & 1-RTT TLS 1.3',
      description:
        'OS allocates ephemeral socket 192.168.1.25:54321; home router translates via PAT; BGP routes SYN to a nearby 12 ms CDN PoP! TCP 3-way handshake + TLS 1.3 handshake (SNI=app.example.com, ALPN=h2, X.509 SAN check) finish locally at the edge.',
      nodeOverrides: { 'user-browser': { status: 'active' }, 'cdn-pop': { status: 'active' } },
      edgeOverrides: { 'url-2': { animated: true, flow: 'allow' } },
    },
    {
      id: 'url-s3',
      label: '3. Static Asset Multiplexing — Instant CDN Edge Cache HIT',
      description:
        'Browser sends multiplexed HTTP/2 GET frames. Fingerprinted static bundles (/assets/app.8f3a.js with Cache-Control: public, max-age=31536000, immutable) return straight from Edge RAM/NVMe in ~12 ms without touching your cloud origin!',
      nodeOverrides: {
        'user-browser': { status: 'active' },
        'cdn-pop': { status: 'active', data: { VIP: '198.51.100.10:443', RTT: 'X-Cache: HIT (12 ms)' } },
      },
      edgeOverrides: { 'url-3': { animated: true, flow: 'allow' } },
    },
    {
      id: 'url-s4',
      label: '4. Personalized API Call — CDN Pass-Through to Cloud L7 Load Balancer',
      description:
        'GET /api/me carries Authorization credentials and cannot be shared in public cache. The CDN reuses a pre-warmed TLS connection over private fiber to the Cloud L7 Load Balancer, which enforces WAF, sets X-Forwarded-For, and picks a healthy backend Pod/VM.',
      nodeOverrides: { 'cdn-pop': { status: 'active' }, 'origin-lb-app': { status: 'active' } },
      edgeOverrides: { 'url-4': { animated: true, flow: 'allow' } },
    },
    {
      id: 'url-s5',
      label: '5. Cache-Safe Origin Response & Browser Critical Rendering Path',
      description:
        'Origin returns 200 OK with Cache-Control: private, no-store so the CDN never leaks User A’s JSON to User B. Browser parses HTML into DOM, CSS into CSSOM, executes JS, and paints pixels!',
      nodeOverrides: {
        'cdn-pop': { status: 'active', data: { VIP: '198.51.100.10:443', RTT: 'Bypass Shared Cache' } },
        'user-browser': { status: 'active', data: { Gateway: 'DOM + CSSOM Ready', Ephemeral: '200 OK Painted' } },
      },
      edgeOverrides: { 'url-5': { animated: true, flow: 'allow' } },
    },
  ],
};

const proxiesAndLoadBalancersLesson: LessonBody = {
  learningObjectives: [
    'Distinguish client-side **Forward Proxies** (egress policy, `HTTP CONNECT` `:443` tunneling) from server-side **Reverse Proxies** (TLS termination, WAF, compression, `X-Forwarded-For`)',
    'Explain why backends see the proxy’s private IP at Layer 3/4 and how to safely consume `X-Forwarded-For` / `PROXY protocol` without IP-spoofing vulnerabilities',
    'Compare **Layer 4** (`TCP`/`UDP` 5-tuple) vs. **Layer 7** (`HTTP`/`TLS`-terminating) load balancers, including why `HTTP/2` + `gRPC` multiplexing breaks naive L4 balancing',
    'Design resilient **Active** (`/healthz`) and **Passive** (outlier ejection) health checks alongside graceful **Connection Draining**',
  ],
  analogy:
    'A **Forward Proxy** is your company’s outbound mailroom clerk who checks employee ID badges before mailing packages out to external vendors so vendors only see the company headquarters return address. A **Reverse Proxy / Load Balancer** is the vendor’s inbound reception desk: customers only know one public street address, while the receptionist checks security, opens outer TLS envelopes, stamps the visitor’s original IP on a routing slip (`X-Forwarded-For`), and dispatches each request to whichever healthy specialist behind the scenes has the shortest queue.',
  visualization: reverseProxyLoadBalancerScene,
  sections: [
    {
      heading: 'Forward Proxy vs. Reverse Proxy: Who Does the Proxy Represent?',
      blocks: [
        {
          type: 'paragraph',
          text: 'A **proxy** is an intermediary network component that terminates or relays connections between two parties. Beginners often confuse **forward** and **reverse** proxies because the exact same software binary (`Envoy`, `NGINX`, `HAProxy`) can act as either! The architectural distinction comes down to **which side of the connection owns and configures the proxy**:',
        },
        {
          type: 'comparisonTable',
          headers: ['Dimension', 'Forward Proxy (Client-Side / Egress)', 'Reverse Proxy (Server-Side / Ingress)'],
          rows: [
            [
              '**Sits In Front Of**',
              '**Clients** (corporate laptops, private-subnet VMs/Pods calling third-party SaaS APIs)',
              '**Origin Servers** (microservices, web backends, API clusters inside private subnets)',
            ],
            [
              '**Who Knows It Exists?**',
              'Client explicitly configures `HTTPS_PROXY=http://proxy.corp:3128` (or transparent VPC egress routing); **destination server sees only the proxy’s egress IP**.',
              'Server team places DNS `A`/`AAAA` records on the reverse proxy’s public VIP; **internet clients have no idea how many backend servers sit behind it**.',
            ],
            [
              '**How HTTPS Works**',
              'Client sends `CONNECT api.stripe.com:443 HTTP/1.1`; forward proxy opens a raw TCP tunnel to `:443` and relays opaque TLS 1.3 ciphertext end-to-end (unless enterprise MITM inspection is installed).',
              '**TLS Termination** (decrypts TLS 1.3 at the edge using your domain’s X.509 cert, inspects HTTP, forwards over private HTTP or re-encrypted mTLS) or **TLS Passthrough**.',
            ],
            [
              '**Primary Engineering Jobs**',
              'Domain egress allowlisting (`*.npmjs.org`, `*.github.com`), Data Loss Prevention (DLP), centralized egress audit logs, artifact caching (`Squid`, AWS Network Firewall / Envoy egress).',
              'Single public VIP, TLS offload, L7 path/host routing, WAF & rate limiting (`429`), `gzip`/`Brotli` compression, static file serving (`NGINX`, `Envoy`, `Traefik`, Cloud ALB).',
            ],
          ],
        },
      ],
    },
    {
      heading: 'Preserving Client Identity: `X-Forwarded-For` and Spoofing Defense',
      blocks: [
        {
          type: 'paragraph',
          text: 'When a Reverse Proxy or Layer 7 Load Balancer terminates a client’s TCP connection (`Client 198.51.100.84:54321 → Proxy 203.0.113.50:443`) and opens a **second, independent TCP connection** to your backend (`Proxy 10.0.1.15:41900 → Backend 10.0.2.11:8080`), look at what `socket.remoteAddress` reports inside your Node.js, Go, or Python server: **`10.0.1.15` — the internal IP of the proxy, NOT the user!**',
        },
        {
          type: 'list',
          items: [
            '**`X-Forwarded-For` (`XFF`) & `Forwarded` (RFC 7239):** Each L7 proxy appends the immediate peer IP it observed onto a comma-separated list: `X-Forwarded-For: 198.51.100.84, 203.0.113.10` (client first, followed by intermediate CDN/proxy hops).',
            '**`X-Forwarded-Proto` & `X-Forwarded-Host`:** Tell the backend that the user originally connected via `https` on `app.example.com` even if the final internal hop between proxy and container ran over plaintext `http://10.0.2.11:8080` — preventing broken `http://` redirect loops and missing `Secure` cookies!',
            '**`PROXY protocol` (HAProxy v1/v2) for Layer 4:** When a Layer 4 TCP proxy cannot edit encrypted HTTP headers, `PROXY protocol` prepends a tiny metadata header right after TCP `SYN-ACK` carrying the original client 5-tuple.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Developer Perspective: **Security vulnerability alert!** Never blindly parse the leftmost IP of `X-Forwarded-For` for IP allowlisting or rate limiting unless your reverse proxy is configured with your exact `trusted_proxies` CIDRs! If an attacker sends a curl request containing a fake header `X-Forwarded-For: 127.0.0.1`, a properly configured proxy appends the attacker’s real IP to the right (`127.0.0.1, 198.51.100.99`) — your app framework (`trust proxy` in Express, `ForwardedHeadersMiddleware` in ASP.NET, `real_ip_recursive` in NGINX) must walk **right-to-left** skipping only known proxy CIDRs!',
        },
      ],
    },
    {
      heading: 'Layer 4 vs. Layer 7 Load Balancers (and the `HTTP/2` `gRPC` Trap)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Cloud platforms offer two fundamentally different families of load balancers mapped to the OSI/TCP-IP stack — **Layer 4 (Transport)** and **Layer 7 (Application)** — with major performance and traffic-distribution trade-offs:',
        },
        {
          type: 'comparisonTable',
          headers: ['Capability', 'Layer 4 Load Balancer (AWS NLB, Azure SLB, IPVS)', 'Layer 7 Load Balancer (AWS ALB, Azure AppGW, Envoy)'],
          rows: [
            [
              '**What It Sees**',
              'Only L3/L4 packet headers: `Protocol (TCP/UDP)`, `Src IP`, `Src Port`, `Dst IP`, `Dst Port`. **Blind to URLs, headers, cookies, and encrypted payloads.**',
              'Terminates TCP + TLS 1.3, reassembles byte streams, and parses full `HTTP/1.1`, `HTTP/2`, `gRPC`, and `WebSocket` messages.',
            ],
            [
              '**TCP / TLS Behavior**',
              'Forwards packets/flows for the same 5-tuple to one backend (via stateful DNAT or Direct Server Return). Supports **end-to-end TLS passthrough** directly to backend Pods/VMs.',
              'Maintains **two separate TCP connections**: `Client ↔ LB` (TLS) and `LB ↔ Backend` (pooled keep-alive HTTP or mTLS). Absorbs slow-client (`Slowloris`) attacks at the edge.',
            ],
            [
              '**Routing Granularity**',
              '**Connection-level** only (e.g., port `:443` or `:5432` TCP, `:53`/`:51820` UDP).',
              '**Request-level**: route `/api/*` → Go service, `/graphql` → Node service, `Host: admin.*` → Admin pool, canary `10%` weight by header.',
            ],
            [
              '**Latency & Throughput**',
              'Millions of packets/sec at microsecond overhead (ideal for databases, gaming UDP, MQTT, high-throughput TCP).',
              'Higher CPU/RAM per request (TLS crypto + HTTP parsing), typically sub-millisecond to ~2 ms added latency.',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: **Watch out for the `HTTP/2` & `gRPC` + Layer 4 Load Balancer trap!** When Service A talks to Service B over `gRPC` (`HTTP/2`), Service A opens **1 single long-lived TCP connection** and multiplexes 10,000 RPCs per second inside it. Because a **Layer 4** load balancer (including standard Kubernetes `ClusterIP` `iptables`!) balances *per TCP connection*, **100% of those 10,000 RPCs hit 1 single replica of Service B while the other 9 replicas sit at 0% CPU!** Fixing `gRPC` load balancing requires an **L7 proxy** (`Envoy` / service mesh / ALB with gRPC target group) or client-side DNS round-robin (`headless Service`).',
        },
      ],
    },
    {
      heading: 'Routing Algorithms, Active vs. Passive Health Checks & Connection Draining',
      blocks: [
        {
          type: 'list',
          items: [
            '**Routing Algorithms:** **Round Robin** cycles evenly when requests have uniform cost; **Least Connections / Peak EWMA (Least Outstanding Requests)** prevents pile-ups when some API calls take `5 ms` and others take `2,000 ms` (vastly superior for LLM/search/report endpoints!); **Consistent Hashing** maps a tenant ID or cache key onto the same stateful shard with minimal reshuffling when nodes scale.',
            '**Active Health Checks:** The load balancer probes every backend on a timer (e.g., `GET /healthz` every `5s`, unhealthy after `2` consecutive failures). **Golden rule:** `/healthz` readiness checks should verify local process readiness and critical local warmup, *not* run heavy cascading queries across five optional downstream microservices — otherwise one transient hiccup causes the LB to mark **every** replica unhealthy (`503` total blackout)!',
            '**Passive Health Checks (Outlier Detection) & Connection Draining:** Passive checks monitor *real* live traffic and immediately eject a node returning consecutive `502`/`503` errors between 5-second active probes. During rolling deploys, **Connection Draining (Deregistration Delay)** stops sending *new* requests to a terminating instance while giving in-flight requests `15–60s` to finish cleanly before `SIGTERM` shutdown.',
          ],
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-proxies-load-balancers-and-cdns-1',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Diagnose why Layer 4 connection-level load balancing pins multiplexed HTTP/2 / gRPC traffic to a single replica',
      prompt:
        'An Order Service sends `5,000 gRPC requests/sec` over `HTTP/2` through a Layer 4 TCP Load Balancer to a 5-instance Inventory Service pool. During load testing, `inventory-1` hits `100% CPU` and drops requests while `inventory-2` through `inventory-5` sit at `1% CPU` despite passing TCP health checks. Why?',
      options: [
        {
          id: 'opt-l4-connection-stickiness-h2',
          label: '`gRPC` multiplexes thousands of concurrent RPC streams inside a single persistent TCP connection, and a Layer 4 load balancer only makes a routing decision once per TCP 5-tuple (`SYN`), pinning the entire connection to `inventory-1` — requiring an L7 HTTP/2-aware load balancer or client-side connection pooling across endpoints',
          correct: true,
          explanation:
            'Layer 4 load balancers forward all packets belonging to an established TCP 5-tuple to the same backend so TCP state stays coherent; only an L7 proxy decrypts/parses HTTP/2 frames to distribute individual streams across multiple backends.',
        },
        {
          id: 'opt-grpc-uses-udp-broadcast',
          label: '`gRPC` uses Layer 2 ARP broadcast frames that always pick the lowest MAC address',
          correct: false,
          explanation:
            'Standard `gRPC` runs over `HTTP/2` over unicast `TCP` (or QUIC in experimental setups), not L2 broadcasts.',
        },
        {
          id: 'opt-l4-strips-tls-certificates',
          label: 'Layer 4 load balancers terminate TLS and strip `X-Forwarded-For`, forcing all requests onto port `80`',
          correct: false,
          explanation:
            'Layer 4 load balancers do NOT parse HTTP headers or inject `X-Forwarded-For`; they forward transport segments.',
        },
        {
          id: 'opt-round-robin-broken-odd-numbers',
          label: 'Round-robin algorithms mathematically fail whenever backend pool size is an odd number (`5`)',
          correct: false,
          explanation:
            'Round robin works for any pool size `N ≥ 1`; the issue is that only one TCP connection was opened.',
        },
      ],
    },
    {
      id: 'net-kc-proxies-load-balancers-and-cdns-2',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective: 'Distinguish forward vs. reverse proxies and apply X-Forwarded-For spoofing defenses',
      prompt:
        'Your backend sits in a private subnet behind a cloud L7 Application Load Balancer (`10.0.1.0/24`). You implement per-IP login rate limiting by reading the **first (leftmost)** IP address in the `X-Forwarded-For` header without checking proxy trust settings. How can an attacker trivially bypass your rate limiter on every single login attempt?',
      options: [
        {
          id: 'opt-spoofed-leftmost-xff',
          label: 'The attacker sends a different forged `X-Forwarded-For: <random-ip>` header on each request; the ALB appends the attacker’s true IP to the **end** (`<random-ip>, <real-attacker-ip>`), so naively trusting the leftmost entry treats every request as a brand-new client IP',
          correct: true,
          explanation:
            'Compliant reverse proxies append the peer socket IP they actually observed to the right of any pre-existing `X-Forwarded-For` header (unless configured to strip untrusted incoming headers at the outer edge). Applications must parse from the right across trusted proxy CIDRs only!',
        },
        {
          id: 'opt-forward-proxy-rewrites-tls',
          label: 'Any attacker can force your ALB to switch into Forward Proxy `CONNECT` mode by sending port `80`',
          correct: false,
          explanation:
            'Reverse proxies/ALBs reject arbitrary outbound `HTTP CONNECT` requests and only forward to their configured backend target groups.',
        },
        {
          id: 'opt-arp-spoof-across-internet',
          label: 'The attacker sends gratuitous ARP replies across the public internet to overwrite the ALB’s MAC table',
          correct: false,
          explanation:
            'ARP is strictly Layer 2 link-local and never crosses Layer 3 internet routers.',
        },
        {
          id: 'opt-tcp-seq-number-spoof',
          label: 'The attacker sets `TTL = 0` in the IPv4 header so the ALB skips rate limiting',
          correct: false,
          explanation:
            'Any packet whose IPv4 `TTL` reaches `0` is immediately dropped by the first router with ICMP `Time Exceeded`.',
        },
      ],
    },
  ],
};

const cdnsAndUrlSynthesisLesson: LessonBody = {
  learningObjectives: [
    'Explain how **Edge CDNs** use **BGP Anycast** and Geo-DNS to terminate TCP + TLS 1.3 at nearby Points of Presence (PoPs) and shield origins',
    'Configure HTTP caching directives (`Cache-Control: public, max-age, immutable`, `ETag` `304`, and `private, no-store`) to maximize hit ratios without leaking authenticated data',
    'Synthesize every networking layer (URL/HSTS → DNS → Ethernet/ARP → IP/NAT/BGP → TCP → TLS 1.3 PKI → CDN Edge → L7 Load Balancer → Origin) to answer the classic systems interview & architecture question: *"What happens when you enter a domain into a browser?"*',
  ],
  analogy:
    'Without a **CDN**, ordering a bottle of water in Tokyo from a company headquartered in Virginia means waiting for a cargo plane to fly 22,000 km round-trip for every single sip. An **Anycast Edge CDN** stocks identical sealed crates in 300 neighborhood convenience stores (`PoPs`) worldwide: your Tokyo handshake and static assets finish 8 km down the street in `10 ms`, and even custom dynamic orders ride the store’s express bullet-train uplink (`Origin Shield` + warm TLS pool) instead of opening cold transoceanic connections.',
  visualization: urlEndToEndJourneyScene,
  sections: [
    {
      heading: 'How Edge CDNs Beat Speed-of-Light Latency: Anycast, PoPs & Origin Shielding',
      blocks: [
        {
          type: 'paragraph',
          text: 'Light inside optical fiber travels at roughly `200,000 km/s` (`~5 µs/km`). Including router queuing and meandering submarine cables, a single round trip (`1 RTT`) between Sydney and `us-east-1` (Virginia) takes **`~190–220 ms`**. Without an edge tier, a cold HTTPS connection (`1 RTT` TCP handshake + `1 RTT` TLS 1.3 handshake + `1 RTT` HTTP request) burns **`> 600 ms`** before the user’s browser even parses the `<head>` tag!',
        },
        {
          type: 'list',
          items: [
            '**BGP Anycast & Geo-DNS Steering:** Global **CDNs (Content Delivery Networks)** like Cloudflare, AWS CloudFront, Fastly, and Azure Front Door deploy servers in **300+ Points of Presence (PoPs)** inside major internet exchange points (IXPs). With **Anycast**, dozens of PoPs advertise the *exact same IPv4/IPv6 prefix* into global BGP, so ISP routers naturally deliver a Sydney user’s TCP `SYN` to the Sydney PoP (`~10 ms` away) and a Frankfurt user’s `SYN` to Frankfurt!',
            '**Edge TCP + TLS 1.3 Termination:** Because TCP `SYN → SYN-ACK` and TLS 1.3 `ClientHello → ServerHello` terminate `10 ms` from the user, connection setup finishes in `~20 ms` instead of `400 ms` — AND volumetric Layer 3/4 `SYN` floods are absorbed across terabits of distributed edge capacity before touching your cloud VPC.',
            '**Cache Hit vs. Cache Miss & Origin Shield:** On a **Cache Hit** (`X-Cache: Hit` / `CF-Cache-Status: HIT`), the PoP serves the bytes immediately from RAM/NVMe with **zero load on your origin**. On a **Cache Miss**, an optional regional **Origin Shield** collapses 300 PoP misses for a viral video/release into **1 single upstream fetch** over a pre-warmed, persistent TLS/HTTP2 connection to your origin load balancer.',
          ],
        },
        {
          type: 'comparisonTable',
          headers: ['Asset Category', 'Recommended `Cache-Control` Header', 'CDN & Browser Behavior'],
          rows: [
            [
              'Content-Hashed Bundles (`/assets/app.8f3a1c.js`, `.woff2`)',
              '`public, max-age=31536000, immutable`',
              'Cached at CDN PoPs and browser disk for **1 year** without revalidation (`0 ms` repeat visits). New deploys emit a new filename hash (`app.91b04e.js`), avoiding global cache purge races!',
            ],
            [
              'Un-hashed Entrypoint (`index.html`, public docs)',
              '`public, max-age=0, s-maxage=60, stale-while-revalidate=300` + `ETag`',
              'Browsers revalidate via lightweight `If-None-Match` (`304 Not Modified`), while CDN PoPs absorb traffic spikes for `60s` (`s-maxage` overrides `max-age` specifically for shared CDNs!).',
            ],
            [
              'Authenticated / User-Specific API (`/api/me`, `/checkout`)',
              '**`private, no-store`**',
              '**Strictly forbids shared CDN caching!** Prevents catastrophic data-leak incidents where User A’s profile/session JSON gets cached at an edge PoP and served to User B.',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer Perspective: One of the most severe cloud security incidents in real-world postmortems is **Web Cache Deception / Misconfigured CDN Caching** — e.g., creating a CDN path rule caching `/*` regardless of headers while an API endpoint omits `Cache-Control: private, no-store`. Always default `/api/*` behaviors at the CDN to **Caching Disabled** (or strictly respect origin `Cache-Control` + cache keys), and use content-hashed filenames for static assets.',
        },
      ],
    },
    {
      heading: 'Complete Synthesis: What Happens When You Enter `https://app.example.com/dashboard` Into a Browser?',
      blocks: [
        {
          type: 'paragraph',
          text: 'You now own every foundational piece of modern computer networking! Let’s trace the complete, end-to-end engineering lifecycle from the moment you press **Enter** on `https://app.example.com/dashboard` on a laptop (`192.168.1.25/24`, gateway `192.168.1.1`) to rendered pixels:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Step 1 — URL Parsing & HSTS Check (Application / Browser):** The browser parses scheme (`https`), host (`app.example.com`), port (`443` implied), and path (`/dashboard`). Even if you typed bare `app.example.com`, the browser checks its **HSTS (`Strict-Transport-Security`)** preload/cache list and upgrades internally to `https://` before sending a single cleartext byte.',
            '**Step 2 — Multi-Tier DNS Resolution (`Layer 7` over `UDP/53` or `TCP/53` / `DoH`):** Browser checks its in-memory DNS cache → OS stub resolver checks `/etc/hosts` and local cache (`systemd-resolved` / `mDNSResponder` / Windows DNS Client). On a cold miss, the OS builds a `UDP/53` recursive query (`RD=1`).',
            '**Step 3 — Local Subnet Mask Math, ARP & Home Router PAT (`Layer 2` & `Layer 3`):** To reach recursive resolver `1.1.1.1`, the OS bitwise-ANDs `192.168.1.25 & 255.255.255.0` vs. `1.1.1.1 & 255.255.255.0` → **remote subnet!** It looks up Default Gateway `192.168.1.1` in its **ARP table** (broadcasting an `ARP Who-has 192.168.1.1` frame across Wi-Fi/Ethernet if empty), wraps the IP packet in an Ethernet/802.11 frame addressed to the router’s MAC, and transmits. The home router strips L2, rewrites `192.168.1.25:<ephemeral> → <Public_WAN_IP>:<mapped_port>` (**PAT / SNAT**), decrements `TTL`, and forwards onto the ISP.',
            '**Step 4 — Recursive DNS Walk (`Root → .com TLD → Authoritative`):** If `1.1.1.1` also has a cold cache for `app.example.com`, it walks `.` Root → `.com` TLD → `example.com` Authoritative NS (retrying over `TCP/53` if `TC=1` truncation occurs), follows any `CNAME` (`app.example.com` → `edge.cdn-net.example`), caches each `TTL`, and returns Anycast CDN Edge IP **`198.51.100.10`** (`TTL = 300s`).',
            '**Step 5 — Ephemeral Socket & TCP 3-Way Handshake (`Layer 4` + BGP Anycast):** Your OS kernel allocates an unused ephemeral client port (`54321`) forming 5-tuple `(TCP, 192.168.1.25, 54321, 198.51.100.10, 443)` and sends `TCP SYN` (advertising `MSS = 1460`, Window Scale, SACK). Every ISP router along the BGP path strips and rewrites **Layer 2 MAC addresses hop-by-hop** while keeping **Layer 3 IP endpoints** (post-NAT) intact, delivering `SYN` to the nearest Anycast CDN Edge PoP `12 ms` away (`SYN → SYN-ACK → ACK`). (Or, if `HTTP/3` was advertised previously via `Alt-Svc` / DNS `HTTPS`, initiates a `QUIC` handshake on `UDP/443`!)',
            '**Step 6 — 1-RTT TLS 1.3 Handshake & X.509 PKI Verification (`Security Layer`):** Browser sends `ClientHello` with **`SNI = app.example.com`**, **`ALPN = h2, http/1.1`**, and an ephemeral `X25519` `key_share`. The CDN PoP selects `app.example.com`’s certificate, returns `ServerHello` + encrypted `{Certificate, CertificateVerify, Finished}`, and your browser verifies `Root CA → Intermediate CA → Leaf` signatures, `SAN` match, and `NotAfter` expiry before deriving forward-secret `AES-GCM` / `ChaCha20-Poly1305` session keys.',
            '**Step 7 — Multiplexed HTTP/2 Requests, CDN Edge Cache vs. Origin L7 Load Balancer:** Browser sends `GET /dashboard` over stream #1. Static JS/CSS/font sub-resources (`app.8f3a1c.js`) hit the **CDN Edge Cache** (`12 ms`). Uncached dynamic requests (`/api/me`) traverse the CDN’s warm TLS backbone to your cloud VPC’s **Layer 7 Reverse Proxy / Load Balancer**, pass **Security Group + WAF** inspection, receive `X-Forwarded-For`, route to a healthy backend container/VM (`200 OK` on `/healthz`), query databases over private subnets, and stream `200 OK` back so the browser constructs the DOM/CSSOM and renders the dashboard!',
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Developer & SRE Superpower: Every single production outage you will ever debug lives inside one concrete step of that 7-step chain! `NXDOMAIN` / stale IP? **Step 2/4 (DNS).** `No route to host` / wrong subnet mask? **Step 3 (L2/L3).** `SYN` timeout vs. `Connection refused` (`RST`)? **Step 5 (Firewall drop vs. dead listener).** `unable to verify first certificate` / `CERT_DATE_INVALID`? **Step 6 (TLS PKI).** `502`/`503`/`504` or stale UI bundle? **Step 7 (L7 LB / CDN Cache-Control).** Isolate the step, and half the mystery disappears immediately.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-proxies-load-balancers-and-cdns-3',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective: 'Apply Cache-Control directives safely across fingerprinted static assets and authenticated API responses',
      prompt:
        'Which `Cache-Control` strategy correctly pairs ultra-fast global CDN caching for build-hashed frontend bundles (`/assets/main.4b91e2.js`) with zero shared-cache leakage for authenticated user endpoints (`/api/account`)?',
      options: [
        {
          id: 'opt-immutable-static-nostore-auth',
          label: 'Serve `/assets/main.4b91e2.js` with `Cache-Control: public, max-age=31536000, immutable` (relying on new filename hashes on deploy) and serve `/api/account` with `Cache-Control: private, no-store` (plus CDN caching disabled on `/api/*`)',
          correct: true,
          explanation:
            'Content-hashed filenames allow safe 1-year `immutable` caching at both browser and CDN PoPs, while `private, no-store` prevents shared CDN caches and disk caches from storing sensitive per-user responses.',
        },
        {
          id: 'opt-public-immutable-everything',
          label: 'Serve both `/assets/main.4b91e2.js` and `/api/account` with `Cache-Control: public, max-age=86400, immutable` to reduce database CPU',
          correct: false,
          explanation:
            'Marking `/api/account` `public` causes CDN PoPs to cache the first user’s private account payload and serve it to subsequent users!',
        },
        {
          id: 'opt-nostore-everything',
          label: 'Serve every JS, CSS, image, and API response with `Cache-Control: no-store` so the CDN never stores anything',
          correct: false,
          explanation:
            'Disabling caching on static bundles defeats the primary latency and origin-offload benefits of a CDN, forcing every user page load to fetch megabytes from the origin.',
        },
        {
          id: 'opt-dns-ttl-replaces-http-cache',
          label: 'Omit `Cache-Control` headers altogether because DNS `TTL` controls how long CDNs cache HTML and JSON bodies',
          correct: false,
          explanation:
            'DNS `TTL` only governs how long resolvers cache `hostname → IP` mappings; HTTP object caching at browsers and CDNs is governed by HTTP `Cache-Control` / `Expires` / `ETag` headers.',
        },
      ],
    },
    {
      id: 'net-kc-proxies-load-balancers-and-cdns-4',
      type: 'scenario',
      difficulty: 'advanced',
      learningObjective: 'Trace Layer 2 MAC rewriting vs. Layer 3 IP preservation and TLS SNI across an end-to-end browser HTTPS request',
      prompt:
        'When your laptop (`192.168.1.25`, MAC `aa:bb:cc:11:22:33`) sends the initial `TCP SYN` and `TLS 1.3 ClientHello` for `https://app.example.com` through your home NAT router (`192.168.1.1` / public WAN `198.51.100.84`) across 9 ISP routers to a CDN Edge PoP (`203.0.113.10:443`), which values actually arrive at the CDN Edge PoP?',
      options: [
        {
          id: 'opt-hop-mac-nat-ip-sni',
          label: 'Source MAC is the **last-hop IXP/ISP router’s MAC** (rewritten at every L3 hop), Source IP is your **home router’s public WAN IP `198.51.100.84`** (rewritten once by home PAT), Destination IP is **`203.0.113.10`**, and `ClientHello` carries **`SNI = app.example.com`**',
          correct: true,
          explanation:
            'Layer 2 Ethernet MAC headers are link-local and replaced at every router hop; home PAT translates RFC 1918 `192.168.1.25` to the public WAN IP; Destination IP stays `203.0.113.10`; and TLS `SNI` identifies `app.example.com`.',
        },
        {
          id: 'opt-laptop-mac-preserved-end-to-end',
          label: 'Your laptop’s Wi-Fi MAC `aa:bb:cc:11:22:33` and private IP `192.168.1.25` arrive unchanged inside the Ethernet frame at the CDN Edge PoP',
          correct: false,
          explanation:
            'Neither Layer 2 MAC addresses nor unroutable RFC 1918 private IPv4 addresses (`192.168.0.0/16`) traverse public internet routers.',
        },
        {
          id: 'opt-origin-private-ip-in-syn',
          label: 'Destination IP in the laptop’s `TCP SYN` is already the private `10.0.2.11` IP of the backend container behind the cloud load balancer',
          correct: false,
          explanation:
            'Clients only resolve and connect to the public CDN VIP (`203.0.113.10`); internal origin and `10.x` backend IPs are completely hidden behind the CDN and L7 Reverse Proxy.',
        },
        {
          id: 'opt-dns-resolver-terminates-tls',
          label: 'The TLS 1.3 handshake for `app.example.com` terminates on recursive DNS server `1.1.1.1:53` before DNS forwards decrypted HTML to the browser',
          correct: false,
          explanation:
            'Recursive DNS only returns the IP address (`203.0.113.10`); your browser then opens TCP + TLS 1.3 directly to `203.0.113.10:443`!',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-proxies-load-balancers-and-cdns': proxiesAndLoadBalancersLesson,
    'net-cdns-and-what-happens-when-you-type-a-url': cdnsAndUrlSynthesisLesson,
  },
  labs: {},
  simulations: {},
};

import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const httpAndWebSocketScene: SceneDefinition = {
  id: 'net-scene-http-and-websocket-upgrade',
  type: 'sequence',
  title: 'HTTP Stateless Request/Response vs. HTTP 101 WebSocket Full-Duplex Upgrade',
  description:
    'Contrasts a standard stateless HTTP request/response cycle with an HTTP/1.1 Upgrade handshake (101 Switching Protocols) that converts an HTTP/1.1 connection on port 443 (a separate connection from any h2 one, since an h2-negotiated connection cannot use the HTTP/1.1 Upgrade; RFC 8441 defines WebSockets over h2 via extended CONNECT) into a persistent full-duplex WebSocket frame stream.',
  nodes: [
    {
      id: 'browser',
      type: 'client',
      label: 'Client / Browser',
      position: { x: 0, y: 0 },
      data: { Transport: 'TLS 1.3 over TCP/443', Role: 'Initiator' },
    },
    {
      id: 'api-server',
      type: 'server',
      label: 'API & Realtime Gateway (:443)',
      position: { x: 0, y: 0 },
      data: { Protocols: 'HTTP/2 + WebSocket', State: 'Listening' },
    },
  ],
  edges: [
    {
      id: 'http-1',
      source: 'browser',
      target: 'api-server',
      edgeType: 'request',
      label: '1. GET /v1/orders HTTP/2 (Host, Authorization, Accept)',
      flow: 'allow',
    },
    {
      id: 'http-2',
      source: 'api-server',
      target: 'browser',
      edgeType: 'response',
      label: '2. 200 OK (Content-Type: application/json, Cache-Control)',
      flow: 'allow',
    },
    {
      id: 'ws-3',
      source: 'browser',
      target: 'api-server',
      edgeType: 'request',
      label: '3. GET /realtime HTTP/1.1 (Connection: Upgrade, Upgrade: websocket)',
      flow: 'allow',
    },
    {
      id: 'ws-4',
      source: 'api-server',
      target: 'browser',
      edgeType: 'data',
      label: '4. 101 Switching Protocols → Persistent Bidirectional Frames',
      flow: 'allow',
    },
  ],
  // Sequence invariant: states.length (5) === edges.length (4) + 1
  states: [
    {
      id: 'http-init',
      label: 'Overview — Stateless HTTP exchanges vs. persistent WebSocket framing',
      description:
        'Standard HTTP treats every request as a self-contained message with an explicit method, target URI, and headers. When low-latency server push is required, WebSockets bootstrap over HTTP on port 80/443 and upgrade the socket.',
    },
    {
      id: 'http-s1',
      label: '1. Client sends stateless HTTP request',
      description:
        'Over an established TCP/TLS socket, the client sends method GET, path /v1/orders, Host/authority metadata, and request headers. Each request carries all context needed to authorize and route it.',
      nodeOverrides: { browser: { status: 'active' }, 'api-server': { status: 'active' } },
      edgeOverrides: { 'http-1': { animated: true, flow: 'allow' } },
    },
    {
      id: 'http-s2',
      label: '2. Server returns 200 OK status, response headers & JSON payload',
      description:
        'The server responds with status 200 OK, Content-Type: application/json, and body bytes. The TCP/TLS connection stays warm (keep-alive / HTTP/2 multiplexing), but the server cannot push unrequested HTTP responses on its own.',
      nodeOverrides: { 'api-server': { status: 'active' }, browser: { status: 'active' } },
      edgeOverrides: { 'http-2': { animated: true, flow: 'allow' } },
    },
    {
      id: 'http-s3',
      label: '3. Client requests WebSocket protocol switch on port 443',
      description:
        'To receive live order-book ticks without polling, the client sends an HTTP/1.1 GET with Connection: Upgrade, Upgrade: websocket, Sec-WebSocket-Version: 13, and a random 16-byte Sec-WebSocket-Key.',
      nodeOverrides: { browser: { status: 'active' }, 'api-server': { status: 'active' } },
      edgeOverrides: { 'ws-3': { animated: true, flow: 'allow' } },
    },
    {
      id: 'http-s4',
      label: '4. 101 Switching Protocols unlocks full-duplex WebSocket frames',
      description:
        'The server hashes Sec-WebSocket-Key with the RFC 6455 GUID, returns HTTP/1.1 101 Switching Protocols, and HTTP semantics end on that socket: both peers now send lightweight 2–14 byte framed messages at any moment.',
      nodeOverrides: {
        browser: { status: 'active', data: { Transport: 'WSS Full-Duplex', Role: 'Peer' } },
        'api-server': { status: 'active', data: { Protocols: 'RFC 6455 Frames', State: 'Upgraded (101)' } },
      },
      edgeOverrides: { 'ws-4': { animated: true, flow: 'allow' } },
    },
  ],
};

const tls13HandshakeScene: SceneDefinition = {
  id: 'net-scene-tls13-handshake-and-pki',
  type: 'sequence',
  title: 'HTTPS Layering: 1-RTT TLS 1.3 Handshake, SNI & X.509 Chain Verification',
  description:
    'Walks through TCP connection establishment, TLS 1.3 ClientHello with SNI and X25519 key share, encrypted server certificate delivery, local Root/Intermediate/Leaf X.509 validation, and AEAD-encrypted HTTP/2 application data.',
  nodes: [
    {
      id: 'tls-client',
      type: 'client',
      label: 'HTTPS Client',
      position: { x: 0, y: 0 },
      data: { Cipher: 'TLS_AES_128_GCM_SHA256', ALPN: 'h2, http/1.1' },
    },
    {
      id: 'tls-edge',
      type: 'gateway',
      label: 'HTTPS Server (:443)',
      position: { x: 0, y: 0 },
      data: { SNI: 'Multi-Domain Host', Cert: 'Leaf + Intermediate CA' },
    },
    {
      id: 'trust-store',
      type: 'key',
      label: 'OS / Container Trust Store',
      position: { x: 0, y: 0 },
      data: { Anchors: '/etc/ssl/certs Root CAs', Checks: 'Signature + SAN + Expiry' },
    },
  ],
  edges: [
    {
      id: 'tls-1',
      source: 'tls-client',
      target: 'tls-edge',
      edgeType: 'network',
      label: '1. TCP 3-Way Handshake (SYN → SYN-ACK → ACK on TCP/443)',
      flow: 'allow',
    },
    {
      id: 'tls-2',
      source: 'tls-client',
      target: 'tls-edge',
      edgeType: 'request',
      label: '2. ClientHello (SNI=api.example.com, ALPN=h2, X25519 key_share)',
      flow: 'allow',
    },
    {
      id: 'tls-3',
      source: 'tls-edge',
      target: 'tls-client',
      edgeType: 'response',
      label: '3. ServerHello + {Certificate, CertificateVerify, Finished}',
      flow: 'allow',
    },
    {
      id: 'tls-4',
      source: 'tls-client',
      target: 'trust-store',
      edgeType: 'dependency',
      label: '4. Validate Root → Intermediate → Leaf Chain, SAN & NotAfter',
      flow: 'allow',
    },
    {
      id: 'tls-5',
      source: 'tls-client',
      target: 'tls-edge',
      edgeType: 'data',
      label: '5. Client {Finished} + AEAD-Encrypted HTTP/2 GET /v1/orders',
      flow: 'allow',
    },
  ],
  // Sequence invariant: states.length (6) === edges.length (5) + 1
  states: [
    {
      id: 'tls-init',
      label: 'Protocol stack — HTTPS is HTTP inside TLS 1.3 inside TCP (or QUIC)',
      description:
        'HTTPS is NOT a separate transport protocol: TCP (or QUIC) delivers reliable bytes, TLS 1.3 adds confidentiality, integrity, and X.509 authentication, and standard HTTP messages ride inside encrypted TLS records.',
    },
    {
      id: 'tls-s1',
      label: '1. Layer 4 TCP 3-Way Handshake opens socket on port 443 (1 RTT)',
      description:
        'Before a single TLS byte flows over TCP-based HTTPS, client and server complete SYN → SYN-ACK → ACK on port 443. (HTTP/3 over QUIC merges transport and TLS 1.3 into a single UDP/443 handshake.)',
      nodeOverrides: { 'tls-client': { status: 'active' }, 'tls-edge': { status: 'active' } },
      edgeOverrides: { 'tls-1': { animated: true, flow: 'allow' } },
    },
    {
      id: 'tls-s2',
      label: '2. TLS 1.3 ClientHello sends SNI, ALPN & speculative X25519 key share',
      description:
        'Unlike TLS 1.2, TLS 1.3 guesses the curve (X25519/P-256) and sends its ephemeral Diffie-Hellman public key immediately in ClientHello alongside SNI (api.example.com) so a multi-tenant server knows which certificate to select.',
      nodeOverrides: { 'tls-client': { status: 'active' }, 'tls-edge': { status: 'active' } },
      edgeOverrides: { 'tls-2': { animated: true, flow: 'allow' } },
    },
    {
      id: 'tls-s3',
      label: '3. Server derives handshake keys & returns encrypted X.509 chain',
      description:
        'Server sends its ephemeral public key in ServerHello, computes the shared ECDHE secret, and encrypts the rest of the handshake: ALPN choice (h2), Leaf + Intermediate certificates, and CertificateVerify signature proving private-key possession!',
      nodeOverrides: { 'tls-edge': { status: 'active' }, 'tls-client': { status: 'active' } },
      edgeOverrides: { 'tls-3': { animated: true, flow: 'allow' } },
    },
    {
      id: 'tls-s4',
      label: '4. Client verifies CA signature chain, SAN hostname & validity dates',
      description:
        'Without making extra network calls in the normal case, the client checks that Leaf is signed by Intermediate CA, Intermediate CA is signed by a trusted local Root CA, api.example.com matches Subject Alternative Name (SAN), and current time is within NotBefore..NotAfter.',
      nodeOverrides: { 'tls-client': { status: 'active' }, 'trust-store': { status: 'active' } },
      edgeOverrides: { 'tls-4': { animated: true, flow: 'allow' } },
    },
    {
      id: 'tls-s5',
      label: '5. 1 TLS RTT complete — AEAD-encrypted HTTP/2 frames flow immediately',
      description:
        'Client transmits {Finished} back-to-back with its encrypted HTTP/2 GET request. Every TLS record is sealed with AES-GCM or ChaCha20-Poly1305 AEAD tags so any wire tampering triggers an immediate fatal alert.',
      nodeOverrides: {
        'tls-client': { status: 'active', data: { Cipher: 'AEAD Session Active', ALPN: 'h2 Negotiated' } },
        'tls-edge': { status: 'active', data: { SNI: 'api.example.com', Cert: 'Verified (Forward Secret)' } },
      },
      edgeOverrides: { 'tls-5': { animated: true, flow: 'allow' } },
    },
  ],
};

const httpAndWebsocketsLesson: LessonBody = {
  learningObjectives: [
    'Deconstruct raw HTTP request and response wire anatomy (start line, headers, blank line separator, body) and statelessness',
    'Choose appropriate HTTP methods (`GET`, `HEAD`, `POST`, `PUT`, `PATCH`, `DELETE`) by safety and idempotency, and diagnose `1xx–5xx` status classes',
    'Compare `HTTP/1.1` keep-alive, `HTTP/2` binary stream multiplexing (and why TCP head-of-line blocking persists), and `HTTP/3` over `QUIC` (`UDP/443`)',
    'Trace how WebSockets reuse ports `80`/`443` via `HTTP/1.1 101 Switching Protocols` to establish persistent full-duplex framing',
  ],
  analogy:
    'HTTP is like sending standardized, self-contained dispatch orders through a pneumatic tube: every envelope states the exact action (`GET`, `POST`), target resource (`/v1/orders`), and credentials on the outside so any worker at the other end can process it without remembering previous envelopes. `HTTP/2` lets dozens of numbered capsules share one tube concurrently; `HTTP/3` replaces a jam-prone conveyor with independent lanes over `QUIC`; and a `WebSocket` uses one initial order (`101 Switching Protocols`) to lock open an intercom line where both sides talk freely.',
  visualization: httpAndWebSocketScene,
  sections: [
    {
      heading: 'HTTP Request & Response Anatomy and Statelessness',
      blocks: [
        {
          type: 'paragraph',
          text: '**HTTP (Hypertext Transfer Protocol, RFC 9110)** is the application-layer (`Layer 7`) lingua franca of web browsers, REST/GraphQL/gRPC APIs, webhooks, and cloud control planes (every `aws`, `az`, or `kubectl` CLI command is an HTTPS API call under the hood!). HTTP is **stateless** at the protocol layer: the protocol specification itself stores no session memory between two requests, meaning each request must carry its own target URI, media negotiation headers, and authentication token (`Authorization: Bearer ...` or `Cookie`).',
        },
        {
          type: 'code',
          language: 'http',
          caption: 'Logical HTTP request and response structure (wire text in HTTP/1.1; binary-encoded frames in HTTP/2 & HTTP/3)',
          code: `# --- Client HTTP Request ---
POST /v1/payments HTTP/1.1
Host: api.example.com
Content-Type: application/json
Accept: application/json
Authorization: Bearer eyJhbGciOi...
Idempotency-Key: 9f4b2c10-61e8-4a33-8c1a-001928374655
Content-Length: 38

{"amount_cents":2500,"currency":"USD"}

# --- Server HTTP Response ---
HTTP/1.1 201 Created
Date: Tue, 03 Nov 2026 14:22:08 GMT
Content-Type: application/json
Location: /v1/payments/pay_8812a
Cache-Control: no-store

{"id":"pay_8812a","status":"succeeded"}`,
        },
        {
          type: 'paragraph',
          text: 'Every HTTP message has four logical parts: (1) a **start line** (`Method Request-Target Version` for requests; `Version Status-Code Reason` for responses), (2) key-value **headers** carrying routing (`Host` / `:authority`), content negotiation (`Accept`, `Content-Encoding`), caching (`Cache-Control`, `ETag`), and security metadata, (3) an empty separator (`\\r\\n\\r\\n` in HTTP/1.1), and (4) an optional **message body**.',
        },
      ],
    },
    {
      heading: 'HTTP Methods, Idempotency & Status Code Classes (`1xx`–`5xx`)',
      blocks: [
        {
          type: 'paragraph',
          text: 'In distributed systems, networks drop `ACK` packets and load balancers time out *after* a backend already executed work. Understanding **safety** (read-only) and **idempotency** (executing the identical request `N` times produces the same server state as executing it once) determines whether proxies, SDKs, and service meshes can safely auto-retry failed requests:',
        },
        {
          type: 'comparisonTable',
          headers: ['Method / Status Class', 'Safe?', 'Idempotent?', 'Operational Meaning & Engineering Gotchas'],
          rows: [
            ['`GET` / `HEAD` / `OPTIONS`', 'Yes', 'Yes', 'Read resource (`GET`) or headers-only (`HEAD` — used by container registries and CDNs to check artifact digests without downloading gigabytes). Safe to cache and retry automatically.'],
            ['`PUT` / `DELETE`', 'No', 'Yes', '`PUT` replaces a resource with the exact provided representation; `DELETE` ensures it is absent (second `DELETE` may return `404` or `204`, yet final state is identical). Safe to retry on network timeout if uncontested.'],
            ['`POST` / `PATCH`', 'No', '**No**', '`POST` creates subordinate resources or triggers actions; blind retries on a `504 Gateway Timeout` can double-charge a credit card unless the API enforces an `Idempotency-Key` header!'],
            ['`1xx` Informational', '—', '—', 'Interim protocol coordination: `100 Continue`, **`101 Switching Protocols`** (WebSocket upgrade), `103 Early Hints`.'],
            ['`2xx` & `3xx` (`200`, `201`, `204`, `301`, `304`, `307/308`)', '—', '—', '`2xx` = succeeded (`204 No Content` has zero body bytes). `3xx` = redirect or cache hit (`304 Not Modified` tells browser/CDN its cached `ETag` copy is still fresh; `307`/`308` preserve `POST` method across redirects, unlike legacy `301`/`302` which browsers often rewrite to `GET`!).'],
            ['`4xx` vs. `5xx`', '—', '—', '**`4xx` = Client fault** (`400` bad payload, **`401 Unauthorized` = unauthenticated**, **`403 Forbidden` = authenticated identity lacks permission**, `404` not found, `429` rate-limited — inspect `Retry-After`). **`5xx` = Server/Proxy fault** (`500` unhandled app crash, `502 Bad Gateway` invalid/RST upstream response, `503 Service Unavailable` no healthy backends/overload, `504 Gateway Timeout` upstream exceeded deadline).'],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: When debugging production incidents, `502`, `503`, and `504` almost always come from a **reverse proxy, API gateway, or Kubernetes Ingress** talking to your app — not from your application code formatting a JSON error! `502` means your app closed the TCP socket (`RST`) or crashed mid-response; `503` means zero ready Pods passed health checks; `504` means your database query took 31 seconds behind a 30-second proxy timeout.',
        },
      ],
    },
    {
      heading: 'Protocol Evolution: `HTTP/1.1` → `HTTP/2` → `HTTP/3` (`QUIC`)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Core HTTP semantics (`GET`, `200`, headers) stayed remarkably stable across three decades while the **wire framing and transport mapping** evolved dramatically to eliminate latency bottlenecks:',
        },
        {
          type: 'comparisonTable',
          headers: ['Version', 'Transport', 'Framing & Multiplexing', 'Head-of-Line (HOL) Blocking Behavior'],
          rows: [
            [
              '`HTTP/1.1` (RFC 9112)',
              '`TCP` (`:80` / `:443`)',
              'Plaintext ASCII lines. `Connection: keep-alive` reuses a warm TCP/TLS socket sequentially, one in-flight request at a time.',
              '**Severe HTTP-layer HOL blocking:** if Request #1 takes `800 ms`, Requests #2–#6 queued on that socket wait behind it. Browsers work around this by opening up to **6 parallel TCP connections per origin**.',
            ],
            [
              '`HTTP/2` (RFC 9113)',
              '`TCP` (`:443` via ALPN `h2`)',
              '**Binary framing** + `HPACK` header compression. Multiplexes 100+ concurrent bidirectional **streams** over **1 single TCP connection** (foundation of `gRPC`!).',
              'Solves HTTP-layer HOL blocking, **but suffers Layer 4 TCP HOL blocking**: TCP views all 100 multiplexed streams as one single ordered byte sequence! If **1 TCP segment drops** on flaky mobile Wi-Fi, the OS kernel stalls delivery of *all 100 streams* until that missing packet is retransmitted.',
            ],
            [
              '`HTTP/3` (RFC 9114)',
              '**`QUIC` over `UDP/443`**',
              'Replaces TCP with **QUIC (RFC 9000)** in user space over `UDP/443` + `QPACK` header compression. Integrates **TLS 1.3 directly into the QUIC handshake** (`1 RTT` total cold setup, `0 RTT` resumption).',
              '**Eliminates TCP HOL blocking!** QUIC implements reliability, congestion control, and TLS per stream in user space: a lost UDP datagram stalls *only* the single stream whose bytes were inside that packet, and **Connection IDs** let your phone switch from home Wi-Fi IP to 5G cellular IP without dropping active downloads!',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: If your edge CDN or Envoy gateway enables `HTTP/3`, you **must** open **`UDP/443`** alongside `TCP/443` on perimeter firewalls and security groups! Browsers discover `HTTP/3` via the `Alt-Svc: h3=":443"` response header (or DNS `HTTPS` records) and seamlessly fall back to `HTTP/2` over `TCP/443` whenever corporate firewalls block `UDP/443`.',
        },
      ],
    },
    {
      heading: 'WebSockets (`ws://` & `wss://`): Upgrading HTTP Into Full-Duplex Framing',
      blocks: [
        {
          type: 'paragraph',
          text: 'Classic HTTP is strictly **client-initiated**: even over `HTTP/2`, a backend server cannot spontaneously push continuous 50 Hz multiplayer state, live collaborative cursor updates, or interactive terminal (`kubectl exec`) stdin/stdout streams. Historically, apps faked real-time updates via wasteful short polling (`GET` every second) or long polling.',
        },
        {
          type: 'paragraph',
          text: '**WebSockets (RFC 6455)** solve this cleanly without inventing a new firewall-unfriendly port: a `wss://` session starts as a completely ordinary **HTTPS connection on port `443`** and performs an explicit protocol upgrade:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**HTTP Upgrade Request:** Client sends `GET /chat HTTP/1.1` with `Host: realtime.example.com`, `Connection: Upgrade`, `Upgrade: websocket`, `Sec-WebSocket-Version: 13`, and a random base64 nonce `Sec-WebSocket-Key` (which proves the server genuinely speaks RFC 6455 rather than accidentally caching a fake response in a dumb HTTP proxy).',
            '**`101 Switching Protocols`:** Server concatenates `Sec-WebSocket-Key` with the fixed RFC 6455 magic GUID, SHA-1 + base64 encodes it into `Sec-WebSocket-Accept`, and returns `HTTP/1.1 101 Switching Protocols`.',
            '**Full-Duplex Binary/Text Framing:** From the very next byte onward, HTTP headers vanish! Both client and server exchange compact binary or UTF-8 text frames (`2–14 byte` frame header, client-to-server masking) independently in both directions, using control frames (`0x9 Ping` / `0xA Pong` and `0x8 Close`) to detect dead NAT/load-balancer idle timeouts.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Because WebSocket connections stay open for minutes or hours, configuring reverse proxies and Kubernetes Ingress controllers requires two deliberate checks: (1) raise idle timeouts (NGINX `proxy_read_timeout` defaults to `60s` and will sever quiet WebSockets unless your app sends periodic `Ping`/`Pong` heartbeats!), and (2) remember that **Server-Sent Events (`SSE`, `Content-Type: text/event-stream`)** are often simpler when data only flows **one-way** (server → browser, such as LLM token streaming) because SSE runs natively over standard `HTTP/2` without a `101` upgrade.',
        },
      ],
    },
  ],
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-cli-curl-tls-headers',
      title: 'Inspect HTTPS Headers and TLS Handshake with curl',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-http-https-tls-and-websockets-1',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective: 'Explain why HTTP/2 still suffers Layer 4 TCP head-of-line blocking and how HTTP/3 over QUIC eliminates it',
      prompt:
        'A mobile app multiplexes 40 small API requests over a single `HTTP/2` connection on lossy subway Wi-Fi (`2%` packet loss). Latency spikes across all 40 requests simultaneously whenever a single packet drops, yet migrating the endpoint to `HTTP/3` eliminates those cross-request stalls. Why?',
      options: [
        {
          id: 'opt-tcp-hol-vs-quic-streams',
          label: 'In `HTTP/2`, the OS TCP stack treats all 40 multiplexed streams as one strictly ordered byte stream and withholds subsequent bytes from the app until a lost TCP segment is retransmitted; `HTTP/3` runs over `QUIC` (`UDP/443`), which tracks stream offsets independently so a lost packet stalls only the affected stream',
          correct: true,
          explanation:
            'TCP guarantees strict in-order byte delivery across the entire connection without knowing anything about HTTP/2 stream boundaries. QUIC moves stream awareness into the transport layer over UDP/443.',
        },
        {
          id: 'opt-http3-disables-encryption',
          label: '`HTTP/3` disables TLS encryption on mobile networks to avoid retransmission overhead',
          correct: false,
          explanation:
            'Mandatory TLS 1.3 encryption is built directly into QUIC and cannot be disabled in `HTTP/3`.',
        },
        {
          id: 'opt-http2-six-connections',
          label: '`HTTP/2` opens 40 separate TCP 3-way handshakes, whereas `HTTP/3` uses sequential keep-alive text framing',
          correct: false,
          explanation:
            '`HTTP/2` uses a single multiplexed binary TCP connection; sequential text keep-alive is `HTTP/1.1`.',
        },
        {
          id: 'opt-udp-never-retransmits',
          label: 'Because `HTTP/3` uses `UDP/443`, lost packets are simply ignored and never retransmitted',
          correct: false,
          explanation:
            'Raw UDP does not retransmit, which is why **QUIC** implements full loss detection, acknowledgments, retransmission, and congestion control in user space on top of UDP!',
        },
      ],
    },
    {
      id: 'net-kc-http-https-tls-and-websockets-2',
      type: 'scenario',
      difficulty: 'beginner',
      learningObjective: 'Explain how WebSockets upgrade an HTTP connection and diagnose reverse-proxy idle disconnects',
      prompt:
        'Your frontend establishes a `wss://api.example.com/live` WebSocket through an NGINX Ingress controller, receives `HTTP/1.1 101 Switching Protocols`, exchanges messages for a few seconds, and then gets disconnected every time a user sits idle reading the screen for `60 seconds`. Why did the initial connection pass corporate `:443` firewalls cleanly, and why does it drop at 60 seconds?',
      options: [
        {
          id: 'opt-ws-443-upgrade-idle-timeout',
          label: '`wss://` bootstraps over standard `TCP/443` TLS using an HTTP `Upgrade: websocket` handshake (`101 Switching Protocols`), and drops after 60 seconds of silence because intermediate reverse proxies/NAT tables close idle connections unless either `proxy_read_timeout` is extended or periodic WebSocket `Ping`/`Pong` keepalive frames are sent',
          correct: true,
          explanation:
            'Reusing port 443 with an HTTP 101 upgrade traverses standard HTTPS firewalls, while application/protocol `Ping`/`Pong` heartbeats prevent proxy/NAT idle reaper timeouts.',
        },
        {
          id: 'opt-ws-switches-to-udp-8080',
          label: 'After `101 Switching Protocols`, WebSockets switch to `UDP/8080`, which corporate firewalls block after 60 seconds',
          correct: false,
          explanation:
            'A classic RFC 6455 WebSocket stays on the exact same underlying TCP (and TLS) 5-tuple socket that carried the initial HTTP upgrade.',
        },
        {
          id: 'opt-ws-tls-cert-expires-60s',
          label: 'TLS 1.3 certificates expire every 60 seconds on WebSocket sockets',
          correct: false,
          explanation:
            'X.509 certificate validity is measured in days (e.g., 47–90 days) and checked during handshake establishment.',
        },
        {
          id: 'opt-ws-requires-post',
          label: 'WebSocket upgrades fail after 60 seconds whenever initiated with `GET` instead of `POST`',
          correct: false,
          explanation:
            'RFC 6455 mandates that the HTTP WebSocket opening handshake always uses `GET`.',
        },
      ],
    },
  ],
};

const tlsHandshakeAndPkiLesson: LessonBody = {
  learningObjectives: [
    'Articulate why `HTTPS` is `HTTP` layered over `TLS` over `TCP`/`QUIC` — never a separate transport protocol — and state all three guarantees of TLS (`Confidentiality`, `Integrity`, `Authentication`)',
    'Walk step-by-step through the `1-RTT` `TLS 1.3` handshake (`ClientHello` key share, `SNI`, `ALPN`, `ServerHello`, `CertificateVerify`, AEAD session keys) and Forward Secrecy',
    'Trace `X.509` certificate chain validation (`Root CA` → `Intermediate CA` → `Leaf`), `SAN` (`Subject Alternative Name`) matching, and common production TLS failures',
  ],
  analogy:
    'Think of TLS 1.3 as sealing your ordinary HTTP dispatch envelopes inside a tamper-evident armored briefcase (`Confidentiality` + `Integrity`) **after** checking the courier facility’s government-issued notary chain (`X.509 Authentication`): your city hall (`OS Trust Store`) only pre-installs ~140 master `Root CA` seals, which vouch for regional `Intermediate CA` offices, which stamp `api.example.com`’s short-lived `Leaf` badge — and both sides generate fresh one-time padlock keys (`ECDHE Forward Secrecy`) that are destroyed the moment the session closes.',
  visualization: tls13HandshakeScene,
  sections: [
    {
      heading: 'Critical Mental Model: HTTPS Is Layered Composition, NOT a Separate Transport Protocol',
      blocks: [
        {
          type: 'paragraph',
          text: 'One of the most pervasive networking misconceptions is treating HTTP and HTTPS as two completely separate wire languages, or calling TLS a "transport-layer replacement for TCP." Look at the actual packet encapsulation on port `443`:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'Exact protocol layering for HTTPS over TCP/443 vs. HTTPS (HTTP/3) over QUIC/UDP/443',
          code: `Classic HTTPS (HTTP/1.1 or HTTP/2)           Modern HTTP/3
┌──────────────────────────────────┐        ┌──────────────────────────────────┐
│  Application: HTTP Semantics     │        │  Application: HTTP Semantics     │
├──────────────────────────────────┤        ├──────────────────────────────────┤
│  Security:    TLS 1.3 Records    │        │  Transport + Security:           │
├──────────────────────────────────┤        │  QUIC (integrates TLS 1.3 keys)  │
│  Transport:   TCP (Port 443)     │        ├──────────────────────────────────┤
├──────────────────────────────────┤        │  Datagram:  UDP (Port 443)       │
│  Network:     IPv4 / IPv6        │        ├──────────────────────────────────┤
└──────────────────────────────────┘        │  Network:   IPv4 / IPv6          │
                                            └──────────────────────────────────┘`,
        },
        {
          type: 'paragraph',
          text: '**HTTPS is strictly normal HTTP running inside an encrypted TLS tunnel over TCP (or QUIC).** Once TLS establishes session keys, your application still sends `GET /v1/users`, `Authorization: Bearer ...`, and `200 OK` — TLS simply wraps those exact bytes inside **AEAD (Authenticated Encryption with Associated Data)** records so nobody between the endpoints can read, forge, or silently alter them.',
        },
        {
          type: 'comparisonTable',
          headers: ['TLS 1.3 Security Pillar', 'Cryptographic Mechanism', 'Attack Defeated on Untrusted Networks'],
          rows: [
            [
              '**1. Confidentiality** (Privacy)',
              'Ephemeral Diffie-Hellman (**ECDHE** on `X25519` / `P-256`) key exchange + symmetric **AEAD** (`AES-128-GCM`, `AES-256-GCM`, `ChaCha20-Poly1305`)',
              'Defeats **passive eavesdropping**: coffee-shop Wi-Fi sniffers, ISP routers, and cloud packet taps see TCP/IP headers and port `443`, but URL paths (`/medical-records`), query strings, headers, cookies, and JSON bodies are opaque ciphertext.',
            ],
            [
              '**2. Integrity** (Tamper Detection)',
              '128-bit cryptographic **AEAD authentication tag** + implicit per-record sequence counter on every TLS record',
              'Defeats **in-flight modification, packet injection, and truncation**: flipping even a single ciphertext bit or reordering records causes tag verification to fail immediately with a fatal `bad_record_mac` alert.',
            ],
            [
              '**3. Authentication** (Identity Proof)',
              '**X.509 Certificate Chain** + asymmetric digital signature (**`CertificateVerify`** via `ECDSA` or `RSA-PSS`) over the handshake transcript',
              'Defeats **active Man-in-the-Middle (MITM) impersonation**: encryption alone is useless if you negotiate keys with an attacker! Authentication proves the server holds the private key for `api.example.com` (and in **mTLS**, proves client identity too).',
            ],
          ],
        },
      ],
    },
    {
      heading: 'Inside the 1-RTT TLS 1.3 Handshake, Forward Secrecy, SNI & ALPN',
      blocks: [
        {
          type: 'paragraph',
          text: 'Legacy **TLS 1.2** required **2 full network round-trips (2 RTTs)** *after* the TCP 3-way handshake before sending HTTP bytes, and permitted obsolete static RSA key transport (where stealing a server’s certificate private key years later let an attacker decrypt all recorded historical pcaps!). **TLS 1.3 (RFC 8446)** stripped out every broken cipher, mandated **Forward Secrecy (ECDHE)** on 100% of handshakes, and cut setup latency in half to **1 TLS RTT**:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Flight 1 — `ClientHello`:** Right after TCP `SYN → SYN-ACK → ACK` completes, the client sends: (a) supported AEAD cipher suites, (b) a speculative **`key_share`** containing a freshly generated one-time `X25519` public key, (c) **`SNI` (`Server Name Indication`, e.g. `api.example.com`)** so a reverse proxy/CDN hosting 50,000 domains behind **one single IPv4 address** knows *which* TLS certificate to return, and (d) **`ALPN` (`Application-Layer Protocol Negotiation`, e.g. `h2, http/1.1`)** so HTTP/2 is negotiated inside the TLS handshake with zero extra round trips.',
            '**Flight 2 — `ServerHello` + Encrypted Server Authentication:** The server generates its own one-time `X25519` key pair, sends its public key in `ServerHello`, and **both sides immediately compute the shared symmetric handshake secret**! Unlike TLS 1.2 (which sent certificates in cleartext), TLS 1.3 encrypts everything after `ServerHello`: `{EncryptedExtensions}` (confirming `ALPN: h2`), `{Certificate}` (Leaf + Intermediate X.509 certs), `{CertificateVerify}` (signing the exact handshake hash with the server’s private key so it cannot be replayed), and `{Finished}`.',
            '**Flight 3 — Client Validation, `{Finished}` & Immediate HTTP Request (`1 RTT`):** The client verifies the X.509 chain and `CertificateVerify` signature, derives final traffic keys, and transmits `{Finished}` **in the exact same TCP flight as `GET /v1/orders`**!',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Notice the subtle privacy/firewall detail of **SNI**: in standard TLS 1.3, the `SNI` hostname (`api.example.com`) inside `ClientHello` is still unencrypted so load balancers can pick the right certificate *before* decrypting! Network firewalls use SNI for domain filtering, while **ECH (Encrypted ClientHello)** is emerging at major CDNs to encrypt the inner SNI using keys published in DNS `HTTPS` records.',
        },
      ],
    },
    {
      heading: 'X.509 Certificate Chains (`Root → Intermediate → Leaf`), SAN & Troubleshooting',
      blocks: [
        {
          type: 'paragraph',
          text: 'How does your laptop or minimal Alpine/Distroless container know `api.example.com`’s public key belongs to the real company rather than an attacker? Through **Public Key Infrastructure (PKI)** and a 3-tier **Chain of Trust**:',
        },
        {
          type: 'list',
          items: [
            '**1. Root CA (Trust Anchor):** Self-signed certificate whose private key lives powered-off inside air-gapped Hardware Security Modules (HSMs). Operating systems, browsers, and Linux `ca-certificates` packages (`/etc/ssl/certs/ca-certificates.crt`) pre-install ~130–150 audited Root CAs (ISRG Root X1 for Let’s Encrypt, DigiCert, Amazon Root CA, etc.).',
            '**2. Intermediate CA (Issuing Authority):** Signed by the Root CA so the Root never touches online systems. If an Intermediate CA is compromised, the Root revokes that Intermediate without forcing billions of devices to replace OS Root stores.',
            '**3. Leaf / End-Entity Certificate:** Issued to `api.example.com` (often automatically every 60–90 days via the **ACME protocol** using `HTTP-01` or `DNS-01` domain-control challenges). Contains the server’s public key, validity timestamps (`NotBefore` / `NotAfter`), and **`SAN` (`Subject Alternative Name`)** entries (`DNS:api.example.com`, `DNS:*.example.com`).',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: Two classic TLS outages bite backend teams even when desktop Chrome appears completely happy:\n1. **Incomplete Certificate Chain (curl and Python report `unable to get local issuer certificate`, Node.js reports `unable to verify the first certificate`, Go reports `x509: certificate signed by unknown authority`):** Desktop browsers cache Intermediate CAs or fetch missing ones via AIA URLs, whereas `curl`, Go, Node.js, Python, and Android **strictly fail** if your NGINX/ALB TLS secret only contains `cert.pem` (Leaf) instead of **`fullchain.pem` (Leaf + Intermediate CA)**!\n2. **`SAN` vs. Legacy `Common Name (CN)` & Missing `ca-certificates` in Containers:** Modern TLS stacks (RFC 6125 / Go 1.15+ / Chrome) **completely ignore `CN`** and require the hostname/IP in **`Subject Alternative Name (SAN)`** — and `FROM scratch` / minimal containers fail all outbound HTTPS calls if you forget to copy `/etc/ssl/certs/ca-certificates.crt` into the image!',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-http-https-tls-and-websockets-3',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Diagnose incomplete X.509 Intermediate CA chains between desktop browsers and CLI/microservice TLS clients',
      prompt:
        'You deploy a new TLS certificate on an NGINX reverse proxy for `https://payments.example.com`. Opening the URL in Chrome on macOS shows a valid lock icon, yet partner Python/Go webhooks and `curl https://payments.example.com` immediately fail with `SSL certificate problem: unable to get local issuer certificate`. What is the root cause?',
      options: [
        {
          id: 'opt-missing-intermediate-fullchain',
          label: 'NGINX was configured with only the Leaf certificate (`cert.pem`) instead of the full bundle (`Leaf + Intermediate CA`, `fullchain.pem`); Chrome worked around the gap via cached intermediates/AIA fetching, whereas strict non-browser TLS clients require the server handshake to supply every Intermediate CA up to a local Root anchor',
          correct: true,
          explanation:
            'TLS servers must present the ordered chain `Leaf → Intermediate CA(s)` during the handshake (`fullchain.pem`). Omitting the Intermediate CA is the #1 cause of "works in my browser, fails in curl/microservices" TLS bugs.',
        },
        {
          id: 'opt-root-ca-must-be-in-nginx',
          label: 'TLS 1.3 requires the server to transmit the Root CA’s private key in `ServerHello`',
          correct: false,
          explanation:
            'Root CA private keys never leave air-gapped HSMs, and even public Root certificates are trusted solely from the client’s own local trust store.',
        },
        {
          id: 'opt-curl-does-not-support-tls13',
          label: '`curl`, Go, and Python only support `HTTP/1.0` and cannot negotiate `TLS 1.3`',
          correct: false,
          explanation:
            'Modern `curl`, Go (`crypto/tls`), and Python (`ssl` / OpenSSL) all support TLS 1.3 and HTTP/2 natively.',
        },
        {
          id: 'opt-https-uses-udp-only',
          label: '`curl` attempted HTTPS over `TCP/80` instead of `UDP/443`',
          correct: false,
          explanation:
            '`https://` defaults to port `443`, and the certificate verification error proves TCP + `ServerHello` already succeeded.',
        },
      ],
    },
    {
      id: 'net-kc-http-https-tls-and-websockets-4',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective: 'Explain the role of SNI (Server Name Indication) and all three TLS security guarantees',
      prompt:
        'A single cloud Application Load Balancer with one public IPv4 address (`203.0.113.50`) terminates HTTPS for 40 different customer domains (`shop-a.com`, `portal-b.org`, `api-c.io`), each with its own separate X.509 certificate. How does the load balancer know which certificate to send during the TLS 1.3 handshake *before* decrypting the HTTP `Host` header?',
      options: [
        {
          id: 'opt-sni-extension-clienthello',
          label: 'The client includes the target hostname in the TLS **`SNI` (`Server Name Indication`)** extension inside `ClientHello` at the very start of the TLS handshake, allowing the load balancer to select the matching certificate before HTTP bytes are ever decrypted',
          correct: true,
          explanation:
            'Because the HTTP `Host` / `:authority` header sits inside encrypted TLS application data, multi-tenant HTTPS hosting depends on the TLS `SNI` extension in `ClientHello` to choose the right X.509 certificate.',
        },
        {
          id: 'opt-reverse-dns-client-ip',
          label: 'The load balancer runs a reverse DNS lookup on the client’s home router IP address to guess which website the user typed',
          correct: false,
          explanation:
            'The client’s source IP identifies the user’s ISP/NAT gateway, telling the server nothing about which of the 40 hosted domains the client wants.',
        },
        {
          id: 'opt-sends-all-40-private-keys',
          label: 'The load balancer sends all 40 private keys to the browser so the browser can decrypt whichever one matches',
          correct: false,
          explanation:
            'Servers NEVER transmit private keys over the network; TLS certificates contain public keys, and private keys stay strictly secret on the server.',
        },
        {
          id: 'opt-arp-mac-domain-tag',
          label: 'The browser embeds `portal-b.org` inside the Layer 2 Ethernet MAC header all the way across the internet',
          correct: false,
          explanation:
            'Layer 2 Ethernet headers carry 48-bit hardware MAC addresses and are stripped and rewritten at every Layer 3 router hop.',
        },
      ],
    },
  ],
};

const dnsAndCurlTlsLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '20–25 minutes',
  description:
    'Run safe, read-only local terminal commands on Linux/macOS (`dig`/`nslookup` + `curl -I -v`) or Windows PowerShell (`Resolve-DnsName` + `curl.exe -I -v`) to trace a live domain from DNS `A`/`AAAA` resolution through TCP `:443` connection, `TLS 1.3` handshake (`SNI`, `ALPN`, X.509 `SAN`/CA chain), and `HTTP` response headers.',
  learningObjectives: [
    'Resolve `A` (IPv4) and `AAAA` (IPv6) DNS records for `example.com` and inspect the recursive resolver IP and remaining `TTL` countdown',
    'Capture a verbose `curl -I -v https://example.com` trace and map every phase to its network layer: DNS lookup → TCP 3-way handshake (`:443`) → `TLS 1.3` handshake (`ClientHello` / `ServerHello` / `ALPN`) → X.509 certificate chain → `HTTP` `200` headers',
    'Inspect how `curl` behaves on an unencrypted `http://` request vs. `https://` and verify `Cache-Control` / `Content-Type` headers without modifying system settings',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'dns-and-dhcp-fundamentals',
      label: 'DNS and DHCP Fundamentals',
      description: 'Understand A/AAAA records, recursive resolvers, and TTL caching.',
    },
    {
      type: 'tool',
      label: 'Local terminal with DNS utilities & curl',
      description: '`dig` or `nslookup` plus `curl` on Linux/macOS Bash/zsh; built-in `Resolve-DnsName` and `curl.exe` on Windows 10/11 PowerShell.',
    },
  ],
  content: {
    environment: [
      {
        tool: 'DNS Lookup CLI (`dig` / `nslookup` / `Resolve-DnsName`) & `curl`',
        installUrl: 'https://curl.se/docs/manpage.html',
        verifyCommand: 'curl --version | head -n 1',
      },
    ],
    tasks: [
      {
        id: 'task-1-dns-a-aaaa-ttl',
        title: '1. Query IPv4 (A) and IPv6 (AAAA) DNS records and observe TTL decay',
        instructions:
          'First, resolve `example.com` directly from your configured recursive resolver so you can see the exact IPv4 (`A`) and IPv6 (`AAAA`) addresses and remaining cache `TTL` (in seconds) *before* invoking `curl`.\n\nRun the query twice, waiting ~5 seconds between runs: if your recursive resolver serves a cached answer, watch the numeric `TTL` count downward!',
        commands: [
          {
            command: 'dig example.com A +noall +answer +stats || nslookup -type=A example.com',
            platform: 'bash',
            description: 'Query IPv4 `A` records (with TTL and query latency stats) using `dig`, falling back to `nslookup` if `dnsutils`/`bind-tools` is not installed.',
            platformVariants: {
              bash: 'dig example.com A +noall +answer +stats || nslookup -type=A example.com',
              powershell: 'Resolve-DnsName -Name example.com -Type A | Format-Table Name, Type, TTL, IPAddress -AutoSize',
            },
            expectedOutput:
              'example.com.            <TTL_SECONDS>   IN      A       <RESOLVED_IPV4>\n;; Query time: <LATENCY_MS> msec\n;; SERVER: <RECURSIVE_RESOLVER_IP>#53(<RECURSIVE_RESOLVER_IP>)',
          },
          {
            command: 'dig example.com AAAA +noall +answer || nslookup -type=AAAA example.com',
            platform: 'bash',
            description: 'Query IPv6 `AAAA` 128-bit records for `example.com`.',
            platformVariants: {
              bash: 'dig example.com AAAA +noall +answer || nslookup -type=AAAA example.com',
              powershell: 'Resolve-DnsName -Name example.com -Type AAAA | Format-Table Name, Type, TTL, IPAddress -AutoSize',
            },
            expectedOutput:
              'example.com.            <TTL_SECONDS>   IN      AAAA    <RESOLVED_IPV6>',
          },
        ],
        hints: [
          'In `nslookup` output, `Non-authoritative answer:` is completely normal and healthy — it confirms your recursive resolver (`AA=0`) answered from its TTL cache rather than querying IANA’s authoritative server directly.',
          'Want to compare against a public recursive resolver directly? Try `dig @1.1.1.1 example.com A +noall +answer` (Bash) or `Resolve-DnsName example.com -Type A -Server 1.1.1.1` (PowerShell).',
        ],
        validationChecklist: [
          'Resolved at least one `<RESOLVED_IPV4>` (`A`) and `<RESOLVED_IPV6>` (`AAAA`) record for `example.com`',
          'Identified the `<TTL_SECONDS>` value and which local/ISP recursive resolver answered on port `53`',
        ],
      },
      {
        id: 'task-2-curl-verbose-tls-handshake',
        title: '2. Inspect the full TCP + TLS 1.3 handshake, X.509 certificate, and HTTP/2 headers with curl',
        instructions:
          'Now run `curl -I -v https://example.com` (`-I` sends an HTTP `HEAD` request so only headers print; `-v` prints connection, TLS handshake, certificate, and framing diagnostics).\n\nRead `curl`’s three prefix symbols carefully:\n- `*` = Connection, TCP socket, TLS handshake, ALPN, and X.509 certificate diagnostics\n- `>` = Outbound HTTP request headers sent *inside* the encrypted TLS tunnel\n- `<` = Inbound HTTP response status and headers received from the server',
        commands: [
          {
            command: 'curl -I -v https://example.com',
            platform: 'bash',
            description: 'Trace TCP connection, TLS 1.3 handshake, ALPN negotiation, server X.509 certificate metadata, and HTTP response headers.',
            platformVariants: {
              bash: 'curl -I -v https://example.com',
              powershell: 'curl.exe -I -v https://example.com',
            },
            expectedOutput:
              '* Host example.com:443 was resolved.\n* Trying <RESOLVED_IP>:443...\n* Connected to example.com (<RESOLVED_IP>) port 443\n* ALPN: curl offers h2,http/1.1\n* TLSv1.3 (OUT), TLS handshake, Client hello (1):\n* TLSv1.3 (IN), TLS handshake, Server hello (2):\n* TLSv1.3 (IN), TLS handshake, Encrypted Extensions (8):\n* TLSv1.3 (IN), TLS handshake, Certificate (11):\n* TLSv1.3 (IN), TLS handshake, CERT verify (15):\n* TLSv1.3 (IN), TLS handshake, Finished (20):\n* SSL connection using TLSv1.3 / <AEAD_CIPHER_SUITE>\n* ALPN: server accepted h2\n* Server certificate:\n*  subject: <CERT_SUBJECT>\n*  start date: <CERT_START_DATE>\n*  expire date: <CERT_EXPIRY_DATE>\n*  subjectAltName: host "example.com" matched cert\'s "<SAN_PATTERN>"\n*  issuer: <ISSUING_INTERMEDIATE_CA>\n*  SSL certificate verify ok.\n> HEAD / HTTP/2\n> Host: example.com\n> User-Agent: curl/<CURL_VERSION>\n> Accept: */*\n<\n< HTTP/2 200\n< content-type: text/html\n< cache-control: <CACHE_DIRECTIVES>',
          },
        ],
        hints: [
          'Windows PowerShell critical tip: Always type `curl.exe` (including `.exe`)! In Windows PowerShell 5.1, bare `curl` without `.exe` is an alias for `Invoke-WebRequest`, which rejects `-I -v` flags.',
          'Trace the exact sequence in the `*` lines: `Connected to ... port 443` is Layer 4 TCP 3-way handshake completion; `Client hello (1)` → `Server hello (2)` → `CERT verify (15)` → `Finished (20)` is the 1-RTT TLS 1.3 handshake; and `ALPN: server accepted h2` negotiated HTTP/2 before `> HEAD / HTTP/2` was ever transmitted!',
        ],
        validationChecklist: [
          'Located `* Connected to example.com (<RESOLVED_IP>) port 443` confirming the Layer 4 TCP 3-way handshake succeeded first',
          'Verified the negotiated TLS version and AEAD cipher (`TLSv1.3 / TLS_AES_...` or `TLS_CHACHA20_...`), `ALPN` protocol (`h2` or `http/1.1`), `subjectAltName` match, `issuer` CA, and `SSL certificate verify ok.`',
          'Distinguished outbound request headers (`> HEAD / ...`, `> Host: example.com`) from inbound response headers (`< HTTP/2 200`, `< content-type`, `< cache-control` / `etag`)',
        ],
      },
      {
        id: 'task-3-compare-cleartext-http-vs-https-timing',
        title: '3. Measure per-phase latency breakdown (DNS vs. TCP vs. TLS vs. TTFB)',
        instructions:
          'Use `curl`’s built-in `-w` (`--write-out`) timing variables to measure exactly how many milliseconds your request spent in **DNS resolution**, **TCP 3-way handshake**, **TLS 1.3 handshake**, and **Server/Edge Time-to-First-Byte (`starttransfer`)**!',
        commands: [
          {
            command:
              'curl -s -o /dev/null -w "DNS Lookup:    %{time_namelookup}s\\nTCP Connect:   %{time_connect}s\\nTLS Handshake: %{time_appconnect}s\\nFirst Byte:    %{time_starttransfer}s\\nTotal Time:    %{time_total}s\\nHTTP Status:   %{http_code} (HTTP/%{http_version})\\n" https://example.com',
            platform: 'bash',
            description: 'Print cumulative cumulative connection milestones in seconds from DNS lookup through TLS `appconnect` and HTTP first byte.',
            platformVariants: {
              bash: 'curl -s -o /dev/null -w "DNS Lookup:    %{time_namelookup}s\\nTCP Connect:   %{time_connect}s\\nTLS Handshake: %{time_appconnect}s\\nFirst Byte:    %{time_starttransfer}s\\nTotal Time:    %{time_total}s\\nHTTP Status:   %{http_code} (HTTP/%{http_version})\\n" https://example.com',
              powershell:
                'curl.exe -s -o NUL -w "DNS Lookup:    %{time_namelookup}s`nTCP Connect:   %{time_connect}s`nTLS Handshake: %{time_appconnect}s`nFirst Byte:    %{time_starttransfer}s`nTotal Time:    %{time_total}s`nHTTP Status:   %{http_code} (HTTP/%{http_version})`n" https://example.com',
            },
            expectedOutput:
              'DNS Lookup:    <DNS_SEC>s\nTCP Connect:   <TCP_SEC>s\nTLS Handshake: <TLS_SEC>s\nFirst Byte:    <TTFB_SEC>s\nTotal Time:    <TOTAL_SEC>s\nHTTP Status:   200 (HTTP/2)',
          },
        ],
        hints: [
          '`curl` timestamps are cumulative from `t = 0`: `time_connect - time_namelookup` is your pure 1-RTT TCP `SYN → SYN-ACK` time to the nearest CDN edge PoP, and `time_appconnect - time_connect` is your 1-RTT TLS 1.3 handshake + local X.509 verification time!',
          'Try running the exact same command against unencrypted `http://example.com` and notice `TLS Handshake: 0.000000s`!',
        ],
        validationChecklist: [
          'Measured cumulative timestamps for `time_namelookup`, `time_connect`, `time_appconnect`, and `time_starttransfer`',
          'Confirmed `time_appconnect > time_connect` on `https://example.com`, proving TLS 1.3 runs on top of the established TCP connection in ~1 additional RTT',
        ],
      },
    ],
    troubleshooting: [
      {
        id: 'ts-powershell-curl-alias',
        symptom: '`Invoke-WebRequest : Parameter cannot be found that matches parameter name \'v\'` on Windows PowerShell',
        likelyCause:
          'Windows PowerShell 5.1 defines `curl` as a built-in shell alias for `Invoke-WebRequest` instead of invoking native `C:\\Windows\\System32\\curl.exe`.',
        diagnosticCommand: 'Get-Command curl, curl.exe | Select-Object Name, CommandType, Source',
        resolution:
          'Run `curl.exe -I -v https://example.com` (explicitly keeping the `.exe` suffix) or use PowerShell 7 (`pwsh`), which removed the conflicting alias.',
      },
      {
        id: 'ts-dig-not-installed',
        symptom: '`dig: command not found` on minimal Ubuntu/Debian/Alpine or Git Bash',
        likelyCause: '`dig` ships in `dnsutils` (`bind9-dnsutils` on Debian/Ubuntu, `bind-tools` on Alpine) rather than minimal base images.',
        diagnosticCommand: 'command -v nslookup || command -v getent',
        resolution:
          'Use the built-in `nslookup -type=A example.com` fallback (or `getent ahosts example.com` on Linux) without installing any packages.',
      },
      {
        id: 'ts-corporate-tls-inspection',
        symptom: '`issuer:` in `curl -I -v` shows your employer’s internal Security/Proxy CA instead of DigiCert / Let’s Encrypt, or `curl` reports `self-signed certificate in certificate chain`',
        likelyCause:
          'Enterprise networks with TLS-inspecting forward proxies terminate outbound TLS at the corporate gateway and re-sign certificates using an enterprise Root CA installed in the OS keychain (which CLI `curl` / custom CA bundles might not load automatically).',
        diagnosticSteps: [
          'Inspect the `* issuer:` line in `curl -I -v https://example.com` to confirm whether an enterprise proxy CA issued the leaf certificate.',
          'Check `env | grep -iE "proxy|ssl_cert"` (Bash) or `netsh winhttp show proxy` (PowerShell).',
        ],
        resolution:
          'On Windows/macOS corporate machines where `curl` lacks the OS enterprise Root store, pass `--ssl-no-revoke` / native OS backend or inspect the certificate chain in `openssl s_client -connect example.com:443 -servername example.com </dev/null` while never using `-k` (`--insecure`) in production code!',
      },
    ],
    cleanupInstructions:
      'No cleanup is required. Every DNS query and `curl` `HEAD`/`GET` request in this lab is stateless, read-only, and leaves zero persistent files or configuration changes on your machine.',
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-http-https-tls-and-websockets': httpAndWebsocketsLesson,
    'net-tls-handshake-and-certificate-validation': tlsHandshakeAndPkiLesson,
  },
  labs: {
    'net-lab-dns-and-curl-tls': dnsAndCurlTlsLab,
  },
  simulations: {},
};

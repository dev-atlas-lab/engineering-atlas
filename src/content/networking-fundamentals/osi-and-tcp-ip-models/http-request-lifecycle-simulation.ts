import type {
  SimulationDefinition,
  SimulationParams,
  SimulationStep,
} from '../../../engines/simulation/types';

export type ProtocolSchemeOption = 'https' | 'http';
export type LifecycleFailureInjection =
  | 'none'
  | 'dns-timeout'
  | 'tls-cert-expired'
  | 'http-502-upstream';

export type LifecycleStageId =
  | 'initial'
  | 'dns-lookup'
  | 'gateway-arp'
  | 'tcp-handshake'
  | 'tls-handshake'
  | 'http-request'
  | 'router-hop'
  | 'server-decapsulation'
  | 'http-response';

export interface WireExchangeSummary {
  readonly stageId: LifecycleStageId;
  readonly direction: 'client→resolver' | 'resolver→client' | 'client→lan' | 'gateway→client' | 'client↔server' | 'client→router' | 'router→server' | 'server→client' | 'local-cache' | 'blocked';
  readonly activeOsiLayers: string;
  readonly l2Summary: string;
  readonly l3Summary: string;
  readonly l4Summary: string;
  readonly upperPayloadSummary: string;
  readonly wireVisibilityNote: string;
}

export interface LifecycleFailureDetail {
  readonly code: Exclude<LifecycleFailureInjection, 'none'>;
  readonly failedStage: LifecycleStageId;
  readonly osiLayer: string;
  readonly headline: string;
  readonly diagnosticHint: string;
}

export interface HttpRequestLifecycleState {
  readonly protocolScheme: ProtocolSchemeOption;
  readonly failureInjection: LifecycleFailureInjection;
  readonly arpAndDnsWarm: boolean;
  readonly stage: LifecycleStageId;
  readonly resolvedServerIp: string | null;
  readonly resolvedGatewayMac: string | null;
  readonly tcpState: 'CLOSED' | 'SYN_SENT' | 'ESTABLISHED' | 'CLOSED_ABORTED';
  readonly tlsState: 'NOT_APPLICABLE' | 'PENDING' | 'HANDSHAKING' | 'ESTABLISHED_TLS13' | 'ALERT_CERT_EXPIRED';
  readonly httpStatus: 200 | 502 | null;
  readonly wirePacketsEmitted: number;
  readonly currentExchange: WireExchangeSummary;
  readonly failure: LifecycleFailureDetail | null;
  readonly completedHealthy200: boolean;
  readonly timelineNotes: readonly string[];
}

const CLIENT_IP = '10.0.1.44';
const GATEWAY_IP = '10.0.1.1';
const DNS_RESOLVER_IP = '192.0.2.53';
const SERVER_IP = '198.51.100.42';
const CLIENT_MAC = '02:42:0a:00:01:2c';
const GATEWAY_MAC = '00:1c:73:aa:bb:01';
const EDGE_EGRESS_MAC = '00:1c:73:ff:10:09';
const SERVER_MAC = '02:42:c6:33:64:2a';

interface NormalizedLifecycleParams {
  readonly protocolScheme: ProtocolSchemeOption;
  readonly failureInjection: LifecycleFailureInjection;
  readonly arpAndDnsWarm: boolean;
}

export function normalizeLifecycleParams(params: SimulationParams): NormalizedLifecycleParams {
  const protocolScheme: ProtocolSchemeOption = params.protocolScheme === 'http' ? 'http' : 'https';
  const rawFailure = params.failureInjection;
  const failureInjection: LifecycleFailureInjection =
    rawFailure === 'dns-timeout' ||
    rawFailure === 'tls-cert-expired' ||
    rawFailure === 'http-502-upstream'
      ? rawFailure
      : 'none';
  const arpAndDnsWarm = Boolean(params.arpAndDnsWarm);

  return { protocolScheme, failureInjection, arpAndDnsWarm };
}

function abortedExchange(
  stageId: LifecycleStageId,
  reason: string,
): WireExchangeSummary {
  return {
    stageId,
    direction: 'blocked',
    activeOsiLayers: 'None (halted by prior layer failure)',
    l2Summary: 'No Ethernet frame transmitted',
    l3Summary: 'No IP packet transmitted',
    l4Summary: 'No socket transport activity',
    upperPayloadSummary: reason,
    wireVisibilityNote:
      'In a real pcap capture, no packets for this stage appear on the wire because an earlier prerequisite step failed.',
  };
}

function createInitialState(params: SimulationParams): HttpRequestLifecycleState {
  const cfg = normalizeLifecycleParams(params);
  const url = `${cfg.protocolScheme}://api.atlas.example/v1/deployments`;
  return {
    protocolScheme: cfg.protocolScheme,
    failureInjection: cfg.failureInjection,
    arpAndDnsWarm: cfg.arpAndDnsWarm,
    stage: 'initial',
    resolvedServerIp: null,
    resolvedGatewayMac: null,
    tcpState: 'CLOSED',
    tlsState: cfg.protocolScheme === 'https' ? 'PENDING' : 'NOT_APPLICABLE',
    httpStatus: null,
    wirePacketsEmitted: 0,
    currentExchange: {
      stageId: 'initial',
      direction: 'local-cache',
      activeOsiLayers: 'L7 User-Space Call',
      l2Summary: 'Pending route & neighbor lookup',
      l3Summary: `Source IP ${CLIENT_IP} → Destination IP unknown (hostname api.atlas.example)`,
      l4Summary: `Target port ${cfg.protocolScheme === 'https' ? '443/TCP' : '80/TCP'} (socket not yet opened)`,
      upperPayloadSummary: `Browser / HTTP client prepares request to ${url}`,
      wireVisibilityNote:
        'Before any HTTP byte can hit the wire, the OS and client must resolve the hostname, discover the local gateway MAC, open TCP, and (for HTTPS) complete TLS.',
    },
    failure: null,
    completedHealthy200: false,
    timelineNotes: [
      `Initialized walkthrough for ${url} (caches: ${cfg.arpAndDnsWarm ? 'warm' : 'cold'}, fault: ${cfg.failureInjection}).`,
    ],
  };
}

function buildSteps(params: SimulationParams): SimulationStep<HttpRequestLifecycleState>[] {
  const cfg = normalizeLifecycleParams(params);
  const dstPort = cfg.protocolScheme === 'https' ? 443 : 80;

  return [
    {
      id: 'dns-lookup',
      label: '1. DNS Resolution (api.atlas.example → IP)',
      description:
        cfg.failureInjection === 'dns-timeout'
          ? 'DNS cache TTL expired; client sends UDP/53 A-record queries to 192.0.2.53, which time out without response (EAI_AGAIN).'
          : cfg.arpAndDnsWarm
            ? `OS stub resolver finds a warm cache entry for api.atlas.example → ${SERVER_IP} (TTL=240s remaining); 0 wire packets sent.`
            : `Client sends UDP/53 query to recursive resolver ${DNS_RESOLVER_IP} and receives A record ${SERVER_IP}.`,
      apply: (state) => {
        if (cfg.failureInjection === 'dns-timeout') {
          const failure: LifecycleFailureDetail = {
            code: 'dns-timeout',
            failedStage: 'dns-lookup',
            osiLayer: 'L7 Application (DNS over L4 UDP/53)',
            headline: 'DNS Query Timed Out — Cannot Resolve api.atlas.example',
            diagnosticHint:
              'Test with `dig @192.0.2.53 api.atlas.example +trace` and verify `/etc/resolv.conf` + UDP/TCP 53 firewall rules.',
          };
          return {
            ...state,
            stage: 'dns-lookup',
            resolvedServerIp: null,
            wirePacketsEmitted: state.wirePacketsEmitted + 3, // initial + 2 retries
            failure,
            currentExchange: {
              stageId: 'dns-lookup',
              direction: 'client→resolver',
              activeOsiLayers: 'L7 DNS · L4 UDP · L3 IPv4 · L2 Ethernet',
              l2Summary: `${CLIENT_MAC} → ${GATEWAY_MAC} (EtherType 0x0800)`,
              l3Summary: `${CLIENT_IP} → ${DNS_RESOLVER_IP} (Proto=17 UDP, TTL=64)`,
              l4Summary: 'UDP 55120 → 53 (3 attempts, 0 replies)',
              upperPayloadSummary: 'DNS Query ID 0x8b12: A? api.atlas.example → TIMEOUT',
              wireVisibilityNote:
                'In pcap: three outbound Standard Query packets spaced by retry backoff (e.g. 1s, 2s) with zero matching response packets. (Note: when ARP is cold for an off-subnet resolver like 192.0.2.53, gateway ARP fires before the first DNS frame; Stage 2 isolates gateway ARP for inspection.)',
            },
            timelineNotes: [
              ...state.timelineNotes,
              'Stage 1 FAILED: UDP/53 DNS query timed out after 3 attempts; client never learns destination IP.',
            ],
          };
        }

        if (cfg.arpAndDnsWarm) {
          return {
            ...state,
            stage: 'dns-lookup',
            resolvedServerIp: SERVER_IP,
            currentExchange: {
              stageId: 'dns-lookup',
              direction: 'local-cache',
              activeOsiLayers: 'L7 OS Stub Resolver Cache',
              l2Summary: '0 frames emitted (served from memory)',
              l3Summary: `Resolved api.atlas.example → ${SERVER_IP}`,
              l4Summary: 'UDP/53 socket bypassed',
              upperPayloadSummary: `Cached DNS A record: api.atlas.example = ${SERVER_IP} (TTL 240s)`,
              wireVisibilityNote:
                'In pcap: zero port-53 packets appear when the OS or browser DNS cache is warm — a classic surprise when debugging with tcpdump.',
            },
            timelineNotes: [
              ...state.timelineNotes,
              `Stage 1: Warm DNS cache returned ${SERVER_IP} with 0 wire packets.`,
            ],
          };
        }

        return {
          ...state,
          stage: 'dns-lookup',
          resolvedServerIp: SERVER_IP,
          wirePacketsEmitted: state.wirePacketsEmitted + 2,
          currentExchange: {
            stageId: 'dns-lookup',
            direction: 'resolver→client',
            activeOsiLayers: 'L7 DNS · L4 UDP · L3 IPv4 · L2 Ethernet',
            l2Summary: `${GATEWAY_MAC} → ${CLIENT_MAC} (EtherType 0x0800)`,
            l3Summary: `${DNS_RESOLVER_IP} → ${CLIENT_IP} (Proto=17 UDP)`,
            l4Summary: 'UDP 53 → 55120 (Len=68 B)',
            upperPayloadSummary: `DNS Response ID 0x8b12: NOERROR, A ${SERVER_IP} (TTL=300)`,
            wireVisibilityNote:
              'In pcap: modern Linux clients often fire A (IPv4) and AAAA (IPv6) queries in parallel over UDP/53. (If gateway ARP is cold when querying off-subnet resolver 192.0.2.53, ARP resolves 10.0.1.1 first; Stage 2 isolates gateway ARP cleanly.)',
          },
          timelineNotes: [
            ...state.timelineNotes,
            `Stage 1: Cold DNS lookup resolved api.atlas.example → ${SERVER_IP} (2 UDP packets).`,
          ],
        };
      },
    },
    {
      id: 'gateway-arp',
      label: '2. Route Lookup & Default Gateway ARP',
      description: `Client compares ${SERVER_IP} against local subnet 10.0.1.0/24 — off-subnet! It resolves the MAC of default gateway ${GATEWAY_IP} (never the remote server’s MAC).`,
      apply: (state) => {
        if (state.failure) {
          return {
            ...state,
            stage: 'gateway-arp',
            currentExchange: abortedExchange(
              'gateway-arp',
              'Skipped — cannot perform routing or ARP lookup without a destination IP address.',
            ),
            timelineNotes: [
              ...state.timelineNotes,
              'Stage 2 SKIPPED: No destination IP available after DNS timeout.',
            ],
          };
        }

        if (cfg.arpAndDnsWarm) {
          return {
            ...state,
            stage: 'gateway-arp',
            resolvedGatewayMac: GATEWAY_MAC,
            currentExchange: {
              stageId: 'gateway-arp',
              direction: 'local-cache',
              activeOsiLayers: 'L2/L3 Neighbor Cache (ARP Table)',
              l2Summary: `Neighbor ${GATEWAY_IP} → ${GATEWAY_MAC} (State: REACHABLE)`,
              l3Summary: `Route match: default via ${GATEWAY_IP} dev eth0`,
              l4Summary: 'Not applicable (ARP operates between L2 and L3)',
              upperPayloadSummary: '0 ARP frames sent; gateway MAC read from kernel neighbor table.',
              wireVisibilityNote:
                'In pcap: ARP frames only appear when the neighbor cache entry is cold or transitions to STALE/PROBE.',
            },
            timelineNotes: [
              ...state.timelineNotes,
              `Stage 2: Warm ARP table supplied gateway MAC ${GATEWAY_MAC} with 0 wire frames.`,
            ],
          };
        }

        return {
          ...state,
          stage: 'gateway-arp',
          resolvedGatewayMac: GATEWAY_MAC,
          wirePacketsEmitted: state.wirePacketsEmitted + 2,
          currentExchange: {
            stageId: 'gateway-arp',
            direction: 'gateway→client',
            activeOsiLayers: 'L2 Ethernet + ARP (EtherType 0x0806)',
            l2Summary: `Broadcast Request ff:ff:ff:ff:ff:ff → Unicast Reply ${GATEWAY_MAC} → ${CLIENT_MAC}`,
            l3Summary: `Target Protocol Address: ${GATEWAY_IP} (gateway IP, NOT ${SERVER_IP})`,
            l4Summary: 'None — ARP has no IP or TCP/UDP header',
            upperPayloadSummary: `ARP Reply: ${GATEWAY_IP} is-at ${GATEWAY_MAC}`,
            wireVisibilityNote:
              'In pcap: filter with `arp` — notice ARP asks for 10.0.1.1 (local router), never 198.51.100.42.',
          },
          timelineNotes: [
            ...state.timelineNotes,
            `Stage 2: ARP broadcast/reply resolved gateway ${GATEWAY_IP} → ${GATEWAY_MAC} (2 frames).`,
          ],
        };
      },
    },
    {
      id: 'tcp-handshake',
      label: `3. TCP 3-Way Handshake (SYN → SYN-ACK → ACK on :${dstPort})`,
      description: `Client and server synchronize sequence numbers and window scaling over ${CLIENT_IP}:52410 ↔ ${SERVER_IP}:${dstPort}.`,
      apply: (state) => {
        if (state.failure) {
          return {
            ...state,
            stage: 'tcp-handshake',
            currentExchange: abortedExchange(
              'tcp-handshake',
              'Skipped — connect() syscall never invoked because hostname resolution failed.',
            ),
            timelineNotes: [...state.timelineNotes, 'Stage 3 SKIPPED: Prior DNS failure.'],
          };
        }

        return {
          ...state,
          stage: 'tcp-handshake',
          tcpState: 'ESTABLISHED',
          wirePacketsEmitted: state.wirePacketsEmitted + 3,
          currentExchange: {
            stageId: 'tcp-handshake',
            direction: 'client↔server',
            activeOsiLayers: 'L4 TCP · L3 IPv4 · L2 Ethernet · L1 Physical',
            l2Summary: `${CLIENT_MAC} ↔ ${GATEWAY_MAC} on client LAN`,
            l3Summary: `${CLIENT_IP} ↔ ${SERVER_IP} (Proto=6 TCP, DF=1)`,
            l4Summary: `52410 ↔ ${dstPort} | [SYN Seq=0] → [SYN,ACK Seq=0 Ack=1] → [ACK Seq=1 Ack=1] (MSS=1460)`,
            upperPayloadSummary: '0 B application data — pure kernel transport state establishment',
            wireVisibilityNote:
              'In pcap: Wireshark shows relative Seq=0/Ack=1 by default; raw wire headers carry 32-bit randomized Initial Sequence Numbers (ISNs).',
          },
          timelineNotes: [
            ...state.timelineNotes,
            `Stage 3: TCP 3-way handshake completed on port ${dstPort} (3 segments; socket ESTABLISHED).`,
          ],
        };
      },
    },
    {
      id: 'tls-handshake',
      label:
        cfg.protocolScheme === 'https'
          ? '4. TLS 1.3 Handshake (ClientHello, Key Share & Cert Verify)'
          : '4. TLS Layer Bypassed (Plaintext HTTP Mode)',
      description:
        cfg.protocolScheme === 'http'
          ? 'Plaintext HTTP runs directly atop TCP port 80 — no TLS negotiation, no server authentication, and no payload encryption.'
          : cfg.failureInjection === 'tls-cert-expired'
            ? 'Server presents an expired X.509 leaf certificate; client aborts with TLS fatal alert certificate_expired (45) before sending HTTP headers.'
            : 'Client and server complete a 1-RTT TLS 1.3 handshake using ephemeral ECDHE (X25519), SNI api.atlas.example, and server certificate verification.',
      apply: (state) => {
        if (state.failure) {
          return {
            ...state,
            stage: 'tls-handshake',
            currentExchange: abortedExchange('tls-handshake', 'Skipped — no TCP connection exists.'),
            timelineNotes: [...state.timelineNotes, 'Stage 4 SKIPPED: Prior DNS failure.'],
          };
        }

        if (cfg.protocolScheme === 'http') {
          return {
            ...state,
            stage: 'tls-handshake',
            tlsState: 'NOT_APPLICABLE',
            currentExchange: {
              stageId: 'tls-handshake',
              direction: 'local-cache',
              activeOsiLayers: 'None (HTTP/1.1 skips L6 TLS)',
              l2Summary: '0 TLS frames emitted',
              l3Summary: `${CLIENT_IP} ↔ ${SERVER_IP} (TCP/80 already ESTABLISHED)`,
              l4Summary: 'TCP stream ready for cleartext HTTP bytes',
              upperPayloadSummary:
                'Security warning: No TLS handshake — cookies, bearer tokens, and bodies travel in cleartext.',
              wireVisibilityNote:
                'In pcap: TCP port 80 transitions straight from the 3rd handshake ACK to readable ASCII `GET /...`.',
            },
            timelineNotes: [
              ...state.timelineNotes,
              'Stage 4: Plaintext HTTP selected — TLS handshake skipped (unencrypted channel).',
            ],
          };
        }

        if (cfg.failureInjection === 'tls-cert-expired') {
          const failure: LifecycleFailureDetail = {
            code: 'tls-cert-expired',
            failedStage: 'tls-handshake',
            osiLayer: 'L6 Presentation / Session Security (TLS 1.3 over healthy L4 TCP)',
            headline: 'TLS Fatal Alert (45): Server X.509 Certificate Expired',
            diagnosticHint:
              'Inspect certificate dates with `openssl s_client -connect api.atlas.example:443 -servername api.atlas.example 2>/dev/null | openssl x509 -noout -dates`.',
          };
          return {
            ...state,
            stage: 'tls-handshake',
            tcpState: 'CLOSED_ABORTED',
            tlsState: 'ALERT_CERT_EXPIRED',
            wirePacketsEmitted: state.wirePacketsEmitted + 4,
            failure,
            currentExchange: {
              stageId: 'tls-handshake',
              direction: 'client↔server',
              activeOsiLayers: 'L6 TLS 1.3 · L4 TCP · L3 IPv4 · L2 Ethernet',
              l2Summary: `${CLIENT_MAC} ↔ ${GATEWAY_MAC}`,
              l3Summary: `${CLIENT_IP} ↔ ${SERVER_IP}`,
              l4Summary: 'TCP 52410 ↔ 443 (followed by TLS Alert + TCP FIN,ACK)',
              upperPayloadSummary:
                'ClientHello (SNI=api.atlas.example) → ServerHello + Expired Cert (notAfter=2025-01-15) → Client Fatal Alert: certificate_expired',
              wireVisibilityNote:
                'In pcap: TCP 3-way handshake succeeds cleanly! In TLS 1.3, the server Certificate is already encrypted after ServerHello, so Wireshark shows opaque Application Data records followed by an encrypted Alert and TCP FIN.',
            },
            timelineNotes: [
              ...state.timelineNotes,
              'Stage 4 FAILED: Client rejected expired server X.509 certificate and closed TCP connection before sending HTTP request.',
            ],
          };
        }

        return {
          ...state,
          stage: 'tls-handshake',
          tlsState: 'ESTABLISHED_TLS13',
          wirePacketsEmitted: state.wirePacketsEmitted + 3,
          currentExchange: {
            stageId: 'tls-handshake',
            direction: 'client↔server',
            activeOsiLayers: 'L6 TLS 1.3 · L4 TCP · L3 IPv4 · L2 Ethernet',
            l2Summary: `${CLIENT_MAC} ↔ ${GATEWAY_MAC}`,
            l3Summary: `${CLIENT_IP} ↔ ${SERVER_IP}`,
            l4Summary: 'TCP 52410 ↔ 443 [PSH, ACK]',
            upperPayloadSummary:
              'ClientHello (SNI=api.atlas.example, X25519, ALPN=http/1.1) → ServerHello + {EncryptedExtensions, Certificate, CertificateVerify, Finished} → Client {Finished}',
            wireVisibilityNote:
              'In pcap: ClientHello SNI is visible in plaintext (unless ECH is used), while TLS 1.3 encrypts the server certificate and all subsequent records.',
          },
          timelineNotes: [
            ...state.timelineNotes,
            'Stage 4: TLS 1.3 1-RTT handshake established AEAD session keys (TLS_AES_128_GCM_SHA256).',
          ],
        };
      },
    },
    {
      id: 'http-request',
      label: '5. HTTP GET Request Encapsulation (L7 → L1)',
      description: `Client formats GET /v1/deployments, ${cfg.protocolScheme === 'https' ? 'encrypts it inside a TLS 1.3 record, ' : ''}and encapsulates it down TCP, IPv4, and Ethernet.`,
      apply: (state) => {
        if (state.failure) {
          return {
            ...state,
            stage: 'http-request',
            currentExchange: abortedExchange(
              'http-request',
              `Blocked — HTTP request never transmitted due to ${state.failure.code}.`,
            ),
            timelineNotes: [
              ...state.timelineNotes,
              `Stage 5 BLOCKED: Protecting application state — 0 HTTP bytes sent (${state.failure.code}).`,
            ],
          };
        }

        return {
          ...state,
          stage: 'http-request',
          wirePacketsEmitted: state.wirePacketsEmitted + 1,
          currentExchange: {
            stageId: 'http-request',
            direction: 'client→router',
            activeOsiLayers:
              cfg.protocolScheme === 'https'
                ? 'L7 HTTP · L6 TLS 1.3 · L4 TCP · L3 IPv4 · L2 Ethernet · L1 Bits'
                : 'L7 HTTP · L4 TCP · L3 IPv4 · L2 Ethernet · L1 Bits',
            l2Summary: `SrcMAC ${CLIENT_MAC} → DstMAC ${GATEWAY_MAC} (LAN Gateway)`,
            l3Summary: `SrcIP ${CLIENT_IP} → DstIP ${SERVER_IP} (TTL=64, DF=1)`,
            l4Summary: `TCP 52410 → ${dstPort} [PSH, ACK] Seq=${cfg.protocolScheme === 'https' ? 184 : 1} Len=${cfg.protocolScheme === 'https' ? 238 : 216}`,
            upperPayloadSummary:
              cfg.protocolScheme === 'https'
                ? 'TLS 0x17 Ciphertext wrapping: GET /v1/deployments HTTP/1.1 | Host: api.atlas.example | Authorization: Bearer ***'
                : 'Cleartext ASCII: GET /v1/deployments HTTP/1.1 | Host: api.atlas.example | Authorization: Bearer eyJ... (exposed on wire!)',
            wireVisibilityNote:
              cfg.protocolScheme === 'https'
                ? 'In pcap: packet capture shows only opaque TLS Application Data hex unless `SSLKEYLOGFILE` session secrets are loaded into Wireshark.'
                : 'In pcap: "Follow TCP Stream" reveals every HTTP header, cookie, and bearer token in plain text.',
          },
          timelineNotes: [
            ...state.timelineNotes,
            `Stage 5: Sent encapsulated HTTP GET request toward ${SERVER_IP}:${dstPort}.`,
          ],
        };
      },
    },
    {
      id: 'router-hop',
      label: '6. Transit Router Forwarding (L2 Rewrite & TTL Decrement)',
      description:
        'Routers strip incoming Ethernet headers, match the longest IP prefix in the FIB, decrement TTL, and attach new next-hop Ethernet frames.',
      apply: (state) => {
        if (state.failure) {
          return {
            ...state,
            stage: 'router-hop',
            currentExchange: abortedExchange('router-hop', 'No HTTP request packet in transit.'),
            timelineNotes: [...state.timelineNotes, 'Stage 6 SKIPPED: No HTTP packet to route.'],
          };
        }

        return {
          ...state,
          stage: 'router-hop',
          currentExchange: {
            stageId: 'router-hop',
            direction: 'router→server',
            activeOsiLayers: 'L1 Physical · L2 Data Link · L3 Network (Routers do NOT open L4–L7)',
            l2Summary: `Rewritten: SrcMAC ${EDGE_EGRESS_MAC} → DstMAC ${SERVER_MAC} + new FCS`,
            l3Summary: `Preserved IPs ${CLIENT_IP} → ${SERVER_IP} | TTL decremented 64 → 62 across 2 router hops`,
            l4Summary: `Unchanged TCP 52410 → ${dstPort} (untouched by pure IP routing)`,
            upperPayloadSummary: 'Payload untouched in transit across core/edge routers',
            wireVisibilityNote:
              'In pcap: capturing on the server NIC vs. client NIC shows identical IP/TCP Seq numbers, lower IPv4 TTL, and completely different Ethernet MAC addresses.',
          },
          timelineNotes: [
            ...state.timelineNotes,
            `Stage 6: Routers forwarded packet to server segment (MACs rewritten, TTL 64→62, IPs/ports intact).`,
          ],
        };
      },
    },
    {
      id: 'server-decapsulation',
      label: '7. Server Decapsulation & Upstream Application Handling',
      description:
        cfg.failureInjection === 'http-502-upstream'
          ? 'Edge server cleanly decapsulates L1→L7, terminates TLS, parses GET /v1/deployments, and hits TCP RST from dead internal app backend (:8080) → generates HTTP 502.'
          : 'Server NIC, kernel TCP/IP stack, TLS library, and HTTP server decapsulate L1→L7 and execute the /v1/deployments handler.',
      apply: (state) => {
        if (state.failure) {
          return {
            ...state,
            stage: 'server-decapsulation',
            currentExchange: abortedExchange(
              'server-decapsulation',
              'Server HTTP worker never invoked because connection halted earlier.',
            ),
            timelineNotes: [...state.timelineNotes, 'Stage 7 SKIPPED: No request reached HTTP handler.'],
          };
        }

        if (cfg.failureInjection === 'http-502-upstream') {
          const failure: LifecycleFailureDetail = {
            code: 'http-502-upstream',
            failedStage: 'server-decapsulation',
            osiLayer: 'L7 Reverse Proxy → Upstream L4 Backend Failure (Client↔Edge L1–L6 all healthy)',
            headline: 'HTTP 502 Bad Gateway — Edge Proxy Reached, Internal Upstream Refused Connection',
            diagnosticHint:
              'Client-to-ingress DNS, routing, TCP, and TLS are 100% healthy! Inspect reverse-proxy upstream logs and backend health on internal port 8080.',
          };
          return {
            ...state,
            stage: 'server-decapsulation',
            httpStatus: 502,
            failure,
            currentExchange: {
              stageId: 'server-decapsulation',
              direction: 'server→client',
              activeOsiLayers: 'L1→L7 Decapsulation at Edge Proxy; Internal Upstream TCP RST',
              l2Summary: `Verified server NIC frame (${SERVER_MAC})`,
              l3Summary: `Delivered to ${SERVER_IP}`,
              l4Summary: `Accepted on socket :${dstPort}; internal proxy→10.240.0.18:8080 returned [RST, ACK]`,
              upperPayloadSummary:
                'Edge reverse proxy synthesizes `HTTP/1.1 502 Bad Gateway` error response.',
              wireVisibilityNote:
                'In pcap on client: client↔edge TCP and TLS look completely error-free — proving the outage lives behind the reverse proxy, not on the client network!',
            },
            timelineNotes: [
              ...state.timelineNotes,
              'Stage 7 UPSTREAM FAULT: Edge proxy parsed request, received TCP RST from internal app upstream, and prepared HTTP 502.',
            ],
          };
        }

        return {
          ...state,
          stage: 'server-decapsulation',
          httpStatus: 200,
          currentExchange: {
            stageId: 'server-decapsulation',
            direction: 'server→client',
            activeOsiLayers:
              cfg.protocolScheme === 'https'
                ? 'L1 → L2 → L3 → L4 → L6 TLS Decrypt → L7 HTTP Router'
                : 'L1 → L2 → L3 → L4 → L7 HTTP Router',
            l2Summary: `Stripped Ethernet II header + verified CRC-32 FCS`,
            l3Summary: `Validated IPv4 header (${SERVER_IP}, TTL=62)`,
            l4Summary: `Demultiplexed TCP segment to listening socket :${dstPort}; sent TCP ACK`,
            upperPayloadSummary:
              'Application handler executed `GET /v1/deployments` → serialized JSON response (200 OK).',
            wireVisibilityNote:
              'In pcap: large responses are split across multiple 1460-byte MSS TCP segments rather than one giant packet.',
          },
          timelineNotes: [
            ...state.timelineNotes,
            'Stage 7: Server decapsulated L1→L7 and generated 200 OK JSON payload.',
          ],
        };
      },
    },
    {
      id: 'http-response',
      label: '8. HTTP Response Journey Back to Client',
      description:
        'Server encapsulates the HTTP response down L7→L1, routers forward it back to the client subnet, and the client decapsulates L1→L7.',
      apply: (state) => {
        if (state.failure && state.failure.code !== 'http-502-upstream') {
          return {
            ...state,
            stage: 'http-response',
            completedHealthy200: false,
            currentExchange: abortedExchange(
              'http-response',
              `No HTTP response received — request aborted at ${state.failure.failedStage} (${state.failure.code}).`,
            ),
            timelineNotes: [
              ...state.timelineNotes,
              `Stage 8 TERMINAL: Request failed before HTTP response (${state.failure.code}).`,
            ],
          };
        }

        if (state.httpStatus === 502) {
          return {
            ...state,
            stage: 'http-response',
            completedHealthy200: false,
            wirePacketsEmitted: state.wirePacketsEmitted + 2, // response + client ACK
            currentExchange: {
              stageId: 'http-response',
              direction: 'server→client',
              activeOsiLayers:
                cfg.protocolScheme === 'https'
                  ? 'L7 HTTP 502 · L6 TLS 1.3 · L4 TCP · L3 IPv4 · L2 Ethernet'
                  : 'L7 HTTP 502 · L4 TCP · L3 IPv4 · L2 Ethernet',
              l2Summary: `${GATEWAY_MAC} → ${CLIENT_MAC} (delivered on client LAN)`,
              l3Summary: `${SERVER_IP} → ${CLIENT_IP} (TTL=62)`,
              l4Summary: `TCP ${dstPort} → 52410 [PSH, ACK] + Client [ACK]`,
              upperPayloadSummary:
                'HTTP/1.1 502 Bad Gateway | Content-Type: application/json | {"error":"upstream_connect_refused"}',
              wireVisibilityNote:
                'In pcap: network transport succeeded end-to-end (clean TCP ACKs), while the L7 HTTP status code reports upstream failure.',
            },
            timelineNotes: [
              ...state.timelineNotes,
              'Stage 8 TERMINAL: Client received valid HTTP 502 Bad Gateway response over healthy network transport.',
            ],
          };
        }

        return {
          ...state,
          stage: 'http-response',
          completedHealthy200: true,
          wirePacketsEmitted: state.wirePacketsEmitted + 2,
          currentExchange: {
            stageId: 'http-response',
            direction: 'server→client',
            activeOsiLayers:
              cfg.protocolScheme === 'https'
                ? 'L7 HTTP 200 · L6 TLS 1.3 · L4 TCP · L3 IPv4 · L2 Ethernet'
                : 'L7 HTTP 200 · L4 TCP · L3 IPv4 · L2 Ethernet',
            l2Summary: `${GATEWAY_MAC} → ${CLIENT_MAC} (final hop onto client NIC)`,
            l3Summary: `${SERVER_IP} → ${CLIENT_IP} (TTL=62)`,
            l4Summary: `TCP ${dstPort} → 52410 [PSH, ACK] + Client [ACK] (connection kept warm via keep-alive)`,
            upperPayloadSummary:
              'HTTP/1.1 200 OK | Content-Type: application/json | {"status":"healthy","deployments":3}',
            wireVisibilityNote:
              'In pcap: persistent HTTP keep-alive leaves the TCP/TLS session open for subsequent requests without repeating DNS, TCP, or TLS handshakes.',
          },
          timelineNotes: [
            ...state.timelineNotes,
            `Stage 8 COMPLETE: Client decapsulated HTTP 200 OK JSON response (${state.wirePacketsEmitted + 2} wire packets total).`,
          ],
        };
      },
    },
  ];
}

export function isHealthyEncryptedResponse(state: unknown): boolean {
  const s = state as HttpRequestLifecycleState;
  return Boolean(
    s &&
      s.stage === 'http-response' &&
      s.completedHealthy200 &&
      s.protocolScheme === 'https' &&
      s.tlsState === 'ESTABLISHED_TLS13',
  );
}

export function isFailureAccuratelyAttributed(state: unknown): boolean {
  const s = state as HttpRequestLifecycleState;
  if (!s || s.stage !== 'http-response') return false;
  if (s.failureInjection === 'none') {
    return s.completedHealthy200 && s.httpStatus === 200 && s.failure === null;
  }
  if (s.failureInjection === 'tls-cert-expired' && s.protocolScheme === 'http') {
    // Plaintext HTTP skips TLS, so TLS cert expiration does not trigger while unencrypted
    return s.completedHealthy200 && s.tlsState === 'NOT_APPLICABLE';
  }
  return !s.completedHealthy200 && s.failure !== null && s.failure.code === s.failureInjection;
}

export const httpRequestLifecycleSimulation: SimulationDefinition<HttpRequestLifecycleState> = {
  id: 'net-sim-http-request-lifecycle',
  title: 'End-to-End HTTP/HTTPS Request Packet Walkthrough',
  description:
    'Step chronologically through DNS, gateway ARP, TCP 3-way handshake, TLS 1.3 negotiation, HTTP GET encapsulation, router forwarding, server decapsulation, and HTTP response.',
  parameters: [
    {
      key: 'protocolScheme',
      label: 'Protocol Scheme',
      type: 'select',
      default: 'https',
      options: [
        { label: 'HTTPS (TLS 1.3 over TCP/443)', value: 'https' },
        { label: 'HTTP (Plaintext over TCP/80)', value: 'http' },
      ],
      description: 'Compare encrypted TLS 1.3 session setup and opaque records against cleartext HTTP.',
    },
    {
      key: 'failureInjection',
      label: 'Injected Layer Fault',
      type: 'select',
      default: 'none',
      options: [
        { label: 'None (Healthy 200 OK)', value: 'none' },
        { label: 'DNS Resolution Timeout (UDP/53)', value: 'dns-timeout' },
        { label: 'TLS Certificate Expired (Alert 45)', value: 'tls-cert-expired' },
        { label: 'HTTP 502 Bad Gateway (Upstream RST)', value: 'http-502-upstream' },
      ],
      description: 'Inject a failure at DNS, TLS, or reverse-proxy upstream to observe which stages still execute.',
    },
    {
      key: 'arpAndDnsWarm',
      label: 'Warm DNS & ARP Caches',
      type: 'boolean',
      default: false,
      description: 'Simulate cached OS DNS and neighbor entries so zero DNS/ARP packets hit the wire.',
    },
  ],
  createInitialState,
  steps: buildSteps,
};

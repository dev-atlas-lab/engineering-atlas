import type {
  ConceptContentModule,
  LabBody,
  LessonBody,
} from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const scenarios1To5Scene: SceneDefinition = {
  id: 'scene-net-failures-dns-routing-fw-transport',
  type: 'topology',
  title: 'Wire Signatures of DNS, Routing, Firewall/NACL, and Transport Failures',
  description:
    'Interactive five-state diagnostic topology contrasting healthy traffic against split-horizon DNS errors, missing subnet routes, stateless NACL ephemeral return drops (SYN-RECV), and immediate TCP RST refusals.',
  nodes: [
    {
      id: 'app-client',
      type: 'client',
      label: 'Client Service (10.20.1.15)',
      position: { x: 40, y: 190 },
      data: {
        ephemeralPort: '51420',
        tcpState: 'ESTABLISHED',
      },
      status: 'active',
    },
    {
      id: 'vpc-dns',
      type: 'server',
      label: 'Split-Horizon DNS (10.20.0.2)',
      position: { x: 220, y: 35 },
      data: {
        privateZone: 'db.internal -> 10.20.2.50',
        ttl: '60s',
      },
      status: 'active',
    },
    {
      id: 'subnet-router',
      type: 'gateway',
      label: 'VPC / Subnet Router',
      position: { x: 250, y: 210 },
      data: {
        routeTable: '10.20.0.0/16 -> local',
        arpState: 'REACHABLE',
      },
      status: 'active',
    },
    {
      id: 'security-controls',
      type: 'firewall',
      label: 'Subnet NACL + Security Group',
      position: { x: 460, y: 210 },
      data: {
        naclIn: 'ALLOW TCP 5432 from 10.20.1.0/24',
        naclOut: 'ALLOW TCP 1024-65535 to 10.20.1.0/24',
        sgIn: 'Stateful ALLOW TCP 5432',
      },
      status: 'active',
    },
    {
      id: 'db-server',
      type: 'database',
      label: 'DB Host (10.20.2.50:5432)',
      position: { x: 660, y: 210 },
      data: {
        socket: 'LISTEN 0.0.0.0:5432 (postgres)',
        tcpState: 'ESTABLISHED',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'e-dns',
      source: 'app-client',
      target: 'vpc-dns',
      label: 'DNS A query db.internal',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-client-router',
      source: 'app-client',
      target: 'subnet-router',
      label: 'TCP :51420 -> :5432',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-router-fw',
      source: 'subnet-router',
      target: 'security-controls',
      label: 'Routed IP packet',
      edgeType: 'network',
      flow: 'allow',
    },
    {
      id: 'e-fw-db-in',
      source: 'security-controls',
      target: 'db-server',
      label: 'Inbound SYN :5432',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-db-fw-out',
      source: 'db-server',
      target: 'security-controls',
      label: 'Return SYN-ACK -> :51420',
      edgeType: 'response',
      flow: 'allow',
    },
  ],
  boundaries: [
    {
      id: 'bnd-db-subnet',
      label: 'Private DB Subnet (10.20.2.0/24)',
      kind: 'network',
      nodeIds: ['security-controls', 'db-server'],
    },
  ],
  states: [
    {
      id: 'st-0-healthy',
      label: 'Baseline: Healthy L3–L7 Flow',
      description:
        'DNS resolves db.internal to private IP 10.20.2.50, the router forwards across subnets, NACL + stateful SG allow both :5432 inbound and ephemeral :51420 return, and postgres accepts the connection.',
    },
    {
      id: 'st-1-dns-wrong',
      label: 'Scenario 1: Wrong DNS Resolution',
      description:
        'Private DNS association is missing or stale: db.internal resolves to decommissioned IP 10.99.9.9 or public IP 203.0.113.8, sending TCP SYN packets toward the wrong destination entirely.',
      nodeOverrides: {
        'vpc-dns': {
          status: 'error',
          data: {
            privateZone: 'MISCONFIGURED -> returns 203.0.113.8!',
            ttl: '3600s cached',
          },
        },
        'app-client': {
          data: {
            ephemeralPort: '51420',
            tcpState: 'SYN-SENT (to wrong IP!)',
          },
        },
      },
      edgeOverrides: {
        'e-dns': {
          flow: 'deny',
          label: 'Returns wrong IP 203.0.113.8',
        },
        'e-client-router': {
          flow: 'blocked',
          label: 'SYN sent to wrong host -> timeout',
        },
      },
    },
    {
      id: 'st-2-unreachable',
      label: 'Scenario 2: Network / Host Unreachable',
      description:
        'Missing VPC peering route or failed L2 ARP causes immediate "Network is unreachable" (local kernel) or ICMP Type 3 "No route to host" from the router — zero packets reach the firewall.',
      nodeOverrides: {
        'subnet-router': {
          status: 'error',
          data: {
            routeTable: 'MISSING route to 10.20.2.0/24!',
            arpState: 'ICMP Destination Unreachable',
          },
        },
      },
      edgeOverrides: {
        'e-client-router': {
          flow: 'deny',
          label: 'ICMP Host/Net Unreachable',
        },
        'e-router-fw': {
          flow: 'blocked',
          label: 'Never forwarded',
        },
      },
    },
    {
      id: 'st-3-stateless-nacl-timeout',
      label: 'Scenarios 3 & 5: Stateless NACL Return Drop (Timeout)',
      description:
        'Inbound NACL allows :5432 so SYN reaches DB (DB enters SYN-RECV!), but stateless Outbound NACL lacks ephemeral ports 1024-65535 — dropping every SYN-ACK until client SYN-SENT times out!',
      nodeOverrides: {
        'app-client': {
          status: 'error',
          data: {
            ephemeralPort: '51420',
            tcpState: 'SYN-SENT (1s, 2s, 4s RTO timeout)',
          },
        },
        'security-controls': {
          status: 'error',
          data: {
            naclIn: 'ALLOW TCP 5432 (SYN passes!)',
            naclOut: 'DENY ephemeral :51420 (SYN-ACK dropped!)',
            sgIn: 'Stateful ALLOW TCP 5432',
          },
        },
        'db-server': {
          data: {
            socket: 'LISTEN 0.0.0.0:5432',
            tcpState: 'Stuck in SYN-RECV!',
          },
        },
      },
      edgeOverrides: {
        'e-fw-db-in': {
          animated: true,
          flow: 'allow',
          label: 'Inbound SYN :5432 arrives',
        },
        'e-db-fw-out': {
          flow: 'blocked',
          label: 'Outbound SYN-ACK -> :51420 DROPPED by NACL',
        },
      },
    },
    {
      id: 'st-4-connection-refused-rst',
      label: 'Scenario 4: Connection Refused (Immediate RST)',
      description:
        'DNS, routing, and firewalls all work, so SYN reaches 10.20.2.50 in 1 ms — but postgres crashed (no LISTEN socket on :5432), so the Linux kernel immediately replies TCP [R.] RST!',
      nodeOverrides: {
        'db-server': {
          status: 'error',
          data: {
            socket: 'CLOSED (postgres process down!)',
            tcpState: 'Sends immediate TCP RST (< 2 ms)',
          },
        },
      },
      edgeOverrides: {
        'e-fw-db-in': {
          animated: true,
          flow: 'allow',
          label: 'SYN reaches DB kernel',
        },
        'e-db-fw-out': {
          flow: 'deny',
          label: 'Immediate TCP [R.] RST -> ECONNREFUSED',
        },
      },
    },
  ],
};

const scenarios6To9Scene: SceneDefinition = {
  id: 'scene-net-failures-tls-proxy-bind-containers',
  type: 'topology',
  title: 'Diagnosing TLS Chains, 502 vs. 504 Gateways, 127.0.0.1 Binds, and Containers',
  description:
    'Topology illustrating upper-layer and runtime isolation failures: TLS SAN/intermediate-CA errors, reverse-proxy 502 vs. 504 upstream splits, 127.0.0.1 loopback bind traps, and container netns isolation.',
  nodes: [
    {
      id: 'external-caller',
      type: 'client',
      label: 'API Client / curl',
      position: { x: 35, y: 185 },
      data: {
        target: 'https://api.example.com/v1/orders',
      },
      status: 'active',
    },
    {
      id: 'reverse-proxy',
      type: 'loadbalancer',
      label: 'Reverse Proxy / ALB',
      position: { x: 245, y: 185 },
      data: {
        tlsCert: 'fullchain.pem (leaf + intermediate CA)',
        timeouts: 'connect=5s, read=30s',
      },
      status: 'active',
    },
    {
      id: 'app-container',
      type: 'server',
      label: 'App Container (netns A)',
      position: { x: 470, y: 185 },
      data: {
        bindAddress: '0.0.0.0:8080 (all container NICs)',
        dbUrl: 'postgres://orders-db:5432',
      },
      status: 'active',
    },
    {
      id: 'db-container',
      type: 'database',
      label: 'DB Container / Pod (netns B)',
      position: { x: 675, y: 185 },
      data: {
        serviceDns: 'orders-db:5432 -> 172.18.0.4:5432',
        netnsLoopback: 'Isolated lo (127.0.0.1 != App lo)',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'e-client-proxy',
      source: 'external-caller',
      target: 'reverse-proxy',
      label: 'HTTPS :443 (TLS 1.3)',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-proxy-app',
      source: 'reverse-proxy',
      target: 'app-container',
      label: 'Upstream HTTP :8080',
      edgeType: 'request',
      flow: 'allow',
    },
    {
      id: 'e-app-db',
      source: 'app-container',
      target: 'db-container',
      label: 'TCP :5432 via bridge/Service DNS',
      edgeType: 'data',
      flow: 'allow',
    },
  ],
  boundaries: [
    {
      id: 'bnd-runtime-cluster',
      label: 'Container / Kubernetes Runtime Network',
      kind: 'scope',
      nodeIds: ['app-container', 'db-container'],
    },
  ],
  states: [
    {
      id: 'st-upper-0-healthy',
      label: 'Baseline: End-to-End 200 OK',
      description:
        'Reverse proxy serves fullchain.pem matching SAN=api.example.com, forwards to App Container bound on 0.0.0.0:8080, and App Container reaches DB Container via service DNS name orders-db:5432.',
    },
    {
      id: 'st-upper-1-tls-fail',
      label: 'Scenario 6: TLS Chain / SAN Failure',
      description:
        'Proxy serves leaf cert without intermediate CA (or wrong SAN). TCP :443 connects, then strict clients (curl, Go, Python, webhooks) abort TLS with "unable to get local issuer certificate" before any HTTP byte flows.',
      nodeOverrides: {
        'reverse-proxy': {
          status: 'error',
          data: {
            tlsCert: 'leaf-only.pem (MISSING intermediate CA!)',
            timeouts: 'TLS Alert: Unknown CA / Bad Certificate',
          },
        },
      },
      edgeOverrides: {
        'e-client-proxy': {
          flow: 'deny',
          label: 'TLS Fatal Alert (0 HTTP requests sent)',
        },
      },
    },
    {
      id: 'st-upper-2-502-vs-504',
      label: 'Scenario 7: 502 Bad Gateway vs. 504 Timeout',
      description:
        'Client <-> Proxy HTTPS succeeded! 502 means upstream actively rejected/reset the socket (RST / crashed process); 504 means upstream stayed silent past proxy_connect_timeout (5s) or proxy_read_timeout (30s).',
      nodeOverrides: {
        'app-container': {
          status: 'error',
          data: {
            bindAddress: 'RST -> 502 | Deadlocked 30s -> 504',
            dbUrl: 'Upstream leg failed behind healthy proxy',
          },
        },
      },
      edgeOverrides: {
        'e-client-proxy': {
          animated: true,
          flow: 'allow',
          label: 'Client TLS OK <- Proxy returns HTTP 502 / 504',
        },
        'e-proxy-app': {
          flow: 'deny',
          label: 'Upstream RST (502) or Read Timeout (504)',
        },
      },
    },
    {
      id: 'st-upper-3-loopback-bind',
      label: 'Scenario 8: 127.0.0.1 Loopback Bind Trap',
      description:
        'App binds 127.0.0.1:8080 instead of 0.0.0.0:8080. "curl localhost:8080" inside the container/VM succeeds, while every external/proxy packet arriving on eth0 gets an immediate TCP RST!',
      nodeOverrides: {
        'app-container': {
          status: 'error',
          data: {
            bindAddress: 'LISTEN 127.0.0.1:8080 (loopback ONLY!)',
            dbUrl: 'eth0 packets rejected with TCP RST',
          },
        },
      },
      edgeOverrides: {
        'e-proxy-app': {
          flow: 'deny',
          label: 'eth0 -> 10.x:8080 Connection refused (RST)',
        },
      },
    },
    {
      id: 'st-upper-4-container-isolation',
      label: 'Scenario 9: Container localhost / DNS / Policy Trap',
      description:
        'App Container dials localhost:5432 (hitting its own empty netns A loopback!), sits on legacy docker0 without DNS, or hits a K8s NetworkPolicy / mismatched Service targetPort.',
      nodeOverrides: {
        'app-container': {
          status: 'error',
          data: {
            bindAddress: '0.0.0.0:8080',
            dbUrl: 'BUG: postgres://localhost:5432 (hits netns A!)',
          },
        },
      },
      edgeOverrides: {
        'e-app-db': {
          flow: 'blocked',
          label: 'Never leaves netns A (or blocked by NetworkPolicy)',
        },
      },
    },
  ],
};

const coreFailureScenariosLesson: LessonBody = {
  learningObjectives: [
    'Separate DNS, IP routing, firewall/NACL, transport (`RST` vs `SYN` timeout), TLS, and HTTP application failures in seconds using wire-level error signatures and timing',
    'Diagnose Scenarios 1–5 methodically: wrong DNS resolution, unreachable network/host, `TCP SYN` timeouts, immediate `Connection refused` (`RST`), and stateful SG vs. stateless NACL blocks',
    'Explain why an immediate `Connection refused` (`< 5 ms`) exonerates DNS, routing, and inbound firewalls — and why server-side `SYN-RECV` sockets prove an asymmetric return-path or stateless NACL drop',
  ],
  analogy:
    'Every network error message is a forensic witness statement from a specific layer of the stack: `Could not resolve host` means you never found the street address; `No route to host` means a roadblock sign turned you back before reaching the building; `Connection timed out` means your knock echoed into silence; and `Connection refused` means the front door reached right back out and slammed shut in two milliseconds — proving the road and address were fine all along.',
  visualization: scenarios1To5Scene,
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-debugging-broken-route',
      title: 'Diagnose and Fix a Broken Private Subnet Route',
    },
  ],
  sections: [
    {
      heading: 'The Master Triage Matrix: DNS vs. Routing vs. Firewall vs. Transport vs. TLS vs. App',
      blocks: [
        {
          type: 'paragraph',
          text: 'Before diving into individual playbooks, train your eyes to read **exact error strings and elapsed time** as deterministic protocol evidence. Guessing wastes hours; matching the symptom to the layer narrows an incident to one boundary in under sixty seconds.',
        },
        {
          type: 'comparisonTable',
          headers: [
            'Failure Layer',
            'Observable Symptom / Error',
            'Timing Signature',
            'What Already Succeeded',
            'Fastest Disproving Command',
          ],
          rows: [
            [
              '**L7 DNS / NSS**',
              '`Could not resolve host` (`NXDOMAIN` / `SERVFAIL`), or connects to wrong IP',
              'Instant (`NXDOMAIN`) or `2–5s` resolver timeout',
              'Nothing on target connection (`0` `SYN` packets sent to real host)',
              '`dig <host> +noall +comments +answer` + `getent ahosts <host>`',
            ],
            [
              '**L2/L3 IP Routing**',
              '`Network is unreachable`, `No route to host`, `TTL expired in transit`',
              'Instant (`0 ms` local RIB) or `1–3s` L2 ARP timeout',
              'DNS succeeded; packet failed before reaching destination NIC',
              '`ip route get <DEST_IP>`, `ip neigh`, `traceroute -n -T -p 443 <DEST_IP>`',
            ],
            [
              '**L3/L4 Firewall / NACL**',
              '`Connection timed out` (`ETIMEDOUT`) on specific port (or all ports)',
              'Slow! Full `connect_timeout` (`5s–130s`) with `1s, 2s, 4s` `SYN` backoff',
              'DNS + local egress route succeeded; `SYN` or `SYN-ACK` silently dropped',
              'Compare `curl -v --connect-timeout 5` + server `tcpdump` / `ss -tan` (`SYN-RECV`?)',
            ],
            [
              '**L4 Transport (`RST`)**',
              '`Connection refused` (`ECONNREFUSED`)',
              '**Immediate** (`~1–15 ms` = `1x RTT`!)',
              '**DNS + L3 routing + firewall IN/OUT all worked!** Target kernel replied `[R.]`',
              'On target server: `sudo ss -tulnp` (process down, wrong port, or `127.0.0.1` bind)',
            ],
            [
              '**L6 TLS Handshake**',
              '`SSL certificate problem`, `certificate verify failed`, `tlsv1 alert`',
              'Fast (`1–2x RTT`, right after `* Connected to ...`)',
              'DNS + L3 routing + firewall + **TCP 3-way handshake** all succeeded!',
              '`curl -sv https://<host>` + `openssl s_client -connect <host>:443 -servername <host>`',
            ],
            [
              '**L7 Proxy / App**',
              'HTTP `404`, `500`, `502 Bad Gateway`, `503`, `504 Gateway Timeout`',
              '`< 50 ms` (`500`/`502`) or exact proxy timeout (`5s`/`30s`/`60s` `504`)',
              'Client <-> Edge/Server DNS + TCP + TLS **100% succeeded!**',
              '`curl -sv -w` timing + reverse-proxy upstream logs + backend app/DB traces',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: Memorize the timing contrast between `Connection refused` (`1–15 ms` -> target OS sent `TCP RST` because nothing is listening on that IP:port) and `Connection timed out` (`5,000+ ms` -> silent packet drop by a firewall, Security Group, NACL, or blackhole route). Those two phrases look similar in application stack traces, yet they point to completely different teams and fixes!',
        },
      ],
    },
    {
      heading: 'Scenario 1: DNS Resolves Incorrectly (NXDOMAIN, SERVFAIL, Stale TTL, or Split-Horizon Mismatch)',
      blocks: [
        {
          type: 'paragraph',
          text: '**Symptoms:** Clients fail immediately with `getaddrinfo ENOTFOUND` / `Could not resolve host`, fail intermittently on some nodes after a cutover, or — most deceptively — resolve *without* a DNS error to an old IP or a public IP that is unreachable from a private subnet!',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Check both wire DNS and OS NSS parity:** Run `dig <hostname>` (or `Resolve-DnsName <hostname>`) AND `getent ahosts <hostname>` (Linux) / `dscacheutil -q host -a name <hostname>` (macOS). If `dig` returns the new IP `10.20.2.50` while `getent` or `curl -v` dials `127.0.0.1` or an old IP, check `/etc/hosts`, `systemd-resolved`, or in-process JVM/Node DNS caches.',
            '**Read the exact DNS RCODE in `dig`:** `NXDOMAIN` means the record name does not exist in the authoritative zone (typo, wrong Route 53 / Azure Private DNS zone linked to the VPC/VNet, or Kubernetes `ndots:5` appending `.ns.svc.cluster.local` to a missing internal name). `SERVFAIL` means the recursive resolver could not reach authoritative nameservers or failed DNSSEC signature validation (test `dig <hostname> +cd` to isolate broken DNSSEC!).',
            '**Verify Split-Horizon (Private vs. Public) DNS:** Inside AWS VPCs and Azure VNets, if Private Hosted Zone / Private DNS Virtual Network Link association is missing on a new VPC, workloads resolve `db.example.com` to its **public** IP (`203.0.113.8`) — which times out from a private subnet that has no NAT Gateway!',
            '**Inspect remaining TTL:** During migrations, if `dig @8.8.8.8 api.example.com` shows `3214 IN A <OLD_IP>`, clients are honoring a 1-hour TTL set prior to cutover. Lower TTLs to `60s` *at least one old-TTL window before* migrating traffic.',
          ],
        },
      ],
    },
    {
      heading: 'Scenario 2: Server Is Unreachable (Network Unreachable, No Route to Host, or Blackhole Route)',
      blocks: [
        {
          type: 'paragraph',
          text: '**Symptoms:** Commands return `connect: Network is unreachable` (`ENETUNREACH`) immediately, `No route to host` (`EHOSTUNREACH`) after `1–3 seconds`, or `TTL expired in transit` during a routing loop.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**`Network is unreachable` (0 ms local error):** Your **own host kernel** has zero matching route (not even `0.0.0.0/0` default!) or the egress NIC is `DOWN`. Run `ip -br addr` and `ip route get <DEST_IP>` (`Get-NetRoute` on Windows). Common culprits: broken container CNI setup, expired DHCP lease (`169.254.x.x`), or IPv6 `AAAA` address chosen on a host with no IPv6 default route.',
            '**`No route to host` (~3s same-subnet ARP failure or explicit router ICMP):** On the *same* subnet, 3 unanswered ARP broadcasts (`ip neigh show` -> `10.20.4.99 dev eth0 FAILED`) raise `EHOSTUNREACH` because no host holds that IP or VLAN tagging mismatches. Across *different* subnets, an upstream router sent back `ICMP Type 3 Code 0/1` because its route table lacks the destination prefix.',
            '**Routing loops (`TTL expired`):** `traceroute -n <DEST_IP>` shows two routers bouncing packets back and forth (`10.0.1.1 -> 10.0.2.1 -> 10.0.1.1`) until `TTL=0`, caused by conflicting static/BGP routes between hub and spoke routers.',
          ],
        },
      ],
    },
    {
      heading: 'Scenario 3: TCP Connection Times Out (Silent SYN Drops and Asymmetric Return Blackholes)',
      blocks: [
        {
          type: 'paragraph',
          text: '**Symptoms:** `curl -v` prints `* Trying 10.20.2.50:443...` and hangs silently until `--connect-timeout` (or OS TCP `net.ipv4.tcp_syn_retries`, typically `6` retries taking `~127 seconds`!) aborts with `Connection timed out` (`ETIMEDOUT`).',
        },
        {
          type: 'paragraph',
          text: '**Internal mechanism:** Your OS kernel sent `TCP [S]` (`SYN`), started its retransmission timer (`RTO = 1s`), received neither `[S.]` (`SYN-ACK`) nor `[R]` (`RST`), and retransmitted `SYN` with exponential backoff (`1s -> 2s -> 4s -> 8s...`). A timeout means **silence on the wire** — either the outbound `SYN` never reached the target, OR the target\'s `SYN-ACK` never made it back!',
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Proving whether a timed-out SYN vanished upstream vs. died on the return path',
          code: `# 1. On the CLIENT: verify resolved IP, egress route, and active SYN-SENT retransmissions
curl -sv --connect-timeout 5 https://api.internal.example.com:8443/healthz
ip route get 10.40.20.45
ss -tni state syn-sent

# 2. On the TARGET SERVER (ground truth!): does the SYN actually hit eth0?
sudo tcpdump -i eth0 -nn -c 10 'tcp port 8443 and host 10.40.1.18'
ss -tan '( sport = :8443 )'
# Interpretation:
# - Zero packets in server tcpdump -> Dropped BEFORE server (client route, IGW vs NAT GW, VPC peering, inbound SG/NACL)
# - [S] arrives AND [S.] leaves eth0 (server in SYN-RECV!) -> Return path blocked (stateless outbound NACL or asymmetric return route!)`,
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Cloud Engineer Perspective: Two classic cloud misconfigurations masquerade as mysterious outbound TCP timeouts: (1) Attaching an Internet Gateway (`igw-...`) default route to a **private subnet VM that has no public IPv4 address** — outbound packets lack SNAT and are silently dropped at the VPC edge instead of traversing a NAT Gateway (`nat-...`); and (2) Peering `VPC-A <-> VPC-B` and updating `VPC-A`’s route table while forgetting `VPC-B`’s return route table!',
        },
      ],
    },
    {
      heading: 'Scenario 4: Connection Is Refused (Immediate TCP RST)',
      blocks: [
        {
          type: 'paragraph',
          text: '**Symptoms:** `curl -v` or database drivers fail in **1–15 milliseconds** with `connect ECONNREFUSED 10.20.2.50:5432` (`Connection refused`).',
        },
        {
          type: 'paragraph',
          text: '**Why this is great news during an outage:** Under RFC 9293 (TCP), when a `SYN` segment arrives at an IP interface for a port with **no `LISTEN` socket bound**, the destination OS kernel immediately generates a `TCP [R.]` (`RST, ACK`) segment. Unless an inline middlebox/proxy forged the `RST`, `Connection refused` **conclusively exonerates DNS (unless pointing to the wrong healthy host!), forward IP routing, return IP routing, and inbound/outbound port firewalls**! Stop checking VPC route tables and SSH straight into `10.20.2.50`:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Verify DNS IP identity first (5 seconds):** Confirm `10.20.2.50` is actually the host you think it is (not `127.0.0.1` or a wrong host without the service).',
            '**Inspect listening sockets on the target (`sudo ss -tulnp`):** Four root causes explain 99% of `RST` refusals: (a) the daemon crashed or failed to start (`systemctl status <svc>` / `kubectl logs`), (b) port number mismatch (app listens on `:3000`, client dials `:8080`), (c) loopback-only bind (`127.0.0.1:8080` instead of `0.0.0.0:8080` — Scenario 8), or (d) listen backlog overflow with `tcp_abort_on_overflow=1`.',
          ],
        },
      ],
    },
    {
      heading: 'Scenario 5: Port Is Blocked by Firewall, Security Group, or Stateless NACL',
      blocks: [
        {
          type: 'paragraph',
          text: '**Symptoms:** Host is live and healthy locally (`ss -tulnp` shows `0.0.0.0:8443 LISTEN` and `curl http://127.0.0.1:8443/healthz` returns `200 OK`), yet external or cross-subnet clients time out (silent `DROP`) or receive `ICMP Administratively Prohibited` (explicit `REJECT`).',
        },
        {
          type: 'list',
          items: [
            '**Host Firewall (`ufw`, `firewalld`, `iptables`/`nftables`, Windows Defender Firewall):** Even when cloud Security Groups allow traffic, OS-level firewalls can drop inbound packets! Remember: `tcpdump` on the server NIC (`eth0`) captures inbound frames **before** `iptables`/`nftables` `INPUT` rules evaluate them — so seeing `[S]` in server `tcpdump` with **zero** `[S.]` reply even though `0.0.0.0:8443` is in `LISTEN` proves a **local host firewall (`iptables`/`nftables`) or kernel `rp_filter` drop**!',
            '**Stateful Cloud Security Group / Azure NSG:** Evaluates inbound destination port (`8443`) on `SYN` and automatically tracks connection state (`conntrack`) so return `SYN-ACK` packets to the client\'s random ephemeral port (`32768–65535`) are allowed automatically. If `8443` is missing from Inbound rules, `SYN` never reaches the VM (`0` packets in server `tcpdump`).',
            '**Stateless Subnet NACL Trap (AWS Network ACLs):** Evaluates **every packet independently in both directions** with zero connection tracking! Allowing Inbound `TCP 8443` lets the `SYN` reach the server (placing the server socket into `SYN-RECV`), **but** if Outbound NACL rules only list `TCP 443` and `TCP 5432` without allowing ephemeral ports `1024–65535` back to the client CIDR, every `SYN-ACK` is silently dropped exiting the subnet!',
          ],
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-diagnosing-real-world-network-failures-1',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Distinguish immediate TCP RST (Connection refused) from firewall/routing drops',
      prompt:
        'An application in `10.10.1.0/24` calls `http://10.10.2.40:9090/metrics` and fails in `1.4 ms` with `connect ECONNREFUSED 10.10.2.40:9090`. A teammate begins editing VPC route tables and Security Groups between the two subnets. Why is your teammate looking in the wrong place?',
      options: [
        {
          id: 'opt-rst-proves-path',
          label: 'Failing in `1.4 ms` with `ECONNREFUSED` proves the `TCP SYN` traversed the subnet route and Security Groups, reached `10.10.2.40`, and `10.10.2.40`’s kernel sent back a `TCP RST` because no socket is listening on `10.10.2.40:9090` (process down, wrong port, or `127.0.0.1` bind)',
          correct: true,
          explanation:
            'Missing routes and cloud Security Group drops never generate `TCP RST` from the target IP — they cause `No route to host` or multi-second `Connection timed out` (`ETIMEDOUT`). Check `sudo ss -tulnp` on `10.10.2.40` first.',
        },
        {
          id: 'opt-aws-sg-sends-rst',
          label: 'AWS Security Groups send `TCP RST` in `1.4 ms` whenever an inbound rule is missing',
          correct: false,
          explanation:
            'AWS Security Groups and Azure NSGs silently **drop** unauthorized packets (`Connection timed out`), intentionally avoiding `TCP RST` so port scanners cannot enumerate hosts quickly.',
        },
        {
          id: 'opt-dns-nxdomain-rst',
          label: '`ECONNREFUSED` is returned by CoreDNS/Route 53 when an `A` record expires',
          correct: false,
          explanation:
            'The URL used a literal IP (`10.10.2.40`), and DNS failures surface as `ENOTFOUND` / `EAI_AGAIN`, never TCP `ECONNREFUSED` on port `9090`.',
        },
        {
          id: 'opt-tls-expired-rst',
          label: '`ECONNREFUSED` occurs when an X.509 certificate’s `notAfter` date has passed',
          correct: false,
          explanation:
            'TLS runs *after* TCP `connect()` completes; certificate expiry raises a TLS verification alert, not a Layer 4 `ECONNREFUSED` during `connect()`.',
        },
      ],
    },
    {
      id: 'net-kc-diagnosing-real-world-network-failures-2',
      type: 'scenario',
      difficulty: 'advanced',
      learningObjective: 'Diagnose stateless NACL ephemeral return-port drops using SYN-SENT vs SYN-RECV evidence',
      prompt:
        'Clients in `10.50.1.0/24` time out (`curl: (28) Connection timed out`) connecting to `10.50.20.10:8443`. On `10.50.20.10`, `ss -tulnp` shows `LISTEN 0 511 0.0.0.0:8443`, and `ss -tan` shows dozens of sockets in `SYN-RECV` with peer `10.50.1.x:48122`. Server `tcpdump -i eth0` shows `[S]` arriving and `[S.]` (`SYN-ACK`) leaving `eth0` repeatedly. What is the root cause?',
      options: [
        {
          id: 'opt-stateless-nacl-ephemeral',
          label: 'A stateless Subnet NACL (or asymmetric return firewall) allows inbound `TCP 8443` into `10.50.20.0/24` — so `SYN` arrives and triggers `SYN-RECV` — but blocks outbound ephemeral TCP ports (`1024–65535`) back toward `10.50.1.0/24`, dropping every `SYN-ACK`',
          correct: true,
          explanation:
            'Seeing `[S]` arrive and `[S.]` leave `eth0` on the server exonerates inbound routing, inbound NACL/SG, local host `iptables`, and socket bind — pinpointing the drop strictly to the **outbound return path** between the server NIC and the client (classic stateless NACL missing ephemeral port range `1024–65535`).',
        },
        {
          id: 'opt-local-iptables-input',
          label: 'Host `iptables INPUT` on `10.50.20.10` is dropping the incoming `SYN` before it reaches the kernel TCP stack',
          correct: false,
          explanation:
            'If `iptables INPUT` dropped the `SYN`, the kernel TCP stack would never transition a socket to `SYN-RECV` or transmit `[S.]` (`SYN-ACK`)!',
        },
        {
          id: 'opt-stateful-sg-inbound',
          label: 'The server’s stateful Security Group is missing an inbound allow rule for `TCP 8443`',
          correct: false,
          explanation:
            'If the stateful Security Group blocked inbound `TCP 8443`, `[S]` would be dropped at the hypervisor before ever appearing in `tcpdump` on `10.50.20.10`.',
        },
        {
          id: 'opt-loopback-bind-8443',
          label: 'The application bound `127.0.0.1:8443` instead of `0.0.0.0:8443`',
          correct: false,
          explanation:
            '`ss -tulnp` explicitly confirmed `0.0.0.0:8443`, and a `127.0.0.1` bind would reply `[R.]` (`RST`) immediately rather than entering `SYN-RECV`.',
        },
      ],
    },
    {
      id: 'net-kc-diagnosing-real-world-network-failures-3',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective: 'Identify how tcpdump tap placement isolates local host firewalls on Linux',
      prompt:
        'On a Linux VM, `ss -tulnp` confirms Nginx is listening on `0.0.0.0:443`. When an external client connects, `sudo tcpdump -i eth0 -nn tcp port 443` on that same Linux VM shows `Flags [S]` arriving on `eth0`, followed by **zero** outgoing `[S.]` and **zero** `[R.]` packets, and `ss -tan` shows zero `SYN-RECV` sockets. What dropped the `SYN`?',
      options: [
        {
          id: 'opt-host-firewall-or-rpfilter',
          label: 'A local host-level filter inside the Linux kernel (`nftables` / `iptables` / `ufw` `INPUT` DROP rule or strict `rp_filter` reverse-path check) sitting *between* the `eth0` `libpcap` tap and the TCP socket layer',
          correct: true,
          explanation:
            'On Linux, `tcpdump` taps inbound frames on `eth0` *before* Netfilter (`iptables`/`nftables`/`ufw`) `INPUT` hooks and `rp_filter` evaluate them. Seeing `[S]` in `tcpdump` without `SYN-RECV` or `[S.]` isolates the drop inside the local host kernel!',
        },
        {
          id: 'opt-upstream-cloud-sg',
          label: 'An upstream cloud Security Group or Subnet NACL dropped the inbound `SYN`',
          correct: false,
          explanation:
            'Cloud Security Groups and Subnet NACLs enforce rules outside the guest VM NIC; dropped inbound packets never appear in guest `tcpdump` on `eth0`.',
        },
        {
          id: 'opt-missing-client-dns',
          label: 'The client failed to resolve the server’s DNS `A` record',
          correct: false,
          explanation:
            'The client’s `TCP SYN` literally arrived on the server’s `eth0` interface.',
        },
        {
          id: 'opt-expired-tls-cert',
          label: 'Nginx rejected the connection because its TLS certificate expired',
          correct: false,
          explanation:
            'TLS certificates are exchanged only *after* the TCP 3-way handshake (`[S] -> [S.] -> [.]`) completes.',
        },
      ],
    },
  ],
};

const upperLayerAndContainerPlaybooksLesson: LessonBody = {
  learningObjectives: [
    'Diagnose TLS certificate validation failures (expired `notAfter`, clock skew, SAN mismatch, missing intermediate CA chain, and SNI routing mismatches) without disabling TLS verification in production',
    'Distinguish HTTP `502 Bad Gateway` from `504 Gateway Timeout` behind Nginx, Envoy, and cloud load balancers by isolating the proxy-to-upstream connection vs. response phase',
    'Resolve Scenario 8 (`works on localhost, fails remotely` `127.0.0.1` bind + host firewall) and Scenario 9 (Docker/Kubernetes `netns` `localhost` isolation, bridge/CoreDNS resolution, `targetPort`/selector mismatches, and `NetworkPolicy` drops)',
  ],
  analogy:
    'Once a delivery van clears the highway and enters the corporate campus (TCP 3-way handshake complete), four subtle failures still await: the security badge lacks the intermediate division signature (`TLS missing intermediate CA`), the front-desk receptionist says the back office slammed the phone (`502 Bad Gateway`) or stopped answering (`504 Gateway Timeout`), an engineer unlocked only the internal closet door (`127.0.0.1` bind) instead of the building entrance (`0.0.0.0`), or two shipping containers each dial "extension 0" (`localhost`) expecting to reach the container next door.',
  visualization: scenarios6To9Scene,
  sections: [
    {
      heading: 'Scenario 6: TLS Certificate Validation Fails (Expiry, SAN Mismatch, Missing Intermediate CA, and SNI)',
      blocks: [
        {
          type: 'paragraph',
          text: '**Symptoms:** `curl -v` prints `* Connected to api.example.com (198.51.100.42) port 443` (**proving DNS, routing, firewall, and TCP 3-way handshake ALL succeeded!**), followed immediately by `SSL certificate problem: certificate has expired`, `subjectAltName does not match`, or `unable to get local issuer certificate`.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Expired Certificate (`notAfter`) or Host Clock Skew (`notBefore`):** Inspect validity timestamps with `openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null 2>/dev/null | openssl x509 -noout -dates -subject -ext subjectAltName`. Automate renewal (`cert-manager` / ACM) and verify NTP (`timedatectl`) on VMs/nodes.',
            '**Subject Alternative Name (`SAN`) Mismatch:** Modern RFC 6125 / RFC 9110 TLS stacks ignore the legacy `Common Name (CN)` and validate strictly against `X509v3 Subject Alternative Name` (`DNS:api.example.com`, `DNS:*.example.com`). Calling `https://10.40.20.45` by raw IP or `https://api-svc.prod.svc.cluster.local` against a public `*.example.com` cert fails SAN validation! Use the proper FQDN (or `curl --resolve api.example.com:443:10.40.20.45 https://api.example.com` when testing a specific node).',
            '**Missing Intermediate CA ("Works in Chrome, Fails in curl / Python / Go / Webhooks"):** Desktop browsers mitigate incomplete server chains via **AIA (`Authority Information Access`)** chasing or cached intermediates. Non-browser TLS clients (`curl`, OpenSSL, Go, Node.js, Python `requests`, Stripe/GitHub webhooks) **do not fetch missing intermediates**! Configure Nginx/Envoy/Ingress with **`fullchain.pem`** (leaf cert concatenated *above* intermediate CA cert(s)), never `cert.pem` alone!',
            '**Missing or Wrong TLS `SNI` (`Server Name Indication`):** Multi-tenant load balancers, CDNs, and Kubernetes Ingress controllers host dozens of certs on one IP and pick the right cert from the plaintext `SNI` extension inside `ClientHello`. Always pass `-servername <fqdn>` to `openssl s_client` (and `proxy_ssl_server_name on;` in Nginx when proxying to HTTPS upstreams!).',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Developer Perspective: Passing `curl -k` (`--insecure`) is strictly a **5-second diagnostic isolator** to confirm that X.509 trust/SAN validation is the failure boundary. NEVER ship `NODE_TLS_REJECT_UNAUTHORIZED=0`, Python `verify=False`, Go `InsecureSkipVerify: true`, or Nginx `proxy_ssl_verify off` to "fix" an internal CA or missing intermediate — install the internal Root CA into the container trust store (`--cacert` / `SSL_CERT_FILE`) or serve `fullchain.pem` properly!',
        },
      ],
    },
    {
      heading: 'Scenario 7: API Returns HTTP 502 Bad Gateway vs. 504 Gateway Timeout',
      blocks: [
        {
          type: 'paragraph',
          text: '**First Deduction:** Whenever a client receives **HTTP `502` or `504`** from Nginx, Envoy, Cloudflare, AWS ALB, or Azure Application Gateway, **stop debugging the client-to-load-balancer network!** Receiving a valid HTTP response header from the gateway proves Client -> Gateway DNS, routing, Security Groups, TCP, and TLS all succeeded. Your investigation moves 100% to the **Gateway -> Upstream Backend** hop.',
        },
        {
          type: 'comparisonTable',
          headers: [
            'Gateway Status',
            'Exact Protocol Meaning on Upstream Leg',
            'Typical Elapsed Time',
            'Primary Root Causes to Check First',
          ],
          rows: [
            [
              '**`502 Bad Gateway`**',
              'Gateway tried to talk to upstream and got an **active rejection or malformed/aborted response**',
              'Fast (`2–100 ms`), or mid-request crash',
              '1. Upstream process crashed / restarting -> `TCP RST` (`Connection refused`)\n2. Upstream OOM-killed / panicked mid-response -> closed socket before sending HTTP headers\n3. Gateway -> Upstream TLS/SNI/HTTP2 (`h2c` vs TLS) protocol mismatch\n4. Response headers exceeded `proxy_buffer_size` (e.g., huge JWT cookies!)',
            ],
            [
              '**`504 Gateway Timeout`**',
              'Gateway waited for upstream until a **configured timer expired** with zero complete response',
              'Exact timer boundary! (`5.00s` connect timeout OR `30.00s`/`60.00s` read timeout)',
              '1. **Fast `5.00s` `504` (`connect timeout`):** Upstream IP unreachable — Security Group, stateless NACL, or stale IP dropped `SYN`/`SYN-ACK`\n2. **Slow `30s`/`60s` `504` (`read/idle timeout`):** TCP connected fine, but backend app deadlocked on DB lock, exhausted DB pool, or called an un-timed-out external API!',
            ],
          ],
        },
        {
          type: 'code',
          language: 'bash',
          caption: 'Distinguishing connect-phase 504 vs. read-phase 504 vs. RST 502 in NGINX / Envoy logs',
          code: `# Inspect NGINX / Ingress error.log — the exact phrase tells you WHICH phase failed:

# Case A -> 502 Bad Gateway (upstream port closed / app crashed -> TCP RST):
# connect() failed (111: Connection refused) while connecting to upstream, upstream: "http://10.40.20.45:8080/v1/pay"

# Case B -> 502 Bad Gateway (app panicked/OOM-killed mid-request before sending headers):
# upstream prematurely closed connection while reading response header from upstream

# Case C -> 504 Gateway Timeout at 5.001s (NETWORK drop between proxy & upstream!):
# upstream timed out (110: Connection timed out) while connecting to upstream

# Case D -> 504 Gateway Timeout at 60.002s (APP/DB latency — network handshake worked!):
# upstream timed out (110: Connection timed out) while reading response header from upstream`,
        },
      ],
    },
    {
      heading: 'Scenario 8: Service Works Locally (localhost) but NOT from Another Machine',
      blocks: [
        {
          type: 'paragraph',
          text: '**Symptoms:** You SSH into `10.20.4.38`, run `curl http://localhost:8000/health`, and get `200 OK` in `1 ms`. Yet your teammate (or load balancer health check) in the same subnet runs `curl http://10.20.4.38:8000/health` and gets either immediate `Connection refused` (`RST`) or `Connection timed out`.',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**If remote callers get immediate `Connection refused` (`RST`) -> Loopback Bind (`127.0.0.1`):** Run `sudo ss -tulnp "( sport = :8000 )"` on the server (`Get-NetTCPConnection -LocalPort 8000` on Windows). Frameworks like `uvicorn`, `flask run`, `vite`, `django runserver`, `redis-server`, and `postgres` default to binding `127.0.0.1` (`::1`) for safety! A socket bound to `127.0.0.1:8000` attaches **exclusively** to the `lo` interface; packets arriving on `eth0` (`10.20.4.38:8000`) find zero listener and get an instant `TCP RST`. Reconfigure the service to bind `0.0.0.0` (for example `uvicorn app:main --host 0.0.0.0 --port 8000`) — **only after** verifying authentication and firewall rules are in place!',
            '**If remote callers get `Connection timed out` (or switch from `RST` to timeout right after fixing `0.0.0.0`!) -> Host or Cloud Firewall:** Loopback traffic (`lo`) usually bypasses an `ALLOW in on lo` rule in `ufw` / `iptables` / `firewalld` / Windows Defender Firewall and never touches cloud Security Groups! Once `ss -tulnp` confirms `0.0.0.0:8000`, check host firewall rules (`sudo ufw status`, `sudo nft list ruleset`) and the VM\'s Security Group / NACL.',
          ],
        },
      ],
    },
    {
      heading: 'Scenario 9: Container Cannot Connect to Another Service (Docker and Kubernetes)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Containerized environments introduce virtual network namespaces (`netns`), virtual bridges, NAT port mappings, and overlay policies that break assumptions carried over from single-VM development. Walk these four checks in order whenever Container/Pod A cannot reach Service B:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Trap 9A — `localhost` Network Namespace (`netns`) Isolation:** Every Docker container gets its **own isolated Linux network namespace** with its own private `lo` (`127.0.0.1`). Configuring `DATABASE_URL=postgres://localhost:5432` inside an `api` container dials the `api` container\'s *own* empty loopback (`ECONNREFUSED 127.0.0.1:5432`), NOT the `postgres` container and NOT the Docker host! (In Kubernetes, containers *inside the same Pod* share one `netns` and `localhost`, whereas **two separate Pods never share `localhost`**.)',
            '**Trap 9B — Legacy `docker0` Bridge vs. User-Defined Bridge / CoreDNS:** Containers launched with `docker run` without `--network <custom-net>` attach to the default `docker0` bridge, where Docker intentionally disables automatic container-name DNS (`Could not resolve host: postgres`). Always use a user-defined Docker network (or Docker Compose, which creates one automatically and wires Docker\'s embedded DNS at `127.0.0.11:53`). In Kubernetes, verify `dig <svc>.<namespace>.svc.cluster.local` inside an ephemeral debug container (`kubectl debug -it <pod> --image=nicolaka/netshoot`).',
            '**Trap 9C — Host Published Port (`-p`) vs. Internal Container Port & K8s Selector/`targetPort` Mismatch:** Publishing `docker run -p 15432:5432 postgres` exposes `15432` to the **host/outside world** via `iptables` DNAT, while sibling containers on the Docker network talk directly to the container\'s real listener **`postgres:5432`**! In Kubernetes, run `kubectl describe svc <name>` and `kubectl get endpointslices -l kubernetes.io/service-name=<name>`: if `Endpoints` is `<none>`, either `spec.selector` labels have a typo or the target Pods failed their `readinessProbe`; if endpoints exist but reset immediately, check `Service.spec.ports[].targetPort` against `ss -tulnp` inside the Pod!',
            '**Trap 9D — Kubernetes `NetworkPolicy` Blocking Traffic or `UDP/TCP 53` DNS Egress:** As soon as *any* `NetworkPolicy` selects a Pod for `Ingress` or `Egress`, unmatched traffic flips from default-allow to **default-deny (silent drop -> timeout)**! A classic outage occurs when an engineer adds a strict `Egress` `NetworkPolicy` allowing `TCP 5432` to RDS while forgetting to allow `UDP/53` + `TCP/53` egress to `kube-system` CoreDNS — breaking every hostname lookup in the Pod!',
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'DevOps Engineer Perspective: In Kubernetes, `kubectl get svc,endpointslices -n <ns>` takes two seconds and catches 80% of service outages immediately. An empty `EndpointSlice` means label selector mismatch or failing readiness probes — saving you from wasting half an hour debugging CNI plugins or CoreDNS when zero healthy Pods are registered behind the virtual IP!',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-diagnosing-real-world-network-failures-4',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Diagnose missing intermediate CA certificates ("works in browser, fails in curl/CLI")',
      prompt:
        'After rotating the TLS certificate on `https://webhooks.example.com`, Chrome and Safari on macOS load the URL with a valid padlock, but Stripe’s webhook delivery engine, `curl https://webhooks.example.com`, and Python `requests` all fail immediately after TCP connect with `SSL certificate problem: unable to get local issuer certificate`. What is the root cause and proper fix?',
      options: [
        {
          id: 'opt-missing-intermediate-chain',
          label: 'The server was configured with only the leaf certificate (`cert.pem`) instead of the full certificate chain (`fullchain.pem` = leaf + intermediate CA); desktop browsers fetched/cached the missing intermediate via AIA, whereas strict CLI/webhook TLS stacks require the server to present intermediate certificates during `ServerHello`/`Certificate`',
          correct: true,
          explanation:
            'Always configure Nginx, Envoy, and Ingress secrets with `fullchain.pem` (leaf followed by intermediate CA certificates) and verify with `curl -sv` or `openssl s_client`, never relying on a desktop browser test alone.',
        },
        {
          id: 'opt-fix-with-curl-k',
          label: 'Ask webhook senders and backend Python clients to set `verify=False` / `--insecure` because CLI tools do not support TLS 1.3',
          correct: false,
          explanation:
            '`curl` and Python `requests` fully support TLS 1.3; disabling certificate verification exposes production webhook and API traffic to trivial Man-in-the-Middle attacks.',
        },
        {
          id: 'opt-firewall-blocks-443',
          label: 'A cloud Security Group is blocking inbound TCP port 443 for non-browser User-Agent headers',
          correct: false,
          explanation:
            'Security Groups operate at Layer 3/4 (they cannot inspect encrypted HTTP `User-Agent` headers), and `curl` already completed the TCP 3-way handshake before raising the TLS issuer error.',
        },
        {
          id: 'opt-root-ca-in-bundle',
          label: 'The server forgot to include its private key inside `fullchain.pem` so clients can verify signatures',
          correct: false,
          explanation:
            'NEVER place a private key inside a public certificate chain! Clients verify signatures using public keys and intermediate CA certificates chained up to a locally trusted Root CA.',
        },
      ],
    },
    {
      id: 'net-kc-diagnosing-real-world-network-failures-5',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Distinguish HTTP 502 Bad Gateway from HTTP 504 Gateway Timeout on the proxy-to-upstream leg',
      prompt:
        'Users calling `https://shop.example.com/api/checkout` receive an `HTTP/2 504 Gateway Timeout` response from your AWS Application Load Balancer / NGINX ingress after **exactly `30.002` seconds**. NGINX `error.log` records: `upstream timed out (110: Connection timed out) while reading response header from upstream`. Which statement is guaranteed to be true?',
      options: [
        {
          id: 'opt-504-read-timeout',
          label: 'Client -> Proxy HTTPS AND Proxy -> Backend TCP connection + HTTP request transmission ALL succeeded; the backend application accepted the request but failed to emit HTTP response headers before the `30s` `proxy_read_timeout` expired (e.g., locked DB row, exhausted connection pool, or hung downstream call)',
          correct: true,
          explanation:
            'Notice the exact NGINX phase phrase: `while reading response header from upstream` (at `30s`) proves `connect()` and request write already succeeded! By contrast, a network/firewall drop between proxy and backend fails `while connecting to upstream` at `proxy_connect_timeout` (`~5s`), and a crashed listener returning `RST` yields `502 Bad Gateway` in milliseconds.',
        },
        {
          id: 'opt-client-dns-broken',
          label: 'Users’ browsers failed to resolve `shop.example.com` in DNS',
          correct: false,
          explanation:
            'The browser received a signed HTTPS `HTTP/2 504` response directly from `shop.example.com`’s ingress proxy.',
        },
        {
          id: 'opt-backend-port-closed-rst',
          label: 'The backend container crashed and is returning immediate `TCP RST` (`Connection refused`) on port 8080',
          correct: false,
          explanation:
            'An immediate `Connection refused` (`RST`) while connecting to upstream produces **`502 Bad Gateway`** in milliseconds, not a 30-second `504` read timeout.',
        },
        {
          id: 'opt-sg-blocks-inbound-443',
          label: 'The load balancer’s inbound Security Group is blocking public port `443`',
          correct: false,
          explanation:
            'If public port `443` were blocked on the load balancer, clients would see a browser `ERR_CONNECTION_TIMED_OUT`, never an `HTTP/2 504` status page from the load balancer.',
        },
      ],
    },
    {
      id: 'net-kc-diagnosing-real-world-network-failures-6',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Diagnose container network namespace (netns) localhost isolation and Docker port mapping',
      prompt:
        'In Docker Compose, container `payments-api` needs to connect to container `postgres-db` (which publishes `ports: ["15432:5432"]` so developers can also connect from their MacBook GUI client). Inside `payments-api`, `DATABASE_URL` is set to `postgresql://localhost:15432/payments`, and startup fails immediately with `ECONNREFUSED 127.0.0.1:15432`. Which `DATABASE_URL` fixes container-to-container connectivity on the Compose network?',
      options: [
        {
          id: 'opt-compose-service-5432',
          label: '`postgresql://postgres-db:5432/payments` — using the Compose service DNS name (`postgres-db` resolved via Docker’s `127.0.0.11` DNS) and the container’s internal listening port (`5432`, not host-mapped `15432` and never `localhost`)',
          correct: true,
          explanation:
            'Inside `payments-api`, `localhost` (`127.0.0.1`) points exclusively to `payments-api`’s own isolated network namespace, and `15432` is only mapped on the host’s NAT rules. East-west traffic on the Compose bridge connects directly to `postgres-db:5432`.',
        },
        {
          id: 'opt-localhost-5432',
          label: '`postgresql://localhost:5432/payments` — changing only the port from `15432` to `5432` while keeping `localhost`',
          correct: false,
          explanation:
            '`localhost` inside `payments-api` still points to `payments-api`’s own isolated `lo` interface, where PostgreSQL is not running.',
        },
        {
          id: 'opt-compose-service-15432',
          label: '`postgresql://postgres-db:15432/payments` — using the host-published port `15432` on the container IP',
          correct: false,
          explanation:
            'Inside `postgres-db`’s network namespace, PostgreSQL listens on `:5432`, not `:15432`; `-p 15432:5432` only creates a host-level `DNAT` rule from host `:15432` -> container `:5432`.',
        },
        {
          id: 'opt-disable-tls',
          label: '`postgresql://127.0.0.1:15432/payments?sslmode=disable`',
          correct: false,
          explanation:
            '`127.0.0.1` is identical to `localhost` (still isolated inside `payments-api`’s network namespace) and fails before PostgreSQL `sslmode` is ever negotiated.',
        },
      ],
    },
  ],
};

const capstoneFailedApiRequestLab: LabBody = {
  difficulty: 'advanced',
  estimatedTime: '30–40 minutes',
  description:
    'Step into the incident commander seat for a realistic SEV-1 production outage: right after a Terraform network-hardening merge and backend rollout, every `POST https://checkout.example.com/v1/checkout` request fails at the API Gateway with `504 Gateway Timeout` after `5.001 seconds`. Inspect concrete CLI evidence across all 8 layers (local config, DNS, IP routing, Security Group + stateless NACL rules, TCP socket/packet state, TLS certificates, reverse proxy logs, and backend app health), rule out red herrings, and design a least-privilege remediation.',
  learningObjectives: [
    'Evaluate concrete diagnostic outputs across all 8 layers (1. Local config, 2. DNS, 3. IP routing, 4. Firewall/SG/NACL, 5. TCP connectivity, 6. TLS handshake, 7. Reverse proxy, 8. Backend app)',
    'Rule out three classic incident false leads with evidence: `ping` `100% packet loss` when ICMP is blocked, HTTP `504` blamed on database latency when `connect()` timed out at `5.001s`, and internal HTTPS blamed on TLS certificates when TCP never reached `ClientHello`',
    'Correlate client `SYN-SENT` timeouts with server `SYN-RECV` sockets and `tcpdump` traces to pinpoint a stateless Subnet NACL outbound ephemeral-port drop',
    'Select a least-privilege network fix and post-incident verification workflow without opening `0.0.0.0/0` or disabling TLS verification',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'network-diagnostic-toolkit',
      label: 'The Network Diagnostic Toolkit',
      description: 'Interpret `dig`, `ip route`, `ping`, `curl -v`, `ss -tulnp`/`ss -tan`, and `tcpdump` outputs accurately.',
    },
    {
      type: 'concept',
      id: 'diagnosing-real-world-network-failures',
      label: 'Diagnosing Real-World Network Failures',
      description: 'Apply structured layer isolation across DNS, routing, stateful SGs vs. stateless NACLs, TCP, TLS, and `502`/`504` proxies.',
    },
  ],
  content: {
    scenario: `INCIDENT BRIEF — SEV-1 Checkout Outage (VPC 10.40.0.0/16)
At 14:10 UTC, two changes shipped simultaneously: (1) Orders API v2.4 deployed onto \`orders-app-01\` (\`10.40.20.45\` in \`private-orders-subnet\` \`10.40.20.0/24\`), and (2) Security merged Terraform PR #412 hardening Subnet NACLs around \`private-orders-subnet\`. Immediately, 100% of external customer calls to \`api-gw-prod\` (\`10.40.1.18\` in \`public-dmz-subnet\` \`10.40.1.0/24\`) began failing with \`HTTP/2 504 Gateway Timeout\` after \`5.001s\` when proxying to \`https://orders-api.internal.example.com:8443/v1/checkout\`.

Three engineers in the incident channel are shouting conflicting theories:
- Engineer A: "ping 10.40.20.45 has 100% packet loss! VPC routing to the private subnet is completely broken!"
- Engineer B: "Clients get HTTP 504 Gateway Timeout — v2.4 introduced a slow PostgreSQL lock!"
- Engineer C: "Upstream uses port 8443 with an internal CA — let's set proxy_ssl_verify off in NGINX right now!"

You gather ground-truth evidence across all 8 layers before touching production:

[1. Local Config on api-gw-prod (10.40.1.18)]
  /etc/hosts      -> 127.0.0.1 localhost (no stale overrides)
  /etc/resolv.conf-> nameserver 10.40.0.2
  NGINX upstream  -> proxy_pass https://orders-api.internal.example.com:8443;
                     proxy_connect_timeout 5s; proxy_read_timeout 30s;
                     proxy_ssl_server_name on;
                     proxy_ssl_trusted_certificate /etc/ssl/internal-ca.pem;

[2. DNS Resolution on api-gw-prod]
  $ dig +short orders-api.internal.example.com
  10.40.20.45
  $ getent ahosts orders-api.internal.example.com
  10.40.20.45     STREAM orders-api.internal.example.com

[3. IP Routing & ICMP on api-gw-prod]
  $ ip route get 10.40.20.45
  10.40.20.45 dev eth0 src 10.40.1.18 uid 0   (Both subnet route tables have: 10.40.0.0/16 -> local)
  $ ping -c 2 -W 1 10.40.20.45
  2 packets transmitted, 0 received, 100% packet loss

[4. Firewall / Security Groups & Stateless Subnet NACL]
  sg-api-gw (Stateful)       -> Egress: ALLOW ALL (0.0.0.0/0)
  sg-orders-app (Stateful)   -> Ingress: ALLOW TCP 8443 from 10.40.1.0/24 (No ICMP rule) | Egress: ALLOW ALL
  nacl-private-orders (Stateless Subnet NACL on 10.40.20.0/24, updated in PR #412):
    Inbound  Rule 100: ALLOW TCP 8443 from 10.40.1.0/24
    Inbound  Rule 110: ALLOW TCP 1024-65535 from 0.0.0.0/0 (return traffic for outbound HTTPS/DB calls)
    Inbound  Rule *  : DENY ALL
    Outbound Rule 100: ALLOW TCP 443 to 0.0.0.0/0       (external payment gateway egress)
    Outbound Rule 110: ALLOW TCP 5432 to 10.40.30.0/24  (PostgreSQL subnet egress)
    Outbound Rule *  : DENY ALL

[5. TCP Connectivity & Wire Capture]
  On api-gw-prod (10.40.1.18):
    $ curl --cacert /etc/ssl/internal-ca.pem -sv --connect-timeout 5 https://orders-api.internal.example.com:8443/v1/healthz
    * Trying 10.40.20.45:8443...
    * connect to 10.40.20.45 port 8443 failed: Connection timed out
    (Zero TLS ClientHello bytes sent!)
  On orders-app-01 (10.40.20.45):
    $ sudo tcpdump -i eth0 -nn -c 4 'tcp port 8443 and host 10.40.1.18'
    14:18:02.100 IP 10.40.1.18.49812 > 10.40.20.45.8443: Flags [S], seq 310948102, length 0
    14:18:02.100 IP 10.40.20.45.8443 > 10.40.1.18.49812: Flags [S.], seq 918273645, ack 310948103, length 0
    14:18:03.104 IP 10.40.1.18.49812 > 10.40.20.45.8443: Flags [S], seq 310948102, length 0
    14:18:03.104 IP 10.40.20.45.8443 > 10.40.1.18.49812: Flags [S.], seq 918273645, ack 310948103, length 0
    $ ss -tan '( sport = :8443 )'
    State      Recv-Q Send-Q Local Address:Port   Peer Address:Port
    LISTEN     0      511    0.0.0.0:8443         0.0.0.0:*
    SYN-RECV   0      0      10.40.20.45:8443     10.40.1.18:49812

[6. TLS Certificate Check on orders-app-01]
  $ curl --cacert /etc/ssl/internal-ca.pem -sv -o /dev/null --resolve orders-api.internal.example.com:8443:127.0.0.1 https://orders-api.internal.example.com:8443/v1/healthz
  * SSL connection using TLSv1.3 / subjectAltName: DNS:orders-api.internal.example.com matched
  < HTTP/2 200  (completed in 4 ms)

[7. Reverse Proxy Logs on api-gw-prod]
  [error] upstream timed out (110: Connection timed out) while connecting to upstream, upstream: "https://10.40.20.45:8443/v1/checkout" (elapsed: 5.001s)

[8. Backend Application & DB Health on orders-app-01]
  $ sudo ss -tulnp '( sport = :8443 )' -> LISTEN 0 511 0.0.0.0:8443 users:(("orders-api",pid=1842,fd=8))
  CPU: 2% | Memory: 310 MB / 4 GB | PostgreSQL pool: 0 active / 20 idle (zero /v1/checkout requests logged!)`,
    requirements: [
      'Restore `api-gw-prod` (`10.40.1.0/24`) -> `orders-app-01` (`10.40.20.0/24:8443`) HTTPS connectivity immediately with zero downtime',
      'Account for all 8 layers of evidence and explicitly disprove false leads (`ping` loss, DB slowness, TLS CA distrust, loopback bind)',
      'Preserve strict defense-in-depth segmentation around `private-orders-subnet` (`10.40.20.0/24`)',
      'Verify end-to-end DNS, TCP, TLS 1.3 (`SAN` + internal CA), and HTTP status/latency after applying the fix',
    ],
    constraints: [
      'Never open Subnet NACL or Security Group rules to `0.0.0.0/0` where traffic is strictly internal (`10.40.1.0/24`)',
      'Never disable TLS verification (`proxy_ssl_verify off` or `curl -k` as a workaround) between `api-gw-prod` and `orders-app-01`',
      'Do not roll back `orders-api` v2.4 or modify PostgreSQL if evidence exonerates the application layer',
    ],
    decisions: [
      {
        id: 'd1-triage-false-leads',
        question: '1. Layers 1–3 Triage: How do you evaluate Engineer A’s claim ("ping has 100% packet loss, so DNS or VPC routing to 10.40.20.45 is broken")?',
        type: 'single-choice',
        options: [
          {
            id: 'd1-opt-routing-ok-icmp-sg',
            label: 'Exonerate local config, DNS, and VPC routing: `dig` + `getent` both resolve `10.40.20.45`, `tcpdump` on `orders-app-01` proves `TCP SYN` packets physically arrive at `10.40.20.45`, and `ping` failed ONLY because `sg-orders-app` has no inbound ICMP rule',
            description: 'Treat `ping` failure as an expected ICMP firewall artifact since server `tcpdump` already saw `10.40.1.18 -> 10.40.20.45` `SYN` frames.',
            feedback: {
              rating: 'effective',
              text: 'Spot on. Seeing inbound `Flags [S]` arrive on `orders-app-01`’s `eth0` proves local config, DNS/`/etc/hosts`, forward VPC routing (`10.40.0.0/16 -> local`), NACL Inbound Rule 100, and `sg-orders-app` Inbound `TCP 8443` all worked — while `sg-orders-app` omitting ICMP explains the `ping` red herring.',
            },
          },
          {
            id: 'd1-opt-add-nat-gw-route',
            label: 'Agree with Engineer A: add a NAT Gateway route between `10.40.1.0/24` and `10.40.20.0/24` until `ping` succeeds',
            description: 'Modify VPC subnet route tables to route intra-VPC traffic through a NAT Gateway.',
            feedback: {
              rating: 'ineffective',
              text: 'Intra-VPC subnets within `10.40.0.0/16` route directly via the implicit `local` router without NAT, and server `tcpdump` already proved forward packets arrive at `10.40.20.45`!',
            },
          },
          {
            id: 'd1-opt-allow-icmp-everywhere',
            label: 'Open `ICMP ALL` from `0.0.0.0/0` in both the Security Group and NACL first because TCP cannot work when ICMP Echo is blocked',
            description: 'Assume TCP 3-way handshakes depend on ICMP Echo Reply.',
            feedback: {
              rating: 'ineffective',
              text: 'TCP port `8443` does not use ICMP Echo (`Type 8`/`0`). Opening `ICMP` to `0.0.0.0/0` widens perimeter exposure without fixing the dropped `TCP SYN-ACK`.',
            },
          },
        ],
      },
      {
        id: 'd2-proxy-and-tls-isolation',
        question: '2. Layers 6–8 Triage: How do you evaluate Engineer B ("HTTP 504 means slow PostgreSQL in v2.4") and Engineer C ("TLS 8443 cert is failing — set proxy_ssl_verify off")?',
        type: 'single-choice',
        options: [
          {
            id: 'd2-opt-connect-timeout-pre-tls',
            label: 'Exonerate TLS, v2.4 app code, and PostgreSQL: NGINX timed out `while connecting to upstream` at `5.001s` (`proxy_connect_timeout 5s`), `curl -v` sent zero TLS bytes because TCP never left `SYN-SENT`, and local `--resolve` on `orders-app-01` proved `0.0.0.0:8443`, TLS 1.3 `SAN`, and `/v1/healthz` respond `200 OK` in `4 ms`',
            description: 'Distinguish a 5-second TCP connect-phase `504` from a 30-second app read-phase `504` and note TLS cannot start before TCP completes.',
            feedback: {
              rating: 'effective',
              text: 'Exact protocol discipline! `while connecting to upstream` at `5.001s` + zero `/v1/checkout` app logs + `4 ms` local `TLSv1.3` `200 OK` proves neither TLS nor `orders-api` v2.4 was ever reached from `api-gw-prod`.',
            },
          },
          {
            id: 'd2-opt-rollback-v24-and-bump-timeout',
            label: 'Roll back `orders-api` v2.4 immediately and raise NGINX `proxy_read_timeout` from `30s` to `120s`',
            description: 'Treat every `504 Gateway Timeout` as a backend application regression.',
            feedback: {
              rating: 'ineffective',
              text: 'Rolling back v2.4 will fail identically because `orders-api` received zero requests (`0 active` DB connections) and the timeout occurred at `proxy_connect_timeout 5s`, not `proxy_read_timeout 30s`!',
            },
          },
          {
            id: 'd2-opt-disable-proxy-ssl-verify',
            label: 'Set `proxy_ssl_verify off;` on `api-gw-prod` as a precaution while investigating',
            description: 'Disable upstream TLS X.509 validation in NGINX.',
            feedback: {
              rating: 'ineffective',
              text: 'Harmful and useless: TLS handshakes only begin *after* TCP completes (`SYN -> SYN-ACK -> ACK`), so `proxy_ssl_verify off` changes nothing while introducing an active MitM vulnerability violating security constraints.',
            },
          },
        ],
      },
      {
        id: 'd3-exact-root-cause',
        question: '3. Layers 4–5 Root Cause: What exact mechanism explains `curl` stalling at `Trying 10.40.20.45:8443...` while `orders-app-01` shows `SYN-RECV` and `[S.]` leaving `eth0`?',
        type: 'single-choice',
        options: [
          {
            id: 'd3-opt-stateless-nacl-outbound-ephemeral',
            label: 'Stateless `nacl-private-orders` allows inbound `TCP 8443` (Rule 100), so `SYN` reaches `orders-app-01` (`SYN-RECV`), but its Outbound rules only allow `TCP 443` and `TCP 5432` — hitting `Outbound Rule *: DENY ALL` and silently dropping every return `SYN-ACK` addressed to `api-gw-prod`’s ephemeral source port (`49812` in `1024–65535`)',
            description: 'PR #412 authored outbound NACL rules for **initiated** egress (`:443`, `:5432`) but forgot **return** ephemeral ports (`1024–65535`) for inbound `:8443` clients.',
            feedback: {
              rating: 'effective',
              text: 'Bullseye! Unlike stateful `sg-orders-app`, stateless `nacl-private-orders` inspects outbound `SYN-ACK` packets (`sport=8443 -> dport=49812`) against its Outbound ACL table with zero memory of the inbound `SYN`. Because `49812` matches neither `:443` nor `:5432`, `DENY ALL` drops every `SYN-ACK` at the subnet boundary!',
            },
          },
          {
            id: 'd3-opt-loopback-bind-8443',
            label: '`orders-api` v2.4 bound `127.0.0.1:8443` instead of `0.0.0.0:8443`',
            description: 'Blame a loopback-only socket bind on `orders-app-01`.',
            feedback: {
              rating: 'ineffective',
              text: 'Contradicted by two pieces of evidence: `ss -tulnp` explicitly shows `0.0.0.0:8443`, and a `127.0.0.1` bind replies `[R.]` (`Connection refused`) in `1 ms` rather than entering `SYN-RECV` and transmitting `[S.]`!',
            },
          },
          {
            id: 'd3-opt-sg-orders-outbound',
            label: 'Stateful `sg-orders-app` is blocking outbound `SYN-ACK` responses on port `8443`',
            description: 'Blame the EC2/VM Security Group outbound rule.',
            feedback: {
              rating: 'ineffective',
              text: 'Two reasons this is impossible: `sg-orders-app` already has `Egress: ALLOW ALL`, AND Security Groups are **stateful** (inbound allow on `8443` automatically permits return `SYN-ACK` traffic regardless of outbound rules). Furthermore, `tcpdump` on `eth0` wouldn’t behave identically if blocked outbound inside guest `iptables`, whereas Subnet NACLs drop frames after leaving the VM subnet!',
            },
          },
        ],
      },
      {
        id: 'd4-least-privilege-fix',
        question: '4. Remediation: Which Terraform / network change resolves the outage while honoring least-privilege constraints?',
        type: 'single-choice',
        options: [
          {
            id: 'd4-opt-scoped-ephemeral-nacl',
            label: 'Add Outbound Rule `120` on `nacl-private-orders`: `ALLOW TCP 1024–65535` strictly to destination CIDR `10.40.1.0/24` (`public-dmz-subnet`), keeping `sg-orders-app` (`ALLOW TCP 8443` from `10.40.1.0/24`) and TLS verification intact',
            description: 'Permit stateless NACL return ephemeral TCP segments strictly back to the API Gateway subnet CIDR.',
            feedback: {
              rating: 'effective',
              text: 'Optimal least-privilege engineering: scoping `TCP 1024–65535` outbound strictly to `10.40.1.0/24` allows `SYN-ACK` and TLS/HTTP response segments back to `api-gw-prod` while stateful `sg-orders-app` still prevents `orders-app-01` from initiating unauthorized new connections into `10.40.1.0/24` (if egress SG is tightened) and blocks arbitrary subnets.',
            },
          },
          {
            id: 'd4-opt-ephemeral-vpc-cidr',
            label: 'Add Outbound Rule `120` on `nacl-private-orders`: `ALLOW TCP 1024–65535` to the entire internal VPC CIDR `10.40.0.0/16` (keeping TLS verification intact)',
            description: 'Allow ephemeral return ports across the private VPC CIDR `10.40.0.0/16` without exposing `0.0.0.0/0`.',
            feedback: {
              rating: 'partial',
              text: 'Acceptable and restores service without opening `0.0.0.0/0` or weakening TLS, though broader than strictly necessary since only `10.40.1.0/24` (`public-dmz-subnet`) is authorized to call `:8443`.',
            },
          },
          {
            id: 'd4-opt-nacl-allow-all-world',
            label: 'Replace `nacl-private-orders` Inbound and Outbound rules with `Rule 50: ALLOW ALL (0.0.0.0/0)` so NACLs never cause an incident again',
            description: 'Disable subnet-level NACL segmentation entirely.',
            feedback: {
              rating: 'ineffective',
              text: 'Violates both the defense-in-depth requirement and the explicit constraint never to open NACL rules to `0.0.0.0/0` for internal-only services.',
            },
          },
          {
            id: 'd4-opt-nacl-outbound-8443',
            label: 'Add Outbound Rule `120` on `nacl-private-orders`: `ALLOW TCP 8443` to `10.40.1.0/24`',
            description: 'Match the server’s **source** port `8443` as the NACL outbound port range.',
            feedback: {
              rating: 'ineffective',
              text: 'Classic stateless NACL mistake! Cloud NACL port rules match the packet’s **destination port**, NOT its source port! On a return `SYN-ACK` from `10.40.20.45:8443 -> 10.40.1.18:49812`, the destination port is ephemeral **`49812`** (`1024–65535`), so allowing outbound `TCP 8443` leaves the outage 100% broken!',
            },
          },
        ],
      },
      {
        id: 'd5-post-fix-verification',
        question: '5. Post-Incident Verification: How should you confirm full recovery and prevent regression?',
        type: 'single-choice',
        options: [
          {
            id: 'd5-opt-full-layered-verify',
            label: 'From `api-gw-prod`, run `curl --cacert /etc/ssl/internal-ca.pem -sv -w` against `https://orders-api.internal.example.com:8443/v1/healthz` (confirming `TLSv1.3` + `HTTP/2 200` in `< 50 ms`), verify `SYN-RECV` queue cleared to `ESTABLISHED` in `ss -tan` on `orders-app-01`, verify live `/v1/checkout` `200`/`201` metrics & NGINX logs, and add an automated CI check for paired inbound/outbound ephemeral rules on stateless NACLs',
            description: 'Verify transport state (`ss`), strict-CA TLS + HTTP latency (`curl -w`), gateway error rate, and CI guardrail.',
            feedback: {
              rating: 'effective',
              text: 'Comprehensive verification: proves TCP handshake (`SYN-RECV` -> `ESTABLISHED`), strict internal-CA TLS validation, gateway `/v1/checkout` recovery, and prevents repeat stateless-NACL regressions in Terraform CI.',
            },
          },
          {
            id: 'd5-opt-curl-k-only',
            label: 'Run `curl -k https://10.40.20.45:8443/v1/healthz` once from `api-gw-prod` and close the incident',
            description: 'Test raw IP with `-k` (`--insecure`), skipping DNS, SNI, SAN, CA chain, and NGINX gateway path.',
            feedback: {
              rating: 'partial',
              text: 'Proves TCP `8443` unblocked, but `-k` against a raw IP skips DNS, TLS SNI, SAN matching, internal CA trust, and the actual NGINX `/v1/checkout` route — leaving upper-layer regressions untested.',
            },
          },
          {
            id: 'd5-opt-ping-verify',
            label: 'Run `ping -c 4 10.40.20.45` from `api-gw-prod` until `0% packet loss` appears',
            description: 'Use ICMP `ping` as the recovery gate.',
            feedback: {
              rating: 'ineffective',
              text: '`sg-orders-app` still intentionally blocks ICMP, so `ping` will continue showing `100% packet loss` even after `TCP 8443` HTTPS traffic is 100% healthy!',
            },
          },
        ],
      },
    ],
    solutions: [
      {
        id: 'sol-optimal',
        decisionValues: {
          'd1-triage-false-leads': 'd1-opt-routing-ok-icmp-sg',
          'd2-proxy-and-tls-isolation': 'd2-opt-connect-timeout-pre-tls',
          'd3-exact-root-cause': 'd3-opt-stateless-nacl-outbound-ephemeral',
          'd4-least-privilege-fix': 'd4-opt-scoped-ephemeral-nacl',
          'd5-post-fix-verification': 'd5-opt-full-layered-verify',
        },
        assessment: 'optimal',
        explanation:
          'Textbook SEV-1 network engineering! You exonerated DNS, VPC routing, `ping` (ICMP blocked by `sg-orders-app`), TLS, and PostgreSQL using timing and packet-capture evidence, correlated `SYN-SENT` on `api-gw-prod` with `SYN-RECV` on `orders-app-01` to pinpoint the stateless `nacl-private-orders` outbound ephemeral drop, scoped `ALLOW TCP 1024–65535` strictly to `10.40.1.0/24`, and verified full TCP + strict-CA TLS + NGINX recovery.',
        tradeoffs:
          'Stateless NACLs always allow the broad ephemeral port range (`1024–65535`) back to authorized client subnets; pairing them with stateful Security Groups (`sg-orders-app` + `sg-api-gw`) preserves tight per-port connection-state enforcement.',
      },
      {
        id: 'sol-acceptable-vpc-ephemeral',
        decisionValues: {
          'd1-triage-false-leads': 'd1-opt-routing-ok-icmp-sg',
          'd2-proxy-and-tls-isolation': 'd2-opt-connect-timeout-pre-tls',
          'd3-exact-root-cause': 'd3-opt-stateless-nacl-outbound-ephemeral',
          'd4-least-privilege-fix': 'd4-opt-ephemeral-vpc-cidr',
          'd5-post-fix-verification': 'd5-opt-full-layered-verify',
        },
        assessment: 'acceptable',
        explanation:
          'Your root-cause analysis and verification are spot-on, and allowing outbound `TCP 1024–65535` to the internal VPC CIDR `10.40.0.0/16` restores checkout traffic immediately without exposing `0.0.0.0/0` or weakening TLS.',
        tradeoffs:
          'Allowing ephemeral outbound across `10.40.0.0/16` is slightly wider than scoping strictly to `10.40.1.0/24`, though stateful `sg-orders-app` still restricts inbound `:8443` to `10.40.1.0/24`.',
      },
      {
        id: 'sol-suboptimal-weak-verify',
        decisionValues: {
          'd1-triage-false-leads': 'd1-opt-routing-ok-icmp-sg',
          'd2-proxy-and-tls-isolation': 'd2-opt-connect-timeout-pre-tls',
          'd3-exact-root-cause': 'd3-opt-stateless-nacl-outbound-ephemeral',
          'd4-least-privilege-fix': 'd4-opt-scoped-ephemeral-nacl',
          'd5-post-fix-verification': 'd5-opt-curl-k-only',
        },
        assessment: 'suboptimal',
        explanation:
          'You nailed the root cause and applied the exact least-privilege NACL rule, but verifying only with `curl -k https://10.40.20.45:8443` skipped DNS, TLS SNI/SAN/CA verification, and the live NGINX `/v1/checkout` upstream path.',
        tradeoffs:
          'Saves 30 seconds during verification at the risk of missing a secondary TLS SNI/CA or NGINX route misconfiguration.',
      },
      {
        id: 'sol-problematic-dest-port-8443-trap',
        decisionValues: {
          'd1-triage-false-leads': 'd1-opt-routing-ok-icmp-sg',
          'd2-proxy-and-tls-isolation': 'd2-opt-connect-timeout-pre-tls',
          'd3-exact-root-cause': 'd3-opt-stateless-nacl-outbound-ephemeral',
          'd4-least-privilege-fix': 'd4-opt-nacl-outbound-8443',
          'd5-post-fix-verification': 'd5-opt-full-layered-verify',
        },
        assessment: 'problematic',
        explanation:
          'You identified the stateless NACL drop accurately, but added `ALLOW TCP 8443` outbound instead of `ALLOW TCP 1024–65535`! Because NACL port filters evaluate the packet’s **destination** port (`49812` on the return `SYN-ACK`, not source port `8443`), checkout remains 100% down after your Terraform apply.',
        tradeoffs:
          'Demonstrates why understanding 5-tuple source/destination port reversal (`10.40.20.45:8443 -> 10.40.1.18:49812`) is essential when editing stateless ACLs.',
      },
      {
        id: 'sol-problematic-allow-all-world',
        decisionValues: {
          'd1-triage-false-leads': 'd1-opt-routing-ok-icmp-sg',
          'd2-proxy-and-tls-isolation': 'd2-opt-connect-timeout-pre-tls',
          'd3-exact-root-cause': 'd3-opt-stateless-nacl-outbound-ephemeral',
          'd4-least-privilege-fix': 'd4-opt-nacl-allow-all-world',
          'd5-post-fix-verification': 'd5-opt-full-layered-verify',
        },
        assessment: 'problematic',
        explanation:
          'Opening `nacl-private-orders` Inbound and Outbound to `ALLOW ALL (0.0.0.0/0)` unblocks traffic only by destroying the subnet defense-in-depth boundary and violating security constraints.',
        tradeoffs:
          'Trades a 1-line scoped ephemeral rule (`TCP 1024–65535` to `10.40.1.0/24`) for complete removal of subnet perimeter controls.',
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-diagnosing-real-world-network-failures': coreFailureScenariosLesson,
    'net-failure-playbooks-tls-http-localhost-containers': upperLayerAndContainerPlaybooksLesson,
  },
  labs: {
    'net-lab-capstone-failed-api-request': capstoneFailedApiRequestLab,
  },
  simulations: {},
};

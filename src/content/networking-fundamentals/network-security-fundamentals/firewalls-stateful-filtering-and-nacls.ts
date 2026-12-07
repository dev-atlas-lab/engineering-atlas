import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import {
  firewallRuleEvaluatorSimulation,
  firewallRuleEvaluatorValidationRules,
} from './firewall-rule-evaluator-simulation';
import { renderFirewallRuleEvaluatorState } from './firewall-rule-evaluator-view';

const statefulConntrackSequenceScene: SceneDefinition = {
  id: 'net-scene-stateful-conntrack-flow',
  type: 'sequence',
  title: 'Stateful Firewall 5-Tuple Matching, conntrack State Table, and Implicit Drop',
  description:
    'A stateful firewall inspects an inbound TCP SYN on port 443, inserts a bidirectional 5-tuple entry into conntrack so the server SYN-ACK returns automatically, and silently blocks an unauthorized SSH probe on port 22.',
  nodes: [
    {
      id: 'ext-client',
      type: 'client',
      label: 'Internet Client (198.51.100.42)',
      position: { x: 40, y: 60 },
      data: { 'Ephemeral Port': 52140, Role: 'External caller' },
      status: 'active',
    },
    {
      id: 'stateful-fw',
      type: 'firewall',
      label: 'Stateful Firewall / SG',
      position: { x: 300, y: 60 },
      data: { 'Inbound Allow': 'TCP 443', Conntrack: '0 active flows' },
      status: 'active',
    },
    {
      id: 'app-vm',
      type: 'server',
      label: 'App Server (10.20.2.18)',
      position: { x: 560, y: 60 },
      data: { Listener: '0.0.0.0:443', SSH: '10.20.1.0/24 only' },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'fw-seq-1',
      source: 'ext-client',
      target: 'stateful-fw',
      edgeType: 'request',
      label: '1. TCP SYN 198.51.100.42:52140 → 10.20.2.18:443',
      flow: 'allow',
    },
    {
      id: 'fw-seq-2',
      source: 'stateful-fw',
      target: 'app-vm',
      edgeType: 'request',
      label: '2. Rule IN-100 ALLOW → insert conntrack NEW',
      flow: 'allow',
    },
    {
      id: 'fw-seq-3',
      source: 'app-vm',
      target: 'stateful-fw',
      edgeType: 'response',
      label: '3. TCP SYN-ACK 10.20.2.18:443 → 198.51.100.42:52140',
      flow: 'allow',
    },
    {
      id: 'fw-seq-4',
      source: 'stateful-fw',
      target: 'ext-client',
      edgeType: 'response',
      label: '4. conntrack ESTABLISHED match → auto-permit reply',
      flow: 'allow',
    },
    {
      id: 'fw-seq-5',
      source: 'ext-client',
      target: 'stateful-fw',
      edgeType: 'request',
      label: '5. Unsolicited TCP SYN → :22 (DROP by IN-DEFAULT)',
      flow: 'blocked',
    },
  ],
  // Sequence invariant: states.length (6) === edges.length (5) + 1
  states: [
    {
      id: 'fw-st-0',
      label: 'Initial state — Policy loaded, conntrack empty',
      description:
        'The stateful firewall enforces inbound ALLOW TCP 443 from 0.0.0.0/0, restricts TCP 22 to 10.20.1.0/24, and drops all other unsolicited inbound packets.',
    },
    {
      id: 'fw-st-1',
      label: '1. Client sends TCP SYN to port 443',
      description:
        'The firewall extracts the 5-tuple {TCP, 198.51.100.42, 52140, 10.20.2.18, 443}, checks conntrack (miss), and evaluates the inbound rule chain.',
      edgeOverrides: { 'fw-seq-1': { animated: true, flow: 'allow' } },
    },
    {
      id: 'fw-st-2',
      label: '2. Rule IN-100 matches → conntrack records session',
      description:
        'Inbound rule IN-100 permits TCP 443. Before forwarding the SYN to 10.20.2.18, conntrack stores both the original tuple and the expected reversed reply tuple (:443 → :52140).',
      nodeOverrides: {
        'stateful-fw': {
          status: 'active',
          data: { 'Inbound Allow': 'TCP 443', Conntrack: '1 flow (SYN_RECV)' },
        },
      },
      edgeOverrides: { 'fw-seq-2': { animated: true, flow: 'allow' } },
    },
    {
      id: 'fw-st-3',
      label: '3. Server responds with TCP SYN-ACK to ephemeral port 52140',
      description:
        'The application server replies from source port 443 toward client ephemeral port 52140. No explicit outbound ephemeral port rule is needed on a stateful firewall.',
      edgeOverrides: { 'fw-seq-3': { animated: true, flow: 'allow' } },
    },
    {
      id: 'fw-st-4',
      label: '4. conntrack ESTABLISHED fast-path permits return packet',
      description:
        'The firewall matches the reply tuple in its connection table, promotes the entry to ESTABLISHED, and forwards SYN-ACK back to the client.',
      nodeOverrides: {
        'stateful-fw': {
          status: 'active',
          data: { 'Inbound Allow': 'TCP 443', Conntrack: '1 flow (ESTABLISHED)' },
        },
      },
      edgeOverrides: { 'fw-seq-4': { animated: true, flow: 'allow' } },
    },
    {
      id: 'fw-st-5',
      label: '5. Unsolicited SSH probe to port 22 is silently dropped',
      description:
        'When 198.51.100.42 probes TCP 22, it misses conntrack, fails the bastion CIDR check (10.20.1.0/24), and hits implicit default deny — dropping silently (ETIMEDOUT).',
      nodeOverrides: {
        'stateful-fw': {
          status: 'error',
          data: { 'Inbound Allow': 'TCP 443', Conntrack: '1 flow · 1 DROP (:22)' },
        },
      },
      edgeOverrides: { 'fw-seq-5': { animated: true, flow: 'blocked' } },
    },
  ],
};

const layeredNaclAndSecurityGroupScene: SceneDefinition = {
  id: 'net-scene-nacl-and-sg-defense-in-depth',
  type: 'topology',
  title: 'Defense in Depth: Stateless Subnet NACL + Stateful Instance Security Group / NSG',
  description:
    'Traffic crosses a stateless subnet NACL at the subnet perimeter and a stateful Security Group / NSG at the instance NIC, permitting HTTPS 443 and bastion SSH 22 while denying internet SSH and blocking direct internet-to-database access.',
  nodes: [
    {
      id: 'pub-caller',
      type: 'client',
      label: 'Public User (198.51.100.42)',
      position: { x: 20, y: 80 },
      data: { Source: '0.0.0.0/0', Ephemeral: '52140' },
      status: 'active',
    },
    {
      id: 'bastion-vm',
      type: 'host',
      label: 'Bastion Host (10.20.1.15)',
      position: { x: 20, y: 290 },
      data: { Subnet: '10.20.1.0/24', Role: 'Admin jump host' },
      status: 'active',
    },
    {
      id: 'subnet-nacl',
      type: 'policy',
      label: 'App Subnet NACL (Stateless)',
      position: { x: 260, y: 180 },
      data: {
        Boundary: 'Subnet 10.20.2.0/24',
        Inbound: '100 ALLOW 443 · 110 ALLOW 22 (10.20.1.0/24)',
        Outbound: '140 ALLOW TCP 1024–65535 (ephemeral)',
      },
      status: 'active',
    },
    {
      id: 'instance-sg',
      type: 'firewall',
      label: 'App Instance SG / NSG (Stateful)',
      position: { x: 470, y: 180 },
      data: {
        Boundary: 'vNIC eth0',
        State: 'conntrack enabled',
        Egress: 'TCP 5432 → 10.20.3.0/24',
      },
      status: 'active',
    },
    {
      id: 'app-instance',
      type: 'server',
      label: 'App Workload (10.20.2.18)',
      position: { x: 660, y: 120 },
      data: { Ports: '443 (TLS), 22 (SSH)', Tier: 'Application' },
      status: 'active',
    },
    {
      id: 'db-instance',
      type: 'database',
      label: 'PostgreSQL (10.20.3.30)',
      position: { x: 660, y: 310 },
      data: { Subnet: '10.20.3.0/24', 'Allowed Source': 'App SG / 10.20.2.0/24 :5432' },
      status: 'active',
    },
  ],
  boundaries: [
    {
      id: 'bnd-app-subnet',
      label: 'App Subnet 10.20.2.0/24 (NACL Perimeter)',
      kind: 'network',
      nodeIds: ['subnet-nacl', 'instance-sg', 'app-instance'],
    },
    {
      id: 'bnd-db-subnet',
      label: 'Isolated Data Subnet 10.20.3.0/24',
      kind: 'trust',
      nodeIds: ['db-instance'],
    },
  ],
  edges: [
    {
      id: 'https-to-nacl',
      source: 'pub-caller',
      target: 'subnet-nacl',
      edgeType: 'request',
      label: 'TCP 443 (ALLOW)',
      flow: 'allow',
    },
    {
      id: 'ssh-internet-denied',
      source: 'pub-caller',
      target: 'subnet-nacl',
      edgeType: 'request',
      label: 'TCP 22 from Internet (DENY)',
      flow: 'deny',
    },
    {
      id: 'bastion-to-nacl',
      source: 'bastion-vm',
      target: 'subnet-nacl',
      edgeType: 'request',
      label: 'TCP 22 from 10.20.1.15 (ALLOW)',
      flow: 'allow',
    },
    {
      id: 'nacl-to-sg',
      source: 'subnet-nacl',
      target: 'instance-sg',
      edgeType: 'request',
      label: 'Permitted subnet ingress',
      flow: 'allow',
    },
    {
      id: 'sg-to-app',
      source: 'instance-sg',
      target: 'app-instance',
      edgeType: 'request',
      label: 'Stateful NIC delivery',
      flow: 'allow',
    },
    {
      id: 'app-to-db',
      source: 'app-instance',
      target: 'db-instance',
      edgeType: 'data',
      label: 'TCP 5432 (App SG → DB SG)',
      flow: 'allow',
    },
    {
      id: 'pub-to-db-blocked',
      source: 'pub-caller',
      target: 'db-instance',
      edgeType: 'request',
      label: 'Direct :5432 (BLOCKED)',
      flow: 'blocked',
    },
  ],
  states: [
    {
      id: 'layer-overview',
      label: '1. Layered subnet NACL + NIC Security Group posture',
      description:
        'Public HTTPS (443) and bastion SSH (22) pass both the stateless subnet NACL and stateful NIC Security Group, while direct public SSH and direct database access are explicitly denied.',
    },
    {
      id: 'stateless-missing-ephemeral',
      label: '2. Failure mode: Stateless NACL missing outbound ephemeral rule',
      description:
        'If an operator removes outbound TCP 1024–65535 from the stateless NACL, inbound SYN on 443 still reaches the App VM, but the return SYN-ACK to client port 52140 is dropped at the subnet boundary!',
      nodeOverrides: {
        'subnet-nacl': {
          status: 'error',
          data: {
            Boundary: 'Subnet 10.20.2.0/24',
            Inbound: '100 ALLOW TCP 443',
            Outbound: 'MISSING 1024–65535 → DROPS SYN-ACK!',
          },
        },
      },
      edgeOverrides: {
        'https-to-nacl': { flow: 'blocked', label: 'Return SYN-ACK :52140 DROPPED' },
      },
    },
    {
      id: 'least-privilege-db-tier',
      label: '3. Least-privilege east-west tier isolation',
      description:
        'PostgreSQL (10.20.3.30:5432) accepts TCP 5432 exclusively from the App Security Group / 10.20.2.0/24; any lateral probe from outside that tier is dropped.',
      edgeOverrides: {
        'app-to-db': { animated: true, flow: 'allow' },
        'pub-to-db-blocked': { flow: 'blocked' },
      },
    },
  ],
};

const firewallsAndConntrackLesson: LessonBody = {
  learningObjectives: [
    'Explain why IP reachability must be decoupled from access authorization and dissect 5-tuple packet matching ({protocol, srcIP, srcPort, dstIP, dstPort})',
    'Trace how stateful connection tracking (conntrack) records NEW sessions, promotes flows to ESTABLISHED, validates TCP sequence windows, and synthesizes UDP/ICMP pseudo-state timeouts',
    'Diagnose connection-tracking failure modes including silent packet drops (ETIMEDOUT), TCP RST / ICMP rejections, asymmetric routing drops, and conntrack table exhaustion',
  ],
  analogy:
    'A stateless packet filter is a checkpoint guard with amnesia who checks an ID badge on the way into the building and demands a separate exit permit on the way back out; a stateful firewall is a lobby desk that logs your badge when you enter so your return trip out the door is recognized automatically as the same visit.',
  visualization: statefulConntrackSequenceScene,
  activityRefs: [
    {
      kind: 'practice',
      id: 'net-practice-json-firewall-rules',
      title: 'Harden a Cloud Security Group Policy',
    },
  ],
  sections: [
    {
      heading: 'Why Firewalls Exist: Reachability Is Not Authorization',
      blocks: [
        {
          type: 'paragraph',
          text: 'Routing tables answer a single question: "Which next hop brings this packet closer to its destination IP?" Without packet filtering, any host with a valid route to `10.20.2.18` can probe every listening socket on that machine — from public TLS servers on `:443` down to internal management daemons (`:22` SSH), metrics exporters (`:9100`), or database engines (`:5432`). A **firewall** enforces policy boundaries between trust zones, inspecting headers on every packet in flight and deciding whether to **allow** (`ACCEPT`), silently **drop** (`DROP`), or actively **reject** (`REJECT`) traffic before it reaches the target socket.',
        },
        {
          type: 'paragraph',
          text: 'At Layers 3 and 4 (network and transport), packet-filtering firewalls classify every packet using its **5-tuple** — the exact same five header fields the OS kernel uses to demultiplex sockets:',
        },
        {
          type: 'list',
          items: [
            '**Protocol (L3 IPv4 Protocol / IPv6 Next Header):** Identifies the upper-layer header format, such as `TCP` (`6`), `UDP` (`17`), or `ICMP` (`1`).',
            '**Source IP Address (`srcIP`):** Tested via bitwise subnet masking against a rule’s source CIDR (for example, `10.20.1.0/24` for a bastion subnet or `0.0.0.0/0` for any IPv4 host).',
            '**Source Port (`srcPort`):** Usually an ephemeral port (`49152–65535` per IANA, or `32768–60999` on Linux `ip_local_port_range`) chosen dynamically by the initiating OS.',
            '**Destination IP Address (`dstIP`):** Identifies the target host or subnet CIDR protected by the firewall.',
            '**Destination Port (`dstPort`):** Identifies the target service listener (`443` HTTPS, `22` SSH, `5432` PostgreSQL). Note that `ICMP` has no port numbers; firewalls match ICMP `Type` and `Code` instead (such as Type `8` Echo Request and Type `0` Echo Reply).',
          ],
        },
      ],
    },
    {
      heading: 'How Stateful Connection Tracking (conntrack) Works Internally',
      blocks: [
        {
          type: 'paragraph',
          text: 'Early packet filters evaluated every packet in complete isolation. If you wanted an internal server to fetch HTTPS updates from the internet, you had to allow outbound `TCP :443` **and** allow inbound `TCP 1024–65535` from `0.0.0.0/0` so remote web servers could send replies back to the client’s ephemeral port. Opening inbound `1024–65535` from the entire internet meant any attacker could scan high-numbered internal services (`:8080`, `:5432`, `:6379`) straight through the firewall!',
        },
        {
          type: 'paragraph',
          text: '**Stateful firewalls** (Linux Netfilter `nf_conntrack`, AWS Security Groups, Azure Network Security Groups, pf, and enterprise next-gen firewalls) solve this by maintaining an in-memory **connection tracking table** keyed by both the forward 5-tuple and the expected reversed reply 5-tuple:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'Linux Netfilter conntrack entry for an active inbound HTTPS connection (conntrack -L)',
          code: `tcp      6 3598 ESTABLISHED src=198.51.100.42 dst=10.20.2.18 sport=52140 dport=443 \\
                            src=10.20.2.18 dst=198.51.100.42 sport=443 dport=52140 [ASSURED] use=1`,
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**`NEW`:** An initiating packet arrives (such as a `TCP SYN` with no prior state entry). Only `NEW` packets walk the configured firewall rule list. If an `ALLOW` rule matches, the firewall inserts the bidirectional tuple into `conntrack` and forwards the packet.',
            '**`ESTABLISHED`:** When the remote endpoint sends return traffic (`10.20.2.18:443 -> 198.51.100.42:52140`), the firewall hashes the packet, hits the existing `conntrack` entry in O(1) hash lookup time, verifies TCP sequence/window bounds, and permits the packet **without needing a separate return rule**.',
            '**`RELATED`:** Permits out-of-band control packets tied to an existing session — most importantly **ICMP Fragmentation Needed (Type 3, Code 4)** or **ICMPv6 Packet Too Big** embedding the inner header of an active TCP connection so Path MTU Discovery continues working without opening blanket ICMP access.',
            '**`INVALID`:** Packets that violate protocol state — such as an unsolicited `TCP ACK` or `RST` matching no tracked flow, or segments far outside the tracked TCP sequence window — are flagged `INVALID` and dropped immediately.',
          ],
        },
        {
          type: 'paragraph',
          text: 'How does a stateful firewall track **UDP** and **ICMP**, which have no handshakes or `FIN` flags? It synthesizes **timer-based pseudo-state**: when an allowed outbound UDP DNS query (`10.20.2.18:54311 -> 10.20.0.2:53`) leaves, `conntrack` opens a short-lived entry (typically `30s` for single-packet UDP queries, extended to `120–180s` once bidirectional traffic flows) that permits matching replies (`10.20.0.2:53 -> 10.20.2.18:54311`) until the inactivity timer expires.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Developer Perspective: When your backend service holds idle database pool connections or long-lived gRPC/WebSocket streams through a cloud firewall or NAT gateway, silent TCP connections eventually hit the stateful idle timeout (often 350 seconds on cloud NATs/firewalls, versus 2 hours default OS keepalive). Configure TCP keepalives or application heartbeats every 60–120 seconds so conntrack does not silently evict the session and drop the next query!',
        },
      ],
    },
    {
      heading: 'Failure Modes & Troubleshooting Stateful Firewalls',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Failure Mode', 'Wire / Application Symptom', 'Root Cause & Diagnostic Check'],
          rows: [
            [
              'Silent `DROP` (Cloud SG / NSG default)',
              'Client hangs in `SYN_SENT`, retransmits with exponential backoff (1s, 2s, 4s…), fails with `ETIMEDOUT`',
              'Firewall silently discards packet to avoid revealing host liveness. Check VPC / NSG Flow Logs (`REJECT`) and SG inbound/outbound rules.',
            ],
            [
              'Explicit `REJECT` (On-prem / host `nftables`)',
              'Immediate 1-RTT `ECONNREFUSED` (`TCP RST`) or `EHOSTUNREACH` (`ICMP Admin Prohibited`)',
              'Host or internal firewall actively returns `RST` or ICMP Type 3 Code 13 so internal microservices fail fast instead of stalling worker threads.',
            ],
            [
              'Asymmetric Routing across Stateful Appliances',
              '`SYN` and `SYN-ACK` succeed, or `SYN` arrives, but reply takes a second firewall appliance that drops `SYN-ACK` as `INVALID`',
              'Appliance B never saw the initial `SYN` so its `conntrack` table has no entry. Enforce symmetric ECMP flow hashing or cluster state sync.',
            ],
            [
              '`nf_conntrack: table full, dropping packet`',
              'Sudden packet loss on **new** connections under high RPS or SYN/UDP flood while existing long-lived sockets stay up',
              'Fixed-size kernel `nf_conntrack_max` table exhausted (e.g., millions of short-lived DNS/HTTP sockets). Inspect `conntrack -C` vs `sysctl net.netfilter.nf_conntrack_max` and `dmesg`.',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: On high-throughput Kubernetes nodes or ingress proxies handling tens of thousands of connections per second, exhausting `net.netfilter.nf_conntrack_max` drops brand-new client SYNs even when CPU and bandwidth look idle. Monitor `node_nf_conntrack_entries / node_nf_conntrack_entries_limit` in Prometheus and reuse upstream HTTP/keep-alive pools!',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-firewalls-stateful-filtering-and-nacls-1',
      type: 'single-choice',
      prompt:
        'An application VM (`10.20.2.18`) protected by a stateful Security Group has a single inbound rule (`ALLOW TCP 443 from 0.0.0.0/0`) and **no** outbound rule explicitly mentioning port `52140` (in fact, suppose custom outbound rules only allow `TCP 5432` to `10.20.3.0/24`). When an internet client (`198.51.100.42:52140`) sends `TCP SYN` to `10.20.2.18:443`, what happens to the server’s `SYN-ACK` reply?',
      difficulty: 'intermediate',
      learningObjective:
        'Explain how stateful connection tracking permits return traffic for permitted inbound sessions without outbound ephemeral port rules',
      options: [
        {
          id: 'a',
          label:
            'The `SYN-ACK` is dropped because custom outbound rules permit only `TCP 5432` and exclude ephemeral range `49152–65535`',
          correct: false,
          explanation:
            'That describes a **stateless Network ACL**, which evaluates inbound and outbound packets independently with zero connection memory.',
        },
        {
          id: 'b',
          label:
            'Stateful `conntrack` matches `SYN-ACK` to the tracked inbound `443` session, passing return traffic automatically',
          correct: true,
          explanation:
            'Stateful Security Groups and NSGs evaluate rule chains only on connection initiation (`NEW`). Once inbound `TCP 443` permits `10.20.2.18:443 ← 198.51.100.42:52140`, return packets matching that tracked 5-tuple bypass outbound rule evaluation.',
        },
        {
          id: 'c',
          label:
            'The server rewrites its reply source and destination ports to `443` so return segments satisfy outbound TLS filters',
          correct: false,
          explanation:
            'Changing destination port `52140` to `443` would break client socket demultiplexing (`198.51.100.42` is not listening on `:443`). Return traffic always targets the client’s ephemeral port.',
        },
        {
          id: 'd',
          label:
            'The Security Group resets the handshake with `TCP RST` because port `52140` falls above registered service ports',
          correct: false,
          explanation:
            'Clients are supposed to initiate connections from unprivileged ephemeral ports (`49152–65535` / `32768–60999`), and cloud SGs silently drop rather than send `RST`.',
        },
      ],
    },
    {
      id: 'net-kc-firewalls-stateful-filtering-and-nacls-2',
      type: 'scenario',
      prompt:
        'During a traffic spike on a Linux reverse-proxy VM, `dmesg` logs `nf_conntrack: table full, dropping packet`, while CPU utilization sits at 18% and existing WebSocket clients continue exchanging messages normally. Which diagnosis best explains why new HTTPS callers time out?',
      difficulty: 'advanced',
      learningObjective:
        'Diagnose kernel conntrack state-table exhaustion and distinguish NEW vs. ESTABLISHED packet handling',
      options: [
        {
          id: 'a',
          label:
            'TCP flow control (`rwnd = 0`) throttled the VM’s network receive ring for `:443` while sparing idle WebSocket frames',
          correct: false,
          explanation:
            '`rwnd` is per-socket Layer 4 receive-buffer accounting, unrelated to `nf_conntrack` kernel state capacity.',
        },
        {
          id: 'b',
          label:
            'Stateless subnet Network ACLs exhausted their per-rule priority lookup cache under the burst of incoming HTTPS requests',
          correct: false,
          explanation:
            'Stateless NACLs store zero per-connection state and therefore cannot suffer connection-table exhaustion.',
        },
        {
          id: 'c',
          label:
            'Tracked WebSockets match existing `conntrack` entries, while `NEW` `SYN` flows drop when `nf_conntrack_max` is full',
          correct: true,
          explanation:
            'Every tracked 5-tuple consumes kernel memory until its timeout expires (including sockets lingering in `TIME_WAIT` conntrack timers). When the table hits `nf_conntrack_max`, Netfilter drops incoming `NEW` `TCP SYN` packets that need new state slots while existing `ESTABLISHED` sessions continue forwarding.',
        },
      ],
    },
    {
      id: 'net-kc-firewalls-stateful-filtering-and-nacls-3',
      type: 'single-choice',
      prompt:
        'Why do stateful firewalls classify certain `ICMP` packets (such as `Destination Unreachable: Fragmentation Needed`) under the `RELATED` state rather than dropping them when general inbound `ICMP` is blocked?',
      difficulty: 'intermediate',
      learningObjective:
        'Explain how the RELATED state preserves Path MTU Discovery without opening broad ICMP rules',
      options: [
        {
          id: 'a',
          label:
            '`conntrack` inspects the embedded IP/TCP header inside ICMP errors and matches active flows under `RELATED`',
          correct: true,
          explanation:
            'RFC 792 / RFC 4821 ICMP error datagrams quote the offending inner packet’s IP header and first 8 bytes of L4 header (including ports and TCP sequence number). Stateful firewalls inspect that inner 5-tuple and pass legitimate Path MTU Discovery signals as `RELATED` so TLS/HTTP transfers do not blackhole.',
        },
        {
          id: 'b',
          label:
            'ICMP Fragmentation Needed datagrams encapsulate TCP port `443` headers to trigger TLS record renegotiation at L4',
          correct: false,
          explanation:
            'ICMP is IP protocol `1` and carries its own ICMP Type/Code header; it embeds only the first bytes of the rejected IP/L4 packet for correlation rather than initiating L4 TLS traffic.',
        },
        {
          id: 'c',
          label:
            'Stateful Layer 3 firewalls exempt all ICMP Type 3 error subtypes from inbound ACL checks unconditionally by RFC',
          correct: false,
          explanation:
            'Unsolicited ICMP traffic is routinely dropped unless explicitly allowed; only error messages whose embedded 5-tuple matches an existing tracked session qualify as `RELATED`.',
        },
      ],
    },
  ],
};

const statelessNaclsAndLeastPrivilegeLesson: LessonBody = {
  learningObjectives: [
    'Contrast stateless Subnet NACLs with stateful Security Groups / NSGs across boundary scope, return-traffic ephemeral port rules (1024–65535), and explicit deny capabilities',
    'Evaluate numbered priority chains (first-match-wins) versus union-of-allow evaluation, and identify shadowed rules and implicit default-deny catch-alls',
    'Apply inbound and outbound least-privilege design (eliminating 0.0.0.0/0 management/database rules, scoping tiers by security-group identity or narrow CIDR, and restricting egress)',
  ],
  visualization: layeredNaclAndSecurityGroupScene,
  sections: [
    {
      heading: 'Stateless Network ACLs and the Ephemeral Port Trap',
      blocks: [
        {
          type: 'paragraph',
          text: 'Unlike a stateful Security Group attached to a virtual NIC, a **Network Access Control List (NACL)** operates at the **subnet boundary** and is completely **stateless**: it remembers nothing about prior packets. Every packet crossing into or out of the subnet is judged solely by its own 5-tuple against the inbound or outbound rule list.',
        },
        {
          type: 'paragraph',
          text: 'Statelessness creates the single most common cloud networking misconfiguration in production — **forgetting the ephemeral return rule**:',
        },
        {
          type: 'code',
          language: 'text',
          caption: 'Why a Stateless NACL requires explicit ephemeral return ports on the opposite direction',
          code: `Inbound Request:   198.51.100.42:52140  -->  10.20.2.18:443   (Matches Inbound Rule 100: ALLOW TCP 443)
Outbound Reply:    10.20.2.18:443       -->  198.51.100.42:52140
                   ^^^^^^^^^^^^^^            ^^^^^^^^^^^^^^^^^^
                   srcPort = 443             dstPort = 52140 (Client Ephemeral Port!)
                   --> Requires Outbound NACL Rule: ALLOW TCP dstPort 1024-65535 to 0.0.0.0/0!`,
        },
        {
          type: 'paragraph',
          text: 'Notice how the ports flip on the return leg! Firewall rules almost always filter on **destination port**. On the inbound request, `dstPort` is `443`. On the server’s outbound `SYN-ACK`, `dstPort` is the client’s ephemeral port (`52140`). Conversely, when an instance inside a private subnet initiates an **outbound** HTTPS call to `54.192.88.14:443`, the remote server’s reply arrives **inbound** targeting the instance’s ephemeral port (`32768–60999` on Linux, `49152–65535` per IANA/Windows, or `1024–65535` across legacy/NAT stacks). Without an explicit ephemeral port rule on the return NACL chain, the initial `SYN` succeeds at one end while the `SYN-ACK` silently vanishes at the subnet border.',
        },
      ],
    },
    {
      heading: 'Rule Priority Ordering, Implicit Deny, and Cloud Provider Differences',
      blocks: [
        {
          type: 'paragraph',
          text: 'Not all cloud firewall constructs evaluate rules the same way. Understanding whether an engine uses **numbered priority chains (first-match-wins)** or **allow-only union sets** prevents outages and accidental exposures:',
        },
        {
          type: 'comparisonTable',
          headers: [
            'Control',
            'Attachment Boundary',
            'Statefulness',
            'Rule Evaluation & Explicit Deny',
            'Default Posture (New Custom Resource)',
          ],
          rows: [
            [
              'AWS Security Group (SG)',
              'Instance ENI / vNIC',
              'Stateful (`conntrack`)',
              '**Allow-only union**: all rules evaluated; cannot write an explicit `DENY` rule',
              'Inbound: **Deny all** · Outbound: Allow `0.0.0.0/0` (often tightened in production)',
            ],
            [
              'AWS Network ACL (NACL)',
              'Subnet perimeter (all ENIs in subnet)',
              'Stateless (per packet)',
              '**Priority order** (`1` → `32766`, first-match-wins) + catch-all `*` (`DENY`)',
              'Default VPC NACL allows all; **Custom NACL denies all** inbound & outbound until rules added!',
            ],
            [
              'Azure Network Security Group (NSG)',
              'Subnet **and/or** VM NIC',
              'Stateful (5-tuple flow record)',
              '**Priority order** (`100` → `4096` custom, `65000+` default; supports both `Allow` and `Deny`)',
              'Inbound from internet denied (`65500`); intra-VNet (`65000`) & outbound internet (`65001`) allowed unless overridden by lower number',
            ],
            [
              'Linux `nftables` / `iptables`',
              'Host kernel Netfilter hooks',
              'Stateful when `ct state` rules configured',
              '**Sequential top-to-bottom** chain evaluation + chain policy (`DROP` / `ACCEPT`)',
              'Depends on distro/CNI policy; production hardening sets `policy drop` on `input` and `forward`',
            ],
          ],
        },
        {
          type: 'paragraph',
          text: 'In any **first-match-wins** engine (AWS NACLs, Azure NSGs, Linux `nftables`), **rule shadowing** occurs when a broader rule at a lower priority number (higher precedence) matches every packet that a narrower rule below it was meant to handle. For example, placing `Priority 90: DENY TCP 0.0.0.0/0 ports 1–1024` above `Priority 100: ALLOW TCP 0.0.0.0/0 port 443` renders rule `100` completely dead code — evaluation halts at rule `90` and drops every HTTPS connection. Conversely, placing `Priority 100: ALLOW 0.0.0.0/0` above `Priority 200: DENY 203.0.113.55/32` fails to block the malicious IP! Always place specific blocklist `DENY` rules at the **lowest numbers** (highest priority), followed by narrow least-privilege `ALLOW` rules, ending with the **implicit default deny** catch-all.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Why use both NACLs and Security Groups? Use stateful Security Groups / NSGs as your primary fine-grained workload control (e.g., `app-sg` -> `db-sg` on `:5432`), and use stateless Subnet NACLs as coarse guardrails — such as blocking known-hostile external CIDRs at priority `50` (since AWS SGs cannot express explicit DENY) or enforcing that a database subnet never communicates directly with `0.0.0.0/0` even if someone misconfigures an instance SG.',
        },
      ],
    },
    {
      heading: 'Inbound vs. Outbound Filtering and Least-Privilege Network Design',
      blocks: [
        {
          type: 'paragraph',
          text: 'Many teams lock down **inbound (ingress)** rules carefully while leaving **outbound (egress)** wide open (`ALLOW ALL to 0.0.0.0/0`). Yet when an attacker exploits an application vulnerability (such as SSRF, Log4Shell, or a compromised npm/PyPI dependency), their very next move is an **outbound** connection — downloading second-stage payloads, opening a reverse shell to a Command-and-Control (C2) IP, or exfiltrating database dumps.',
        },
        {
          type: 'list',
          items: [
            '**Eliminate `0.0.0.0/0` on management and data ports:** Never expose SSH (`:22`), RDP (`:3389`), PostgreSQL (`:5432`), MySQL (`:3306`), Redis (`:6379`), or Kubernetes API/kubelet (`:6443`, `:10250`) to `0.0.0.0/0` or `::/0`. Automated internet scanners hit new public IPs within seconds. Scope management access to private bastion/VPN CIDRs or identity-aware session managers (AWS SSM Session Manager, Azure Bastion).',
            '**Reference workload identity / Security Groups over broad CIDRs:** In cloud VPCs, allowing inbound `:5432` on `db-sg` from source `sg-app-tier` (or Azure Application Security Group `asg-app`) ties access strictly to NICs attached to that tier — scaling elastically without opening an entire `/16` VPC CIDR.',
            '**Enforce egress least privilege:** Restrict database subnets to zero internet egress; restrict application tiers to required internal dependencies (`10.20.3.0/24:5432`, VPC DNS `:53`) plus controlled HTTPS (`:443`) through an inspecting egress proxy or private VPC endpoints.',
            '**Common Misconception — "Firewall rules apply retroactively to open sockets":** On some host firewalls where `ct state established` sits at rule #1, deleting a `NEW` allow rule stops new connections while already-established TCP sessions keep flowing until you flush `conntrack` (`conntrack -D`). Conversely, AWS Security Groups and Azure NSGs re-evaluate tracked flow permissions within seconds and sever disallowed flows.',
          ],
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Cloud Engineer Perspective: In Azure, attaching an NSG to **both** a subnet and a VM NIC evaluates **inbound** traffic through the Subnet NSG first and the NIC NSG second — and **outbound** traffic through the NIC NSG first and the Subnet NSG second. Traffic passes only if **both** NSGs allow it! Standardize NSGs at the subnet layer first and reserve per-NIC NSGs for exceptions so operators never hunt across two conflicting rule tables.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-firewalls-stateful-filtering-and-nacls-4',
      type: 'single-choice',
      prompt:
        'A public web subnet’s custom **stateless NACL** has Inbound Rule `100: ALLOW TCP 443 from 0.0.0.0/0` and Outbound Rule `100: ALLOW TCP 443 to 0.0.0.0/0` (followed by default `* DENY` on both chains). External browsers time out (`ETIMEDOUT`) when connecting to `https://203.0.113.10:443`. Why?',
      difficulty: 'intermediate',
      learningObjective:
        'Diagnose missing ephemeral return port rules in stateless Network ACLs',
      options: [
        {
          id: 'a',
          label:
            'Stateless NACLs require opening Inbound `TCP 1024–65535` so browser HTTPS connection setups arrive at `:443`',
          correct: false,
          explanation:
            'Inbound requests from browsers target server destination port `443` (already matched by Inbound Rule `100`). Inbound `1024–65535` is needed for replies to *outbound* connections initiated by the server, not inbound browser requests.',
        },
        {
          id: 'b',
          label:
            'Outbound `SYN-ACK` replies target the browser’s ephemeral port (`52140`), missing Rule `100` (`443`) and dropping',
          correct: true,
          explanation:
            'Outbound Rule `100: ALLOW TCP 443` only permits the web server itself to initiate outbound HTTPS requests to remote `:443` servers. Replies to inbound HTTPS clients travel toward the client’s ephemeral destination port (`1024–65535`), requiring an outbound NACL rule permitting `TCP 1024–65535`.',
        },
        {
          id: 'c',
          label:
            'Stateless NACLs inspect outbound rules before `SYN` arrives, forcing HTTPS servers to bind ephemeral ports below `1024`',
          correct: false,
          explanation:
            'Standard HTTPS servers still listen on `:443`, while clients always initiate connections from high ephemeral ports (`1024–65535`), requiring matching outbound return allow rules on stateless NACLs.',
        },
      ],
    },
    {
      id: 'net-kc-firewalls-stateful-filtering-and-nacls-5',
      type: 'single-choice',
      prompt:
        'An Azure NSG has three inbound rules: Priority `150: DENY TCP 1–1024 from 0.0.0.0/0`, Priority `200: ALLOW TCP 443 from 0.0.0.0/0`, and Priority `300: ALLOW TCP 22 from 10.20.1.0/24`. Which traffic reaches the VM?',
      difficulty: 'intermediate',
      learningObjective:
        'Evaluate priority-ordered firewall chains and detect shadowed allow rules',
      options: [
        {
          id: 'a',
          label:
            'Bastion SSH (`22`) succeeds because `/24` matches before `0.0.0.0/0` via route-table longest-prefix priority match',
          correct: false,
          explanation:
            '**Route tables** use longest-prefix match; **firewalls and NACLs** use explicit priority order (first-match-wins), not longest-prefix match!',
        },
        {
          id: 'b',
          label:
            'Both HTTPS (`443`) and Bastion SSH (`22`) succeed because explicit narrow `ALLOW` rules override wider `DENY` ranges',
          correct: false,
          explanation:
            'In priority-ordered chains, whichever rule matches first wins regardless of whether it is `ALLOW` or `DENY`.',
        },
        {
          id: 'c',
          label:
            'Neither succeeds — Priority `150` (`0.0.0.0/0` ports `1–1024`) matches first and shadows Rules `200` and `300`',
          correct: true,
          explanation:
            'Lower numbers run first in priority-ordered firewalls (`150` before `200` and `300`), and `0.0.0.0/0` ports `1–1024` is a mathematical superset of both `0.0.0.0/0:443` and `10.20.1.0/24:22`. Evaluation stops at Priority `150` (`DENY`).',
        },
      ],
    },
    {
      id: 'net-kc-firewalls-stateful-filtering-and-nacls-6',
      type: 'multi-select',
      prompt:
        'Which two changes immediately strengthen least-privilege network security for a 3-tier cloud application (ALB -> App VMs -> PostgreSQL DB)? Select all that apply.',
      difficulty: 'intermediate',
      learningObjective:
        'Design least-privilege inbound and outbound cloud firewall policies',
      options: [
        {
          id: 'a',
          label:
            'Restrict PostgreSQL inbound `TCP 5432` to reference only the Application tier Security Group (`sg-app`) rather than the entire `10.20.0.0/16` VPC CIDR',
          correct: true,
          explanation:
            'Correct — scoping `:5432` to `sg-app` prevents compromised bastions, CI runners, or unrelated workloads elsewhere in `10.20.0.0/16` from connecting directly to the database.',
        },
        {
          id: 'b',
          label:
            'Remove `0.0.0.0/0` outbound egress from the PostgreSQL database Security Group so the DB tier cannot initiate external internet connections',
          correct: true,
          explanation:
            'Correct — managed or self-hosted database nodes serving internal apps have no reason to initiate arbitrary outbound internet connections; blocking egress stops C2 callbacks and direct exfiltration.',
        },
        {
          id: 'c',
          label:
            'Open inbound `TCP 22` from `0.0.0.0/0` on the App VMs as long as SSH password authentication is disabled',
          correct: false,
          explanation:
            'Even with key-only SSH, exposing `:22` to `0.0.0.0/0` exposes the SSH daemon to pre-auth CVEs, key-theft lateral entry, and brute-force noise. Management access belongs behind private bastions, VPNs, or identity-brokered session managers.',
        },
        {
          id: 'd',
          label:
            'Add inbound `TCP 1024–65535` from `0.0.0.0/0` to the stateful App Security Group so outbound API responses can return',
          correct: false,
          explanation:
            'Stateful Security Groups permit return traffic automatically via `conntrack`; opening inbound `1024–65535` on a stateful SG needlessly exposes every high-numbered application port to the internet!',
        },
      ],
    },
  ],
};

const firewallRuleEvaluatorLab: LabBody = {
  difficulty: 'intermediate',
  estimatedTime: '20–25 minutes',
  description:
    'Step through a deterministic 5-stage firewall packet evaluator — extracting L3/L4 5-tuples, walking priority-ordered inbound and outbound chains, inspecting stateful conntrack entries versus stateless NACL return chains, reproducing the missing-ephemeral-port trap, and auditing policies for shadowed or world-open SSH rules.',
  learningObjectives: [
    'Trace 5-tuple matching ({protocol, srcIP, srcPort, dstIP, dstPort}) across priority-ordered chains and verify first-match-wins behavior',
    'Prove why stateful Security Groups / NSGs permit return traffic automatically via conntrack while stateless NACLs drop replies when ephemeral return rules (1024–65535) are missing',
    'Detect shadowed allow rules caused by misordered broad deny rules and audit least-privilege violations such as 0.0.0.0/0 -> TCP 22',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'subnets-cidr-and-gateways',
      label: 'Subnets, CIDR, and Default Gateways',
      description: 'Understand IPv4 CIDR prefix matching (`10.20.2.0/24` vs. `0.0.0.0/0`).',
    },
    {
      type: 'concept',
      id: 'tcp-connections-and-reliability',
      label: 'TCP Connections and Reliability',
      description: 'Understand client ephemeral ports and bidirectional `SYN` / `SYN-ACK` packet flows.',
    },
  ],
  content: {
    simulationId: 'net-sim-firewall-rule-evaluator',
    parameters: [],
    instructions: [
      {
        id: 'fw-lab-step-1-stateful-https',
        label: '1. Trace Stateful HTTPS (:443) & Conntrack Auto-Return',
        description:
          'Keep the default Stateful Security Group / NSG mode (`198.51.100.42:52140 → 10.20.2.18:443`) and step from 1 to 5. Observe IN-100 match at Step 2, conntrack insertion at Step 3, and automatic CONNTRACK-ESTABLISHED approval at Step 4 — even if you uncheck Ephemeral Return Rules!',
      },
      {
        id: 'fw-lab-step-2-stateless-ephemeral-trap',
        label: '2. Reproduce the Stateless NACL Missing Ephemeral Port Trap',
        description:
          'Switch Firewall Engine Mode to Stateless Subnet NACL and uncheck Include Stateless NACL Ephemeral Return Rules. Step through to Step 5: watch Step 2 ALLOW the inbound SYN via IN-100 while Step 4 DROPS the outbound SYN-ACK (:443 → :52140) on OUT-DEFAULT! Re-enable Ephemeral Return Rules to see OUT-140 restore connectivity.',
      },
      {
        id: 'fw-lab-step-3-ssh-least-privilege',
        label: '3. Test SSH (:22) from Internet vs. Bastion & World-Open Posture Failure',
        description:
          'Change Destination Port to 22 with Source IP 198.51.100.42 — IN-DEFAULT drops it. Now switch Policy Preset to Overly Permissive SSH (0.0.0.0/0 → TCP 22): notice traffic is ALLOWED, yet Validation Rule #3 FAILS because exposing :22 to 0.0.0.0/0 violates least privilege! Switch back to Hardened Least-Privilege Policy and set Source IP to Bastion 10.20.1.15 to pass all 3 validation rules.',
      },
      {
        id: 'fw-lab-step-4-shadowed-rules-and-egress',
        label: '4. Inspect Rule Shadowing & Outbound PostgreSQL (:5432) Filtering',
        description:
          'Select Misordered Priority (Broad DENY 90 Shadows ALLOW 100) on port 443 to see IN-90 shadow IN-100. Finally, switch Direction to Outbound, Source IP 10.20.2.18, Destination IP 10.20.3.30, Destination Port 5432 under Hardened Least-Privilege Policy to verify clean east-west DB egress.',
      },
    ],
    validationRules: firewallRuleEvaluatorValidationRules,
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-firewalls-stateful-filtering-and-nacls': firewallsAndConntrackLesson,
    'net-cloud-security-groups-nacls-and-least-privilege':
      statelessNaclsAndLeastPrivilegeLesson,
  },
  labs: {
    'net-sim-firewall-rule-evaluator': firewallRuleEvaluatorLab,
  },
  simulations: {
    'net-sim-firewall-rule-evaluator': bindSimulation(
      firewallRuleEvaluatorSimulation,
      renderFirewallRuleEvaluatorState,
    ),
  },
};

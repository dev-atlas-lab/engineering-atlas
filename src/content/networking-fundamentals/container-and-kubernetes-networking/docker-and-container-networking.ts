import type { ConceptContentModule, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

const dockerBridgeTopologyScene: SceneDefinition = {
  id: 'net-scene-docker-bridge-veth-nat',
  type: 'topology',
  title: 'Docker Host Networking: Linux netns, veth Pairs, docker0 Bridge & DNAT/SNAT',
  description:
    'Illustrates isolated container network namespaces wired via virtual Ethernet (veth) pairs into the Linux docker0 software switch, alongside host iptables DNAT (-p 8080:80), outbound SNAT masquerading, and why dialing localhost inside a container stays trapped inside that container.',
  nodes: [
    {
      id: 'ext-caller',
      type: 'client',
      label: 'External Client / Internet',
      position: { x: 50, y: 180 },
      data: { Inbound: 'dst HostIP:8080', OutboundPeer: '1.1.1.1:443' },
    },
    {
      id: 'host-eth0-nat',
      type: 'firewall',
      label: 'Host eth0 + iptables NAT',
      position: { x: 260, y: 180 },
      data: { HostIP: '192.168.1.50', Rules: 'PREROUTING DNAT / POSTROUTING SNAT' },
    },
    {
      id: 'docker0-bridge',
      type: 'network',
      label: 'docker0 Linux Bridge',
      position: { x: 470, y: 180 },
      data: { GatewayIP: '172.17.0.1/16', Layer: 'L2 Virtual Switch (veth ports)' },
    },
    {
      id: 'web-container',
      type: 'server',
      label: 'web-api Container (eth0)',
      position: { x: 700, y: 90 },
      data: { IP: '172.17.0.2/16', Listen: '0.0.0.0:80', Loopback: 'lo 127.0.0.1 (Isolated)' },
    },
    {
      id: 'db-container',
      type: 'database',
      label: 'postgres Container (eth0)',
      position: { x: 700, y: 270 },
      data: { IP: '172.17.0.3/16', Listen: '0.0.0.0:5432', Loopback: 'lo 127.0.0.1 (Isolated)' },
    },
  ],
  boundaries: [
    {
      id: 'linux-host-ns',
      label: 'Linux Host Root Network Namespace',
      kind: 'network',
      nodeIds: ['host-eth0-nat', 'docker0-bridge'],
    },
    {
      id: 'web-netns',
      label: 'Container netns A (Isolated Stack)',
      kind: 'scope',
      nodeIds: ['web-container'],
    },
    {
      id: 'db-netns',
      label: 'Container netns B (Isolated Stack)',
      kind: 'scope',
      nodeIds: ['db-container'],
    },
  ],
  edges: [
    {
      id: 'ext-to-host',
      source: 'ext-caller',
      target: 'host-eth0-nat',
      edgeType: 'request',
      label: 'TCP 192.168.1.50:8080',
      flow: 'allow',
    },
    {
      id: 'host-to-bridge',
      source: 'host-eth0-nat',
      target: 'docker0-bridge',
      edgeType: 'network',
      label: 'ip_forward + NAT',
      flow: 'allow',
    },
    {
      id: 'veth-web',
      source: 'docker0-bridge',
      target: 'web-container',
      edgeType: 'network',
      label: 'vethA ↔ eth0 (172.17.0.2:80)',
      flow: 'allow',
    },
    {
      id: 'veth-db',
      source: 'docker0-bridge',
      target: 'db-container',
      edgeType: 'data',
      label: 'vethB ↔ eth0 (172.17.0.3:5432)',
      flow: 'allow',
    },
  ],
  states: [
    {
      id: 'docker-s1-inbound-dnat',
      label: '1. Inbound Port Publishing (-p 8080:80) via Kernel DNAT',
      description:
        'External traffic hits Host eth0 on 192.168.1.50:8080. Host iptables PREROUTING rewrites destination to 172.17.0.2:80 (DNAT) and forwards across docker0 and vethA into web-api’s eth0 interface.',
      nodeOverrides: {
        'ext-caller': { status: 'active' },
        'host-eth0-nat': { status: 'active', data: { HostIP: '192.168.1.50:8080', Rules: 'DNAT → 172.17.0.2:80' } },
        'docker0-bridge': { status: 'active' },
        'web-container': { status: 'active' },
      },
      edgeOverrides: {
        'ext-to-host': { animated: true, flow: 'allow' },
        'host-to-bridge': { animated: true, flow: 'allow', label: 'DNAT dst → 172.17.0.2:80' },
        'veth-web': { animated: true, flow: 'allow' },
      },
    },
    {
      id: 'docker-s2-east-west-l2',
      label: '2. Container-to-Container East-West Traffic (Pure L2 Bridge, Zero NAT)',
      description:
        'When web-api (172.17.0.2) dials postgres at 172.17.0.3:5432, both IPs sit in 172.17.0.0/16! Frames exit vethA onto docker0 and switch directly at Layer 2 into vethB without touching host eth0 or NAT.',
      nodeOverrides: {
        'web-container': { status: 'active' },
        'docker0-bridge': { status: 'active', data: { GatewayIP: '172.17.0.1/16', Layer: 'L2 Switch: vethA → vethB' } },
        'db-container': { status: 'active' },
      },
      edgeOverrides: {
        'veth-web': { animated: true, flow: 'allow', label: '172.17.0.2 → 172.17.0.3:5432' },
        'veth-db': { animated: true, flow: 'allow', label: 'Switched L2 Frame → :5432' },
      },
    },
    {
      id: 'docker-s3-outbound-snat',
      label: '3. Outbound Egress via Default Gateway (172.17.0.1) & SNAT Masquerade',
      description:
        'When web-api calls external 1.1.1.1:443, it sends frames to default gateway 172.17.0.1 (docker0). Linux POSTROUTING MASQUERADE rewrites source IP 172.17.0.2 → 192.168.1.50 so LAN/internet routers can return replies.',
      nodeOverrides: {
        'web-container': { status: 'active' },
        'docker0-bridge': { status: 'active' },
        'host-eth0-nat': { status: 'active', data: { HostIP: '192.168.1.50', Rules: 'SNAT 172.17.0.2 → .1.50' } },
        'ext-caller': { status: 'active', data: { Inbound: ' Sees src 192.168.1.50', OutboundPeer: '1.1.1.1:443' } },
      },
      edgeOverrides: {
        'veth-web': { animated: true, flow: 'allow', label: 'Egress via GW 172.17.0.1' },
        'host-to-bridge': { animated: true, flow: 'allow', label: 'MASQUERADE (SNAT)' },
        'ext-to-host': { animated: true, flow: 'allow', label: 'src 192.168.1.50 → 1.1.1.1:443' },
      },
    },
    {
      id: 'docker-s4-localhost-bug',
      label: '4. Classic Misconfiguration — Dialing localhost:5432 Inside web-api Fails!',
      description:
        'If web-api configures DB_HOST=localhost (127.0.0.1:5432), packets loop back inside Container netns A’s private lo interface where NO Postgres is listening — returning immediate Connection Refused (TCP RST) without ever reaching vethA or netns B!',
      nodeOverrides: {
        'web-container': {
          status: 'error',
          data: { IP: '172.17.0.2/16', Listen: '0.0.0.0:80', Loopback: '127.0.0.1:5432 → ECONNREFUSED!' },
        },
        'db-container': { status: 'inactive' },
      },
      edgeOverrides: {
        'veth-web': { animated: false, flow: 'blocked', label: 'Never leaves netns A (127.0.0.1)' },
        'veth-db': { animated: false, flow: 'blocked', label: 'Unreached (172.17.0.3:5432)' },
      },
    },
  ],
};

const containerEmbeddedDnsScene: SceneDefinition = {
  id: 'net-scene-docker-embedded-dns',
  type: 'sequence',
  title: 'User-Defined Bridge Service Discovery via Docker Embedded DNS (127.0.0.11)',
  description:
    'Traces how containers on a user-defined Docker bridge resolve peer container/Compose service names dynamically through 127.0.0.11:53 while forwarding public internet domains to host upstream resolvers.',
  nodes: [
    {
      id: 'api-ctr',
      type: 'server',
      label: 'api Container (172.18.0.2)',
      position: { x: 0, y: 0 },
      data: { ResolvConf: 'nameserver 127.0.0.11', Network: 'app-net (User Bridge)' },
    },
    {
      id: 'embedded-dns',
      type: 'network',
      label: 'Docker Embedded DNS (127.0.0.11:53)',
      position: { x: 0, y: 0 },
      data: { Scope: 'app-net Service Registry', Fallback: 'Host Upstream' },
    },
    {
      id: 'db-ctr',
      type: 'database',
      label: 'postgres Container (172.18.0.3)',
      position: { x: 0, y: 0 },
      data: { Alias: 'postgres', Port: '5432/TCP (Unpublished)' },
    },
    {
      id: 'host-upstream-dns',
      type: 'gateway',
      label: 'Host Upstream DNS (e.g. 1.1.1.1)',
      position: { x: 0, y: 0 },
      data: { Role: 'External Internet Domains' },
    },
  ],
  edges: [
    {
      id: 'cdns-1',
      source: 'api-ctr',
      target: 'embedded-dns',
      edgeType: 'request',
      label: '1. DNS Query: postgres IN A → 127.0.0.11:53',
      flow: 'allow',
    },
    {
      id: 'cdns-2',
      source: 'embedded-dns',
      target: 'api-ctr',
      edgeType: 'response',
      label: '2. Authoritative Answer: postgres → 172.18.0.3',
      flow: 'allow',
    },
    {
      id: 'cdns-3',
      source: 'api-ctr',
      target: 'db-ctr',
      edgeType: 'data',
      label: '3. Direct L2 Bridge TCP 172.18.0.2 → 172.18.0.3:5432',
      flow: 'allow',
    },
    {
      id: 'cdns-4',
      source: 'embedded-dns',
      target: 'host-upstream-dns',
      edgeType: 'request',
      label: '4. Non-Container Query (api.stripe.com) → Host Resolver',
      flow: 'allow',
    },
  ],
  // Sequence invariant: states.length (5) === edges.length (4) + 1
  states: [
    {
      id: 'cdns-init',
      label: 'User-Defined Bridge Setup — Docker injects /etc/resolv.conf → 127.0.0.11',
      description:
        'Unlike the legacy default docker0 bridge, creating a user-defined network (docker network create app-net or Docker Compose) configures every attached container with nameserver 127.0.0.11.',
    },
    {
      id: 'cdns-s1',
      label: '1. Container queries 127.0.0.11:53 for service name "postgres"',
      description:
        'When api connects to postgres:5432, libc reads /etc/resolv.conf and sends a DNS query to 127.0.0.11:53. Kernel netns NAT rules redirect that socket directly to the Docker daemon’s embedded DNS server.',
      nodeOverrides: { 'api-ctr': { status: 'active' }, 'embedded-dns': { status: 'active' } },
      edgeOverrides: { 'cdns-1': { animated: true, flow: 'allow' } },
    },
    {
      id: 'cdns-s2',
      label: '2. Embedded DNS returns current container IP 172.18.0.3',
      description:
        'Docker’s daemon tracks live container lifecycle events on app-net: even if postgres restarts and receives a new IP (172.18.0.9), embedded DNS immediately returns the fresh IP without editing app configs.',
      nodeOverrides: { 'embedded-dns': { status: 'active' }, 'api-ctr': { status: 'active' } },
      edgeOverrides: { 'cdns-2': { animated: true, flow: 'allow' } },
    },
    {
      id: 'cdns-s3',
      label: '3. Direct east-west connection on 5432 — zero host -p port needed!',
      description:
        'api connects straight across the app-net Linux bridge to 172.18.0.3:5432. Notice postgres never needed -p 5432:5432 on the host, keeping the database completely unreachable from outside the host!',
      nodeOverrides: { 'api-ctr': { status: 'active' }, 'db-ctr': { status: 'active' } },
      edgeOverrides: { 'cdns-3': { animated: true, flow: 'allow' } },
    },
    {
      id: 'cdns-s4',
      label: '4. Public domain queries forward seamlessly to upstream DNS',
      description:
        'When api queries an external name like api.stripe.com that does not match any container on app-net, 127.0.0.11 transparently forwards the query to the host’s configured recursive DNS servers.',
      nodeOverrides: { 'embedded-dns': { status: 'active' }, 'host-upstream-dns': { status: 'active' } },
      edgeOverrides: { 'cdns-4': { animated: true, flow: 'allow' } },
    },
  ],
};

const dockerBridgeAndPortMappingLesson: LessonBody = {
  learningObjectives: [
    'Explain how Linux **network namespaces (`netns`)** isolate interfaces, routing tables, and port spaces per container',
    'Prove why **`localhost` (`127.0.0.1`) inside a container is strictly that container alone**, and why containerized servers must bind **`0.0.0.0`** instead of `127.0.0.1`',
    'Trace virtual Ethernet (**`veth`**) pairs and the **`docker0`** Linux Layer 2 bridge alongside **`-p hostPort:containerPort` DNAT** and outbound **`MASQUERADE` SNAT**',
  ],
  analogy:
    'A Linux host running Docker is an office building that installs a private **Cisco switch (`docker0`)** in the hallway closet: each container is a soundproof room (**`netns`**) with its own private intercom to itself (**`localhost`**) and one virtual Ethernet patch cord (**`veth` pair**) running under the door into `docker0`. Rooms on the same switch talk directly down the hallway, outbound internet calls share the building’s front-desk caller ID (**`SNAT Masquerade`**), and external visitors only reach a room if you wire a front-door extension (**`-p 8080:80` `DNAT`**).',
  visualization: dockerBridgeTopologyScene,
  sections: [
    {
      heading: 'Linux Network Namespaces (`netns`) & Why `localhost` Traps Beginners',
      blocks: [
        {
          type: 'paragraph',
          text: 'Containers are not heavyweight virtual machines with separate guest kernels — they are ordinary Linux processes isolated by kernel namespaces (`pid`, `mnt`, `uts`, `ipc`, `user`, and **`net`**). When Docker starts a container, the Linux kernel creates a brand-new **network namespace (`netns`)** containing its own completely independent:',
        },
        {
          type: 'list',
          items: [
            '**Loopback interface (`lo`, `127.0.0.1/8` & `::1/128`):** Totally separate from the host’s `lo` and every other container’s `lo`.',
            '**Virtual NIC (`eth0`):** Assigned a private IPv4 address (such as `172.17.0.2/16`).',
            '**Routing table, ARP neighbor table, and `iptables`/`nftables` hooks.**',
            '**65,535 TCP and 65,535 UDP port space:** Ten NGINX containers on the same host can all listen on internal port `:80` simultaneously without `EADDRINUSE` port collisions because each `:80` socket lives inside a separate `netns`!',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Developer Perspective: **Two `localhost` bugs account for 80% of "my app works natively but fails in Docker" tickets:**\n1. **Outbound `localhost` bug:** Inside your `api` container, connecting to `postgres://127.0.0.1:5432` dials **`api`’s own isolated `lo` loopback**, *never* your `postgres` container and *never* Postgres installed on your host laptop! Connect to the peer container’s Compose service name (`postgres:5432`) instead.\n2. **Inbound `127.0.0.1` bind bug:** Dev servers like `vite`, `flask run`, or `uvicorn` default to binding `127.0.0.1:5173`. Even if you run `docker run -p 5173:5173`, host DNAT delivers packets onto the container’s **`eth0` (`172.17.0.2:5173`)**, which a `127.0.0.1`-only socket rejects! Always pass `--host 0.0.0.0` inside containers.',
        },
      ],
    },
    {
      heading: 'Under the Hood: `veth` Patch Cables and the `docker0` Software Switch',
      blocks: [
        {
          type: 'paragraph',
          text: 'How does an isolated container `netns` talk to the outside world? Building on Ethernet switching and ARP, Docker constructs the **exact same Layer 2 topology entirely in Linux kernel software**:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**The `docker0` Linux Bridge (`172.17.0.1/16`):** When Docker Engine starts, it creates a virtual Layer 2 Ethernet switch interface named `docker0` in the **host’s root network namespace** and assigns the host IP `172.17.0.1/16` directly onto that bridge so the host acts as the subnet’s **Default Gateway**.',
            '**The `veth` (Virtual Ethernet) Pair:** For each container, Linux creates a `veth` pair — an in-memory virtual patch cable with two linked ends (`ip link add vethA type veth peer name eth0`). Whatever frame enters one end immediately pops out the other!',
            '**Plugging Both Ends In:** One end (`eth0`, assigned `172.17.0.2/16` with `default via 172.17.0.1`) is moved inside the container’s `netns`. The peer end (`veth7f81a2c`) stays in the host root `netns` and is enslaved as a **switch port** on `docker0`.',
            '**East-West Same-Bridge Switching:** When `172.17.0.2` (`web-api`) sends a packet to `172.17.0.3` (`postgres`), subnet math proves both live in `172.17.0.0/16`. `web-api` sends an **ARP Request** out `eth0`, `docker0` floods/learns MAC addresses across its `veth` ports just like a physical switch, and frames travel directly between `vethA` and `vethB` at **Layer 2 with zero NAT**.',
          ],
        },
      ],
    },
    {
      heading: 'North-South Traffic: `-p` Inbound DNAT, Outbound SNAT & the Firewall Gotcha',
      blocks: [
        {
          type: 'paragraph',
          text: 'Because `172.17.0.0/16` exists only inside that single Linux host, external laptops on your Wi-Fi or VPC have no route to `172.17.0.2`. Docker bridges the gap using the exact **SNAT/PAT and DNAT** mechanisms from NAT, PAT & Network Segmentation:',
        },
        {
          type: 'comparisonTable',
          headers: ['Direction & Flag', 'Kernel Mechanism (`iptables` / `nftables`)', 'Packet Rewrite & Security Impact'],
          rows: [
            [
              '**Outbound Egress** (Default)',
              '`net.ipv4.ip_forward = 1` + `POSTROUTING` **`MASQUERADE` (SNAT)**',
              'Container sends packet to default gateway `172.17.0.1` (`docker0`); Linux rewrites `src 172.17.0.2:49152 → HostEth0IP:49152` and tracks the 5-tuple in `conntrack` so return replies route back into `172.17.0.2`.',
            ],
            [
              '**Wildcard Publish:** `-p 8080:80`',
              '`PREROUTING` / `DOCKER` chain **DNAT** (`0.0.0.0:8080 → 172.17.0.2:80`)',
              'Exposes container port `80` on **ALL host interfaces** (`eth0`, Wi-Fi, public VPS IP) at port `8080`. Note: `EXPOSE 80` in a `Dockerfile` is **documentation metadata only** — without `-p`, zero host ports open!',
            ],
            [
              '**Loopback-Only Publish:** `-p 127.0.0.1:5432:5432`',
              'Loopback-scoped DNAT / `docker-proxy` bound strictly to `127.0.0.1`',
              'Allows your host IDE/CLI (`psql -h 127.0.0.1`) to reach a dev database container while keeping port `5432` **completely unreachable** from LAN/internet neighbors!',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: **Critical Linux VPS security trap (`Docker` + `ufw`)!** On Ubuntu/Debian servers, developers often enable `ufw deny 5432` and then run `docker run -p 5432:5432 postgres`, assuming `ufw` protects Postgres from the public internet. **It does NOT!** `ufw` filters the `INPUT` chain (packets destined for host processes), whereas Docker’s `PREROUTING` DNAT rewrites the destination to `172.17.0.x` so packets traverse the **`FORWARD` chain**, completely bypassing `ufw`! Always bind internal ports to **`-p 127.0.0.1:5432:5432`** (or omit `-p` entirely on backend containers) and enforce host firewall rules in the `DOCKER-USER` chain or Cloud Security Groups.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-docker-and-container-networking-1',
      type: 'scenario',
      difficulty: 'beginner',
      learningObjective: 'Diagnose both outbound and inbound localhost / 127.0.0.1 container network namespace mistakes',
      prompt:
        'You containerize a Python FastAPI server (`uvicorn app:app --host 127.0.0.1 --port 8000`) and run `docker run -p 8000:8000 my-api`. Inside the container `docker exec my-api curl http://127.0.0.1:8000` returns `200 OK`, yet `curl http://localhost:8000` from your host terminal immediately fails with `Connection reset by peer` / `Empty reply from server`. Why?',
      options: [
        {
          id: 'opt-dockerfile-missing-expose',
          label: 'Linux `iptables` DNAT skips forwarding host ports unless `EXPOSE 8000` is declared explicitly in uppercase inside the `Dockerfile`',
          correct: false,
          explanation:
            '`EXPOSE` in a `Dockerfile` is purely informational metadata; `-p 8000:8000` creates the DNAT rule regardless of `EXPOSE`.',
        },
        {
          id: 'opt-container-127-vs-eth0-dnat',
          label: 'Host `-p` DNAT sends traffic to container `eth0`, whereas `--host 127.0.0.1` binds only internal `lo` (`0.0.0.0` fixes)',
          correct: true,
          explanation:
            'Inside a container network namespace, `lo` (`127.0.0.1`) and `eth0` (`172.17.0.x:8000`) are distinct interfaces. Port forwarding delivers packets via `veth` into `eth0`, requiring the process to listen on `0.0.0.0` (or `::`).',
        },
        {
          id: 'opt-uvicorn-uses-udp',
          label: 'Publishing `-p 8000:8000` exposes `UDP/8000` by default unless `/tcp` is specified on the `docker run` CLI flag',
          correct: false,
          explanation:
            'Docker `-p host:container` defaults to `TCP` unless `/udp` is explicitly suffixed (`-p 53:53/udp`).',
        },
        {
          id: 'opt-veth-blocks-http',
          label: 'Virtual Ethernet `veth` pairs terminate TLS at the host bridge and drop unencrypted HTTP (`http://`) container responses',
          correct: false,
          explanation:
            '`veth` pairs are Layer 2 virtual Ethernet pipes completely agnostic to upper-layer payloads.',
        },
      ],
    },
    {
      id: 'net-kc-docker-and-container-networking-2',
      type: 'single-choice',
      difficulty: 'intermediate',
      learningObjective: 'Explain veth pairs, docker0 bridge switching, and the security difference between -p 5432:5432 and -p 127.0.0.1:5432:5432',
      prompt:
        'On a Linux cloud VM with a public IP, you run an `api` container and a `postgres` container. What is the safest way to allow `api` to talk to `postgres:5432` (and optionally inspect `postgres` via SSH tunnel from `127.0.0.1` on the VM) without exposing port `5432` to the internet, even if `ufw` is enabled?',
      options: [
        {
          id: 'opt-publish-wildcard-trust-ufw',
          label: 'Run `docker run -p 5432:5432 postgres` because Ubuntu `ufw default deny incoming` automatically blocks Docker NAT port forwarding',
          correct: false,
          explanation:
            'By default on Linux, Docker manipulates `iptables` `PREROUTING` and `FORWARD` chains directly, exposing `-p 5432:5432` past `ufw` `INPUT` rules!',
        },
        {
          id: 'opt-api-dial-localhost',
          label: 'Attach both containers to the default `docker0` bridge without `-p` and have `api` connect to `postgres` on `127.0.0.1:5432`',
          correct: false,
          explanation:
            'Separate containers on a bridge have separate `netns` instances; `127.0.0.1` inside `api` never reaches `postgres`.',
        },
        {
          id: 'opt-network-none-postgres',
          label: 'Start `postgres` with `--network none` so host NICs cannot route external packets toward the isolated PostgreSQL instance',
          correct: false,
          explanation:
            '`--network none` removes all external interfaces (`eth0`), making `postgres` unreachable over TCP from `api` as well.',
        },
        {
          id: 'opt-omit-p-or-bind-127',
          label: 'Share a user-defined bridge with no `-p` flag (or `-p 127.0.0.1:5432:5432` locally) so `PREROUTING` skips `0.0.0.0`',
          correct: true,
          explanation:
            'Containers on the same Docker bridge reach each other directly over Layer 2 (`172.18.0.x:5432`) without publishing any host port (`0.0.0.0` `PREROUTING` DNAT), and `-p 127.0.0.1:5432:5432` restricts host DNAT strictly to host loopback.',
        },
      ],
    },
  ],
};

const containerDnsAndModesLesson: LessonBody = {
  learningObjectives: [
    'Contrast the legacy default **`docker0` bridge** (IP-only communication) against **user-defined bridges** with automatic service discovery via Docker’s **embedded DNS (`127.0.0.11:53`)**',
    'Architect segmented multi-network Docker Compose topologies (`frontend-net` vs. `backend-net`)',
    'Compare **`bridge`**, **`host`**, **`none`**, and **`container:<id>`** network modes — showing how `container:<id>` shared namespaces directly form the foundation of a **Kubernetes Pod**',
  ],
  analogy:
    'The default `docker0` switch is an unmanaged workshop switch where everyone has to shout raw IP numbers (`172.17.0.3`) that change every time someone reboots. Creating a **user-defined bridge (`docker network create`)** upgrades that room with a smart private receptionist at **`127.0.0.11`** who updates the directory live whenever `postgres` or `redis` restarts — and **`--network container:<id>`** removes the wall between two partner processes so they share the exact same desk and `localhost`!',
  visualization: containerEmbeddedDnsScene,
  sections: [
    {
      heading: 'Default `docker0` vs. User-Defined Bridges & Embedded DNS (`127.0.0.11`)',
      blocks: [
        {
          type: 'paragraph',
          text: 'If you launch two containers with plain `docker run --name db postgres` and `docker run --name api my-api` (attaching both to the default `docker0` bridge) and run `ping db` from inside `api`, **DNS lookup fails (`bad address \'db\'`)!** For backward compatibility, Docker’s default `docker0` bridge copies the host’s `/etc/resolv.conf` directly and **does NOT enable automatic container-name DNS**.',
        },
        {
          type: 'paragraph',
          text: 'The moment you create a **user-defined bridge network** (`docker network create app-net` — which **Docker Compose creates automatically** for every `compose.yaml` project!), three major networking upgrades activate:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            '**Embedded DNS Server at `127.0.0.11:53`:** Inspect `/etc/resolv.conf` inside any Compose container and you will see `nameserver 127.0.0.11` + `options ndots:0`. Kernel `iptables` rules inside the container’s `netns` transparently redirect `127.0.0.11:53` (`UDP` & `TCP`) to the Docker daemon’s built-in DNS resolver.',
            '**Dynamic Name & Alias Registration:** Every container on `app-net` is immediately resolvable by its container name AND its Compose service name (`postgres`, `redis`). When a container crashes and respawns with a brand-new IP (`172.18.0.3 → 172.18.0.7`), `127.0.0.11` updates instantly — eliminating hardcoded IPs!',
            '**Explicit Bridge-Level Isolation:** All unrelated containers dumped onto default `docker0` can scan each other at Layer 2 (`172.17.0.0/16`). In contrast, Linux `DOCKER-ISOLATION-STAGE` `iptables` rules **strictly drop traffic between two different user-defined bridges** (`frontend-net` ↔ `backend-net`) unless a container (like an `nginx` reverse proxy) is explicitly attached to both networks.',
          ],
        },
        {
          type: 'code',
          language: 'yaml',
          caption: 'Production-grade multi-tier network segmentation in compose.yaml (zero host port published on Postgres)',
          code: `services:
  reverse-proxy:
    image: nginx:1.27-alpine
    ports:
      - "443:443"          # Only tier published on the host!
    networks:
      - frontend-net

  api:
    build: ./api           # Listens on 0.0.0.0:8080; reachable as http://api:8080
    environment:
      DATABASE_URL: postgres://app@postgres:5432/orders
    networks:
      - frontend-net
      - backend-net

  postgres:
    image: postgres:17-alpine
    networks:
      - backend-net        # Completely unreachable from reverse-proxy AND host WAN!

networks:
  frontend-net:
  backend-net:
    internal: true         # Blocks even outbound internet egress from the DB tier!`,
        },
      ],
    },
    {
      heading: 'Comparing Container Network Modes: `bridge`, `host`, `none`, and `container:<id>`',
      blocks: [
        {
          type: 'paragraph',
          text: 'While user-defined `bridge` mode powers 95% of local and single-node container workloads, container runtimes expose four core `netns` attachment strategies — and understanding the fourth one (`container:<id>`) unlocks the single most important mental model in Kubernetes:',
        },
        {
          type: 'comparisonTable',
          headers: ['Network Mode', 'Linux `netns` Topology', 'When Engineers Choose It & Key Caveats'],
          rows: [
            [
              '**`bridge`** (User-defined / default)',
              'Dedicated `netns` per container + `veth` pair into a Linux software bridge (`172.18.0.0/16`).',
              'Default choice: clean port isolation, `127.0.0.11` service DNS, controlled `-p` DNAT exposure.',
            ],
            [
              '**`host`** (`--network host`)',
              '**No new `netns` created!** Process shares the **Linux host’s root `netns`** (`eth0`, host IP, host `lo`).',
              'Zero NAT/`veth` overhead for ultra-high-PPS proxies, Prometheus `node-exporter`, or BGP daemons. **Caveat:** Port collisions hit the host directly, `-p` flags are ignored, and on **macOS/Windows Docker Desktop**, `--network host` shares the *hidden Linux VM’s* namespace rather than macOS/Windows natively unless host-networking proxy features are enabled!',
            ],
            [
              '**`none`** (`--network none`)',
              'Dedicated `netns` containing **only `lo` (`127.0.0.1`)** — zero `veth` or external NICs.',
              'Maximum sandbox security for untrusted code evaluation, offline batch crypto, or custom CNI injection.',
            ],
            [
              '**`container:<id>`** (`--network container:api`)',
              'New `pid`/`mnt` namespaces, **but joins the target container’s existing `netns`**!',
              'Both containers share the **exact same IP, `eth0`, port space, and `lo` (`127.0.0.1`)**! Sidecar proxies (`Envoy`), log shipers, or live debug containers (`docker run --rm -it --network container:api nicolaka/netshoot ss -tulnp`) inspect `api`’s live sockets even when `api` uses a shell-less `distroless` image!',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud & Kubernetes Bridge: Re-read that **`--network container:<id>`** row carefully — **you just learned how a Kubernetes Pod works!** In Kubernetes, the kubelet first starts a tiny `pause` ("sandbox") container to hold one shared Linux `netns` (with one Pod IP), and then attaches your main `app` container plus any `istio-proxy` / telemetry sidecar containers into that exact same `netns` so containers *inside the same Pod* talk over `localhost` while sharing a single network identity.',
        },
      ],
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-docker-and-container-networking-3',
      type: 'single-choice',
      difficulty: 'beginner',
      learningObjective: 'Explain why user-defined Docker bridges resolve container names via 127.0.0.11 while default docker0 does not',
      prompt:
        'A teammate starts Redis and a Node worker with `docker run -d --name redis redis:7` and `docker run -d --name worker my-worker` (without `--network`), and gets `Error: getaddrinfo ENOTFOUND redis` inside `worker`. Why did the exact same image resolve `redis` effortlessly inside `docker compose up`?',
      options: [
        {
          id: 'opt-user-defined-bridge-127-0-0-11',
          label: '`docker run` defaults to `docker0` (no name DNS), whereas Compose uses a user-defined bridge with `127.0.0.11` DNS',
          correct: true,
          explanation:
            'Creating a user-defined network (`docker network create my-net` + `--network my-net`, or Docker Compose) configures `/etc/resolv.conf` to use Docker’s embedded `127.0.0.11:53` DNS for automatic container/service name resolution.',
        },
        {
          id: 'opt-redis-requires-host-mode',
          label: 'Official Redis images only register container hostnames in Docker DNS when launched with `--network host` and `-p 6379`',
          correct: false,
          explanation:
            'Redis is a TCP `:6379` data store; Docker’s daemon (`127.0.0.11`), not Redis, answers container DNS queries.',
        },
        {
          id: 'opt-compose-edits-public-root-dns',
          label: 'Docker Compose automatically injects external `.com` authoritative DNS records when resolving internal service hostnames',
          correct: false,
          explanation:
            'Compose service names (`redis`, `postgres`) are strictly private to Docker’s local embedded DNS (`127.0.0.11`) on that host bridge.',
        },
        {
          id: 'opt-missing-p-6379',
          label: 'Container-to-container name resolution requires `-p 6379:6379` so the host `docker-proxy` exposes internal bridge DNS',
          correct: false,
          explanation:
            'Publishing host ports (`-p`) has zero effect on internal DNS or east-west bridge connectivity.',
        },
      ],
    },
    {
      id: 'net-kc-docker-and-container-networking-4',
      type: 'scenario',
      difficulty: 'intermediate',
      learningObjective: 'Use shared container:<id> network namespaces for distroless debugging and connect the pattern to Kubernetes Pods',
      prompt:
        'A minimal `gcr.io/distroless` production container (`payments-api`) has no `/bin/sh`, `curl`, `ss`, or `tcpdump` binaries installed inside its image, and you need to inspect its live `ESTABLISHED` TCP sockets and capture packets on its `eth0` interface without restarting it. Which Docker networking feature makes this possible?',
      options: [
        {
          id: 'opt-network-none-debug',
          label: 'Launch `nicolaka/netshoot` with `--network none` so privileged `CAP_NET_ADMIN` probes capture every container interface',
          correct: false,
          explanation:
            '`--network none` isolates the debug container into an empty `netns` with no visibility into `payments-api`.',
        },
        {
          id: 'opt-publish-port-22',
          label: 'Publish `-p 22:22` on a sibling container attached to `docker0` to inspect `payments-api`’s loopback `127.0.0.1` socket state',
          correct: false,
          explanation:
            'A separate container on `docker0` has its own isolated `netns` and cannot see `payments-api`’s socket table or `lo` interface.',
        },
        {
          id: 'opt-shared-container-netns-netshoot',
          label: 'Join `payments-api`’s `netns` via `--network container:payments-api` (the exact shared-`netns` model behind K8s Pods)',
          correct: true,
          explanation:
            '`docker run --rm -it --network container:payments-api nicolaka/netshoot` keeps the distroless filesystem untouched while sharing the target’s exact `lo`, `eth0`, socket table, and packet stream — just like Kubernetes Pods and `kubectl debug`.',
        },
        {
          id: 'opt-arp-ping-from-wan',
          label: 'Send `arping` frames from an external host toward Docker’s `127.0.0.11` address to inspect live `netns` `conntrack` state',
          correct: false,
          explanation:
            'Neither ARP nor `127.0.0.11` (netns loopback embedded DNS) is reachable from outside the container namespace.',
        },
      ],
    },
  ],
};

export const content: ConceptContentModule = {
  lessons: {
    'net-docker-and-container-networking': dockerBridgeAndPortMappingLesson,
    'net-container-dns-and-network-modes': containerDnsAndModesLesson,
  },
  labs: {},
  simulations: {},
};

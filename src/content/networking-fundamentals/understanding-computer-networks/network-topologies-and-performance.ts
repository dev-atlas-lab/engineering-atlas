import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';
import { bindSimulation } from '../../../engines/lab/bind-simulation';
import {
  topologyExplorerSimulation,
  type TopologyExplorerState,
} from './topology-explorer-simulation';
import { renderTopologyExplorerState } from './topology-explorer-view';

const leafSpineTopologyScene: SceneDefinition = {
  id: 'net-leaf-spine-clos-fabric',
  type: 'topology',
  title: 'Datacenter Leaf-Spine (Clos) fabric: equidistant east-west paths and graceful fault handling',
  description:
    'Two Spine switches interconnect two Top-of-Rack Leaf switches so every server pair is exactly four link hops apart and survives any single link or spine switch outage via ECMP.',
  nodes: [
    {
      id: 'spine1',
      type: 'network',
      label: 'Spine-1 (L3 ECMP)',
      position: { x: 180, y: 20 },
      data: {
        Tier: 'Spine (Core transit only)',
        Rule: 'Never connects Spine-to-Spine or directly to hosts',
      },
      status: 'active',
    },
    {
      id: 'spine2',
      type: 'network',
      label: 'Spine-2 (L3 ECMP)',
      position: { x: 440, y: 20 },
      data: {
        Tier: 'Spine (Core transit only)',
        Rule: 'Active-active parallel capacity',
      },
      status: 'active',
    },
    {
      id: 'leaf1',
      type: 'network',
      label: 'Leaf-1 (Rack 1 ToR)',
      position: { x: 140, y: 170 },
      data: {
        Tier: 'Top-of-Rack Leaf switch',
        Uplinks: '2 × 100G ECMP to Spine-1 & Spine-2',
      },
      status: 'active',
    },
    {
      id: 'leaf2',
      type: 'network',
      label: 'Leaf-2 (Rack 2 ToR)',
      position: { x: 480, y: 170 },
      data: {
        Tier: 'Top-of-Rack Leaf switch',
        Uplinks: '2 × 100G ECMP to Spine-1 & Spine-2',
      },
      status: 'active',
    },
    {
      id: 'rack1Client',
      type: 'client',
      label: 'API Worker A (Rack 1)',
      position: { x: 40, y: 320 },
      data: {
        Role: 'East-west caller',
        IP: '10.20.1.15',
      },
      status: 'active',
    },
    {
      id: 'rack1Peer',
      type: 'host',
      label: 'Cache Node B (Rack 1)',
      position: { x: 230, y: 320 },
      data: {
        Role: 'Same-rack peer',
        IP: '10.20.1.16',
      },
      status: 'active',
    },
    {
      id: 'rack2Db',
      type: 'server',
      label: 'Storage Server C (Rack 2)',
      position: { x: 480, y: 320 },
      data: {
        Role: 'East-west target',
        IP: '10.20.2.40',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'a-leaf1',
      source: 'rack1Client',
      target: 'leaf1',
      edgeType: 'request',
      label: '25G host link',
      flow: 'allow',
    },
    {
      id: 'b-leaf1',
      source: 'rack1Peer',
      target: 'leaf1',
      edgeType: 'data',
      label: '25G host link',
      flow: 'allow',
    },
    {
      id: 'leaf1-spine1',
      source: 'leaf1',
      target: 'spine1',
      edgeType: 'network',
      label: 'ECMP path 1',
      flow: 'allow',
    },
    {
      id: 'leaf1-spine2',
      source: 'leaf1',
      target: 'spine2',
      edgeType: 'network',
      label: 'ECMP path 2',
      flow: 'allow',
    },
    {
      id: 'spine1-leaf2',
      source: 'spine1',
      target: 'leaf2',
      edgeType: 'network',
      label: '100G fabric',
      flow: 'allow',
    },
    {
      id: 'spine2-leaf2',
      source: 'spine2',
      target: 'leaf2',
      edgeType: 'network',
      label: '100G fabric',
      flow: 'allow',
    },
    {
      id: 'leaf2-c',
      source: 'leaf2',
      target: 'rack2Db',
      edgeType: 'request',
      label: '25G host link',
      flow: 'allow',
    },
  ],
  boundaries: [
    {
      id: 'spineTier',
      label: 'Spine Tier (Non-blocking L3 Transit)',
      kind: 'zone',
      nodeIds: ['spine1', 'spine2'],
    },
    {
      id: 'rack1Zone',
      label: 'Rack 1',
      kind: 'scope',
      nodeIds: ['leaf1', 'rack1Client', 'rack1Peer'],
    },
    {
      id: 'rack2Zone',
      label: 'Rack 2',
      kind: 'scope',
      nodeIds: ['leaf2', 'rack2Db'],
    },
  ],
  states: [
    {
      id: 'active-ecmp',
      label: '1. Active-active ECMP across all uplinks',
      description:
        'Every Leaf connects to every Spine using routed Layer 3 Equal-Cost Multi-Path (ECMP). Unlike legacy Spanning Tree hierarchies that block redundant links, 100% of fabric uplinks actively forward flows.',
      edgeOverrides: {
        'a-leaf1': { animated: true },
        'leaf1-spine1': { animated: true },
        'leaf1-spine2': { animated: true },
        'spine1-leaf2': { animated: true },
        'spine2-leaf2': { animated: true },
        'leaf2-c': { animated: true },
      },
    },
    {
      id: 'single-link-cut',
      label: '2. Single fiber cut: zero endpoint outage',
      description:
        'When fiber Leaf-1 <-> Spine-1 is severed, Leaf-1 removes that next hop from its ECMP group in milliseconds and steers all Rack 1 -> Rack 2 flows through Spine-2 while maintaining the exact same 4-link-hop latency.',
      edgeOverrides: {
        'a-leaf1': { animated: true },
        'leaf1-spine1': { flow: 'blocked', label: 'severed: fiber cut' },
        'leaf1-spine2': { animated: true, label: 'ECMP rerouted' },
        'spine2-leaf2': { animated: true },
        'leaf2-c': { animated: true },
      },
    },
    {
      id: 'spine-maintenance',
      label: '3. Entire Spine-1 failure or OS upgrade',
      description:
        'Even if Spine-1 powers off completely for firmware maintenance, Spine-2 preserves full connectivity between every rack in the datacenter — bisection bandwidth drops gracefully by 50% instead of causing a cluster-wide outage.',
      nodeOverrides: {
        spine1: { status: 'error', data: { Status: 'Offline — zero host isolation' } },
      },
      edgeOverrides: {
        'leaf1-spine1': { flow: 'blocked', label: 'offline' },
        'spine1-leaf2': { flow: 'blocked', label: 'offline' },
        'a-leaf1': { animated: true },
        'leaf1-spine2': { animated: true, label: '100% traffic via Spine-2' },
        'spine2-leaf2': { animated: true },
        'leaf2-c': { animated: true },
      },
    },
  ],
};

const latencyBandwidthSequenceScene: SceneDefinition = {
  id: 'net-delay-components-sequence',
  type: 'sequence',
  title: 'Anatomy of a 52 ms WAN round-trip: serialization, fiber propagation, and queuing delay',
  description:
    'Sequence trace between an API Service, a WAN Edge Router, and a Remote Database 5,000 km away showing how propagation physics and router queue bursts govern total RTT.',
  nodes: [
    {
      id: 'apiClient',
      type: 'client',
      label: 'API Service (NYC)',
      position: { x: 80, y: 20 },
      data: {
        NIC: '10 Gbps Ethernet',
        Pattern: 'Sequential SQL queries',
      },
      status: 'active',
    },
    {
      id: 'wanEdge',
      type: 'gateway',
      label: 'WAN Edge Router',
      position: { x: 280, y: 20 },
      data: {
        Link: '5,000 km subsea fiber',
        Buffer: 'Shared output queue',
      },
      status: 'active',
    },
    {
      id: 'remoteDb',
      type: 'server',
      label: 'Primary DB (London)',
      position: { x: 480, y: 20 },
      data: {
        QueryExec: '0.4 ms in-memory index hit',
        Distance: '5,000 km one-way',
      },
      status: 'active',
    },
  ],
  edges: [
    {
      id: 'seq-tx-lan',
      source: 'apiClient',
      target: 'wanEdge',
      edgeType: 'request',
      label: 'SQL Query · 0.001 ms serialization',
      flow: 'allow',
    },
    {
      id: 'seq-prop-wan',
      source: 'wanEdge',
      target: 'remoteDb',
      edgeType: 'network',
      label: '5,000 km fiber · 25.0 ms propagation',
      flow: 'allow',
    },
    {
      id: 'seq-reply-queued',
      source: 'remoteDb',
      target: 'wanEdge',
      edgeType: 'response',
      label: 'Row reply · 25.0 ms prop + 1.6 ms queue burst',
      flow: 'pending',
    },
    {
      id: 'seq-deliver-client',
      source: 'wanEdge',
      target: 'apiClient',
      edgeType: 'response',
      label: 'Delivered · ~52.0 ms total RTT',
      flow: 'allow',
    },
  ],
  states: [
    {
      id: 'seq-initial',
      label: 'Initial view: 10 Gbps link across 5,000 km',
      description:
        'An API worker in New York queries a database in London over a 10 Gbps subsea fiber path. Even though 10 Gbps sounds fast, step forward to see where the 52 ms round-trip actually goes.',
    },
    {
      id: 'seq-step-1',
      label: 'Step 1: Serialization onto local 10 Gbps link (0.0012 ms)',
      description:
        'Pushing a 1,500-byte (12,000-bit) packet onto a 10 Gbps link takes just 1.2 microseconds (L / R = 12,000 / 10¹⁰). Upgrading to 100 Gbps would only shave 1 microsecond off this step.',
    },
    {
      id: 'seq-step-2',
      label: 'Step 2: One-way speed-of-light propagation (25.0 ms)',
      description:
        'Photons travel through silica optical fiber at ~200,000 km/s (5 microseconds per km). Crossing 5,000 km takes an irreducible 25.0 ms one-way — completely unaffected by link bandwidth.',
    },
    {
      id: 'seq-step-3',
      label: 'Step 3: Return propagation + microburst queuing jitter (+26.6 ms)',
      description:
        'The database executes the index lookup in 0.4 ms, sends the reply 25.0 ms back across the ocean, and encounters a transient burst at the WAN router queue that adds 1.6 ms of variable queuing delay (jitter).',
    },
    {
      id: 'seq-step-4',
      label: 'Step 4: Why chatty N+1 queries collapse over WANs',
      description:
        'One query completes in ~52 ms. If an ORM loop runs 25 sequential queries per HTTP request, the user waits 25 × 52 ms = 1.30 seconds even when the 10 Gbps link is 99.9% idle!',
    },
  ],
};

const topologiesLesson: LessonBody = {
  learningObjectives: [
    'Distinguish physical cabling topology from logical frame/packet flow',
    'Calculate link counts and failure blast radii across star, full/partial mesh, legacy bus/ring, and leaf-spine topologies',
    'Explain why modern datacenters replaced 3-tier Spanning Tree hierarchies with 2-tier Leaf-Spine (Clos) fabrics',
  ],
  analogy:
    'Network topology is civil road engineering for packets: a Star is a regional airport hub where every flight connects through one terminal; a Full Mesh builds direct nonstop bridges between every pair of towns; a Bus is a single-lane village road where only one truck can move at a time; and Leaf-Spine is a Manhattan grid where every avenue crosses every cross-street so a closed block never strands traffic.',
  sections: [
    {
      heading: 'Physical Topology vs. Logical Topology',
      blocks: [
        {
          type: 'paragraph',
          text: 'Before comparing diagrams, separate two ideas that look identical on a whiteboard: physical topology (how copper and fiber cables are physically plugged into ports) and logical topology (how frames or packets actually travel between endpoints).',
        },
        {
          type: 'paragraph',
          text: 'Early 10BASE-T Ethernet hubs proved why this distinction matters: ten PCs wired with individual cables into a central hub formed a physical star, yet inside the hub every incoming bit was electrically repeated out every other port — making it a logical shared bus with one shared collision domain. Conversely, modern cloud overlays (VXLAN, Geneve, WireGuard) build a logical peer-to-peer mesh between virtual machines while physically riding across a datacenter leaf-spine switching fabric.',
        },
      ],
    },
    {
      heading: 'Star, Mesh, Bus, and Ring: Link Scaling vs. Single Points of Failure',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every topology trades hardware/cabling cost against fault blast radius — the fraction of hosts or flows that fail when a single link or device breaks:',
        },
        {
          type: 'comparisonTable',
          headers: [
            'Topology',
            'Physical Link Formula (N Nodes)',
            'Single Point of Failure (SPOF) & Blast Radius',
            'Where You Encounter It Today',
          ],
          rows: [
            [
              'Star (Hub-and-Spoke)',
              'N links (linear O(N))',
              'Single host cable cut isolates 1 host; central switch failure causes a 100% network outage.',
              'Office floor access switches, home Wi-Fi/Ethernet LANs, cloud Hub-and-Spoke VPC/VNet transit.',
            ],
            [
              'Full Mesh',
              'N(N - 1) / 2 links (quadratic O(N²))',
              'Zero SPOFs — every pair has a direct link plus N - 2 relay paths, but 50 nodes require 1,225 links!',
              'Small WAN core router cores (4–8 nodes), HA cluster heartbeats, WireGuard/IPsec mesh overlays.',
            ],
            [
              'Partial Mesh',
              'Between N and N(N - 1) / 2',
              'Critical transit hubs get redundant cross-links while edge sites dual-home without paying full O(N²) cost.',
              'Global ISP backbones, multi-region cloud WAN interconnects.',
            ],
            [
              'Shared Bus (Historical / Industrial)',
              '1 shared trunk (N - 1 segments)',
              'Shared collision domain; a single cable cut or missing terminator causes signal reflections halting 100% of nodes.',
              '1980s coaxial Ethernet (historical); modern automotive/industrial CAN bus & RS-485 sensor buses.',
            ],
            [
              'Ring (Single vs. Dual Counter-Rotating)',
              'N links (2N for dual ring)',
              'A single unidirectional ring breaks on 1 cut; dual counter-rotating optical rings wrap around a fiber cut in < 50 ms.',
              'Legacy Token Ring/FDDI; modern metro carrier SONET/SDH and Resilient Packet Ring fiber loops.',
            ],
            [
              'Leaf-Spine (Clos Fabric)',
              'N host links + (L × S) fabric links',
              'No fabric SPOF: losing a link or an entire Spine switch reduces bisection capacity by 1/S with 0 hosts isolated.',
              'Almost all hyperscale cloud, Kubernetes, AI/GPU cluster, and modern enterprise datacenters.',
            ],
          ],
        },
        {
          type: 'code',
          language: 'text',
          code: 'Full Mesh Link Explosion: Links = N × (N - 1) / 2\n  N =   4 nodes  ->     6 links (3 ports/node)\n  N =   6 nodes  ->    15 links (5 ports/node)\n  N =   8 nodes  ->    28 links (7 ports/node)\n  N = 100 servers -> 4,950 cables (99 NIC ports per server — physically impractical!)',
          caption: 'Why datacenters cannot wire thousands of servers in a direct physical full mesh.',
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Cloud Engineer Perspective: Cloud networking deliberately combines topologies at different layers. Inside an availability zone, the provider’s physical underlay is a massive multi-stage Clos (Leaf-Spine) fabric; at the VPC/VNet architecture layer, engineers typically build a logical Star (Hub-and-Spoke around AWS Transit Gateway or Azure Virtual WAN) because peering 40 VPCs in a full mesh would require 40 × 39 / 2 = 780 peering links to manage.',
        },
      ],
    },
    {
      heading: 'Why Leaf-Spine Replaced Traditional 3-Tier Datacenter Trees',
      blocks: [
        {
          type: 'paragraph',
          text: 'For decades, enterprise datacenters built 3-tier trees (Access -> Aggregation -> Core) focused on "north-south" traffic entering from the Internet and hitting one monolithic server. Redundant Layer 2 loops between switches had to be blocked by Spanning Tree Protocol (STP) to prevent broadcast storms — leaving 50% of expensive uplinks sitting idle while active links bottlenecked.',
        },
        {
          type: 'paragraph',
          text: 'Microservices, distributed storage (Ceph, S3), and Kubernetes flipped datacenter traffic to 80%+ "east-west" (server-to-server across racks). Leaf-Spine (adapted from Charles Clos’s 1952 non-blocking switching math) flattens the network into two strict switch tiers:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'Every Top-of-Rack Leaf switch connects to EVERY Spine switch, and Spine switches never connect to each other or directly to endpoints.',
            'Predictable equidistant latency: Any server talking to any server in another rack always crosses the exact same sequence — Source Host -> Source Leaf -> One Spine -> Target Leaf -> Target Host (4 link hops, 3 switches) — giving consistent microservice tail latency.',
            'Active-active Layer 3 ECMP: Every Leaf-to-Spine link is a routed Layer 3 point-to-point link using Equal-Cost Multi-Path (ECMP) hashing across packet 5-tuples, utilizing 100% of uplinks simultaneously with sub-second failover.',
            'Independent horizontal scale-out: Need more server ports? Add another Leaf rack. Need higher cross-rack bisection bandwidth? Add another Spine switch and cable each Leaf to it.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'DevOps Engineer Perspective: A Leaf-Spine fabric eliminates inter-rack SPOFs, but if a stateful database node plugs into Leaf-1 with only a single NIC cable, Leaf-1 itself remains a rack-level SPOF! Production bare-metal racks pair dual Top-of-Rack leaves (MLAG / EVPN multi-homing) and spread database or Kubernetes replicas across distinct racks and availability zones via topologySpreadConstraints.',
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Developer Perspective: Even inside one availability zone, same-rack communication (2 link hops through one Leaf) is slightly faster than cross-rack (4 link hops), while cross-AZ communication adds metro fiber distance (1–2 ms RTT). High-frequency Redis caches and chatty RPC loops feel that difference directly.',
        },
      ],
    },
    {
      heading: 'Common Misconceptions and Failure Modes',
      blocks: [
        {
          type: 'list',
          items: [
            'Misconception — "Adding a backup cable between two unmanaged Layer 2 switches doubles reliability": Without LACP link aggregation or Spanning Tree / Layer 3 ECMP, plugging two parallel cables between Layer 2 switches creates a switching loop that amplifies a single broadcast frame into a multi-gigabit broadcast storm within milliseconds.',
            'Misconception — "Dual ISP connections guarantee zero WAN SPOFs": If both ISP fiber cables exit the building through the exact same street trench (shared physical conduit), a single construction backhoe cuts both "redundant" providers simultaneously — a violation of physical path diversity.',
            'Failure mode — ECMP elephant-flow polarization: Because ECMP hashes flows by 5-tuple `(srcIP, dstIP, srcPort, dstPort, proto)` to keep packets of one TCP connection in order, a single massive 40 Gbps backup TCP stream cannot split across four 25 Gbps spine links — it pins to one 25 Gbps link and saturates it.',
          ],
        },
      ],
    },
  ],
  visualization: leafSpineTopologyScene,
  activityRefs: [
    {
      kind: 'lab',
      id: 'net-sim-topology-explorer',
      title: 'Network Topology & Performance Explorer',
      placement: 'end-of-lesson',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-network-topologies-and-performance-1',
      type: 'single-choice',
      prompt:
        'An architecture team proposes connecting 12 regional routers in a physical full mesh so every site has a direct circuit to every other site. How many dedicated point-to-point circuits does this require?',
      difficulty: 'beginner',
      learningObjective:
        'Calculate link counts and failure blast radii across star, full/partial mesh, legacy bus/ring, and leaf-spine topologies',
      options: [
        {
          id: 'a',
          label: '66 circuits, using the formula N(N - 1) / 2.',
          correct: true,
          explanation:
            'Correct. Each of the 12 routers connects to 11 peers, and dividing by 2 avoids double-counting bidirectional links: (12 × 11) / 2 = 66 circuits.',
        },
        {
          id: 'b',
          label: '12 circuits, because each router needs one uplink.',
          correct: false,
          explanation: '12 links describes a Star or single Ring topology, not a full mesh.',
        },
        {
          id: 'c',
          label: '144 circuits, using N² across every router pair.',
          correct: false,
          explanation:
            'N² double-counts every peer pair and includes self-loops; undirected full-mesh links scale as N(N - 1) / 2.',
        },
        {
          id: 'd',
          label: '24 circuits, using 2N for bidirectional links.',
          correct: false,
          explanation: '2N corresponds to dual-homed spokes or a dual ring, not all-to-all mesh connectivity.',
        },
      ],
    },
    {
      id: 'net-kc-network-topologies-and-performance-2',
      type: 'scenario',
      prompt:
        'In a 2-tier Leaf-Spine datacenter with 8 Leaf switches and 4 Spine switches, Spine-2 suffers a power supply failure and shuts down completely. What is the immediate impact on server-to-server traffic between Leaf-1 and Leaf-6?',
      difficulty: 'intermediate',
      learningObjective:
        'Explain why modern datacenters replaced 3-tier Spanning Tree hierarchies with 2-tier Leaf-Spine (Clos) fabrics',
      options: [
        {
          id: 'a',
          label:
            '25% of datacenter racks lose all east-west connectivity because servers attached to Spine-2 become isolated.',
          correct: false,
          explanation:
            'Endpoints never attach directly to Spine switches; they attach to Leaf switches, each of which uplinks to every Spine.',
        },
        {
          id: 'b',
          label:
            'Connectivity stays intact across the remaining 3 Spine switches, reducing aggregate cross-rack ECMP capacity by 25%.',
          correct: true,
          explanation:
            'Correct. Because every Leaf connects to all 4 Spines via active-active ECMP, Leaf-1 and Leaf-6 withdraw Spine-2 from their ECMP tables and forward all flows across the 3 surviving Spines — removing 25% of bisection capacity while keeping 100% of racks reachable in 4 link hops.',
        },
        {
          id: 'c',
          label:
            'Leaf-1 reroutes inter-rack flows directly across horizontal Leaf-to-Leaf mesh cables until Spine-2 recovers.',
          correct: false,
          explanation:
            'Strict Leaf-Spine Clos fabrics do not run direct Leaf-to-Leaf mesh cables across the hall; all inter-rack traffic transits the surviving Spine switches.',
        },
      ],
    },
    {
      id: 'net-kc-network-topologies-and-performance-3',
      type: 'multi-select',
      prompt:
        'Which two scenarios illustrate the difference between physical topology and logical topology?',
      difficulty: 'intermediate',
      learningObjective: 'Distinguish physical cabling topology from logical frame/packet flow',
      options: [
        {
          id: 'a',
          label:
            'Hosts wired into an Ethernet repeater hub form a physical star, yet operate as a logical shared bus because every bit repeats out all ports.',
          correct: true,
          explanation:
            'Correct. Physical point-to-point cabling hid an internal electrical bus where collisions occurred across all connected stations.',
        },
        {
          id: 'b',
          label:
            'Cloud VMs running a full-mesh WireGuard overlay exchange peer-to-peer packets logically while traversing a physical Leaf-Spine fabric underneath.',
          correct: true,
          explanation:
            'Correct. Overlay tunnels decouple the logical full-mesh peer graph seen by applications from the physical spine-and-leaf switches carrying the outer UDP packets.',
        },
        {
          id: 'c',
          label:
            'Replacing Cat5e copper patch cords with optical fiber changes a Star network into a logical Ring because fiber paths carry signals one way.',
          correct: false,
          explanation:
            'Changing physical transmission media alters link speed, duplex mechanics, and distance reach, not the underlying graph structure of nodes and links.',
        },
        {
          id: 'd',
          label:
            'Running a Star Ethernet switch in full-duplex mode turns its physical star wiring into a physical full mesh with direct host-to-host cables.',
          correct: false,
          explanation:
            'Full-duplex operation eliminates wire collisions on each point-to-point link, but traffic between two hosts still physically traverses the central switch.',
        },
      ],
    },
  ],
};

const performanceLesson: LessonBody = {
  learningObjectives: [
    'Distinguish link bandwidth, achieved throughput, and application goodput — and never conflate pipe width (bandwidth) with travel time (latency)',
    'Decompose end-to-end latency and RTT into propagation, transmission (serialization), queuing, and processing delays',
    'Predict how packet loss and jitter impact chatty RPC/database workloads versus bulk transfers and real-time voice/video',
  ],
  analogy:
    'Bandwidth is the number of lanes on a highway (vehicles passing a tollbooth per second). Throughput is the actual traffic volume getting through during rush-hour merges and toll booths. Latency is the travel time for one car to drive from Chicago to Denver at the speed limit — widening a 2-lane highway to 20 lanes lets 10× more cars arrive per hour, but a single car still will not cover 1,600 km any faster.',
  sections: [
    {
      heading: 'Bandwidth vs. Throughput vs. Goodput',
      blocks: [
        {
          type: 'paragraph',
          text: 'Few networking terms are abused more often in incident reviews than "speed." Saying "let’s upgrade the link speed to fix our slow API" blurs three distinct quantities that have different bottlenecks and different engineering fixes:',
        },
        {
          type: 'list',
          items: [
            'Bandwidth (Link Capacity): The maximum theoretical bit rate a physical interface or channel can serialize onto the wire (e.g., 100 Mbps, 1 Gbps, 100 Gbps). Across a multi-hop path, maximum achievable capacity is strictly capped by the narrowest link along the route (the bottleneck link).',
            'Throughput: The actual rate of bits successfully delivered across the network per second under real operating conditions. Throughput can sit far below raw bandwidth due to shared link contention, small TCP receive/congestion windows over high-latency paths, packet-loss backoff, or server CPU limits.',
            'Goodput (Application Payload Rate): Useful application bytes delivered per second after subtracting protocol framing overhead — Ethernet preamble/CRC (38 bytes), IPv4 header (20 bytes), TCP header (20–32 bytes), TLS record headers, and any retransmitted duplicate packets. On standard 1,500-byte Ethernet MTU, TCP/IPv4 goodput tops out around 94.9% of wire rate (~949 Mbps on a 1 Gbps link).',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'Developer Perspective: Never conflate bandwidth and latency! If an HTTP endpoint makes 30 sequential database queries across regions with a 40 ms Round-Trip Time (RTT), each request waits at least 30 × 40 ms = 1,200 ms even if each query transfers 200 bytes over an idle 100 Gbps link. Fixing that latency requires batching queries, co-locating compute and database in the same AZ, or caching — upgrading 10 Gbps to 100 Gbps will save less than 0.01 ms.',
        },
      ],
    },
    {
      heading: 'Latency and RTT: The Four Physical Components of Packet Delay',
      blocks: [
        {
          type: 'paragraph',
          text: 'One-way latency is the elapsed time from the first bit leaving the sender NIC to the last bit arriving at the receiver NIC. Because one-way measurements require nanosecond-synchronized atomic/PTP clocks on both ends, engineers usually measure Round-Trip Time (RTT) — the time for a request packet to reach the target plus the acknowledgment to return. Every hop’s delay is the sum of four physical mechanisms:',
        },
        {
          type: 'comparisonTable',
          headers: ['Delay Component', 'Formula / Physical Cause', 'Typical Scale & How Engineers Reduce It'],
          rows: [
            [
              '1. Propagation Delay',
              'Distance ÷ signal velocity (`d / v`). Light in silica fiber travels at ~2/3 vacuum speed (`~200,000 km/s` = `5 µs/km`, or `5 ms per 1,000 km`).',
              '`0.005 ms` across 1 km LAN; `~35 ms` NYC-to-London one-way (`~70 ms` RTT). Reduced ONLY by shortening physical distance (CDN edge, multi-region read replicas).',
            ],
            [
              '2. Transmission (Serialization) Delay',
              'Packet size in bits ÷ link bandwidth (`L / R`). Time required to clock all bits of one frame onto the wire.',
              '1,500 B (`12,000 bits`) takes `0.12 ms` at 100 Mbps, `0.012 ms` at 1 Gbps, and `0.0012 ms` at 10 Gbps. Reduced by higher link bandwidth or smaller payloads.',
            ],
            [
              '3. Queuing Delay',
              'Time spent waiting in switch/router output RAM buffers behind competing packets when burst arrival rate approaches or exceeds egress link rate.',
              '`~0 ms` at < 40% utilization; spikes nonlinearly to `10–200+ ms` ("bufferbloat") near 100% saturation. Reduced by QoS prioritization, pacing, AQM (FQ-CoDel/ECN), and headroom.',
            ],
            [
              '4. Processing Delay',
              'Time spent by switch/router silicon or firewall CPUs verifying checksums, looking up routing/NAT tables, or decrypting IPsec.',
              '`0.5–5 µs` in hardware cut-through/ASIC switches; `0.1–2 ms` in deep-packet-inspection firewalls or software proxies.',
            ],
          ],
        },
        {
          type: 'code',
          language: 'text',
          code: 'Worked Comparison — Sending a 1.5 KB RPC vs. a 10 GB Backup:\nPath A: 100 Mbps Metro Fiber (2 km, 0.02 ms propagation RTT)\n  - 1.5 KB RPC RTT  ≈ 0.02 ms prop + 0.24 ms tx = 0.26 ms   (3,800 sequential RPCs/sec!)\n  - 10 GB Backup    ≈ 80,000 Mb / 94 Mbps goodput ≈ 851 sec (~14.2 minutes)\n\nPath B: 10 Gbps Transoceanic Link (6,000 km, 60.0 ms propagation RTT)\n  - 1.5 KB RPC RTT  ≈ 60.0 ms prop + 0.0024 ms tx = 60.002 ms (Only 16 sequential RPCs/sec!)\n  - 10 GB Backup    ≈ 80,000 Mb / 9,400 Mbps (with tuned TCP window) ≈ 8.5 seconds',
          caption: 'High bandwidth wins for bulk bytes; low propagation latency wins for interactive request-response.',
        },
      ],
    },
    {
      heading: 'Packet Loss and Jitter: Why Different Workloads Break Differently',
      blocks: [
        {
          type: 'paragraph',
          text: 'Average bandwidth and average RTT still hide the two metrics responsible for the worst user-facing incidents: packet loss (percentage of transmitted packets that never arrive, usually dropped by full router queues or faulty optics) and jitter (the variance in packet inter-arrival latency, mostly driven by fluctuating queuing delay).',
        },
        {
          type: 'comparisonTable',
          headers: ['Workload Type', 'Sensitivity to High RTT', 'Sensitivity to Packet Loss (e.g., 1%)', 'Sensitivity to High Jitter (±30 ms)'],
          rows: [
            [
              'Chatty REST / gRPC APIs',
              'High — sequential round-trips multiply RTT directly into user page-load time.',
              'High on p99 tail latency — one lost SYN or TLS/HTTP packet triggers retransmission stalls (1+ RTT penalty).',
              'Moderate — inflates p95/p99 tail latency SLOs.',
            ],
            [
              'Synchronous Quorum DB (Raft/Paxos)',
              'Critical — every `COMMIT` blocks lock holders for ≥ 1 cross-node RTT, capping write transactions/sec.',
              'Critical — retransmission stalls hold row locks longer, cascading into connection-pool exhaustion.',
              'High — unpredictable commit spikes stall upstream API worker threads.',
            ],
            [
              'Bulk Object Transfer (S3 / Backups)',
              'Low once pipelined (provided TCP receive/send buffers ≥ Bandwidth-Delay Product).',
              'Severe on classic TCP — loss causes congestion control to slash sending window, collapsing throughput over long WANs.',
              'Low — total completion time depends on mean throughput, not per-packet arrival smoothness.',
            ],
            [
              'Real-Time Voice / Video (WebRTC / VoIP)',
              'High above ~150 ms one-way (speakers accidentally talk over each other).',
              'Moderate up to ~1% (codecs conceal brief losses), severe above 2–3% (metallic audio, frozen keyframes).',
              'Critical — media receivers hold a playout jitter buffer; packets arriving later than the buffer budget are discarded just like lost packets!',
            ],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'DevOps Engineer Perspective: When debugging "our 10 Gbps cross-region replication only achieves 80 Mbps," compute the Bandwidth-Delay Product (`BDP = Bandwidth × RTT`). A 10 Gbps link with 50 ms RTT holds `10 × 10⁹ bits/s × 0.05 s = 500 Megabits (62.5 MB)` of in-flight data at full utilization! If OS `net.ipv4.tcp_rmem`/`tcp_wmem` caps a single TCP window at 4 MB (`32 Mb`), one TCP stream can mathematically never exceed `32 Mb / 0.05 s = 640 Mbps` — and just 0.1% packet loss with CUBIC congestion control will push it far lower.',
        },
        {
          type: 'callout',
          tone: 'success',
          text: 'Cloud Engineer Perspective: Never stretch synchronous database quorum writes across continental regions (e.g., `us-east-1` to `eu-west-1`, ~75 ms RTT) expecting local-LAN commit rates. Use synchronous replication across Availability Zones within one region (1–2 ms RTT) for zero-RPO high availability, and asynchronous log shipping across regions for disaster recovery.',
        },
      ],
    },
    {
      heading: 'Common Misconceptions and Failure Modes',
      blocks: [
        {
          type: 'list',
          items: [
            'Misconception — "Bigger router buffers are always better because they prevent packet drops": Oversized, unmanaged FIFO queues cause bufferbloat — instead of dropping one packet early so TCP slows down slightly, the router hoards megabytes of stale packets, spiking queuing latency from 2 ms to 800+ ms for interactive SSH, DNS, and voice flows sharing the link.',
            'Misconception — "Average latency is healthy, so users are fine": If a microservice fan-out queries 20 shards in parallel and waits for all 20 responses, a single shard experiencing a 1% packet-loss retransmit stall delays the entire parent request ~18% of the time (`1 - 0.99²⁰ ≈ 18.2%`). Tail latency (`p99`), not mean latency, governs distributed systems.',
          ],
        },
      ],
    },
  ],
  visualization: latencyBandwidthSequenceScene,
  activityRefs: [
    {
      kind: 'lab',
      id: 'net-sim-topology-explorer',
      title: 'Network Topology & Performance Explorer',
      placement: 'end-of-lesson',
    },
  ],
  knowledgeCheck: [
    {
      id: 'net-kc-network-topologies-and-performance-4',
      type: 'scenario',
      prompt:
        'A checkout service in Virginia (us-east-1) executes 40 sequential SQL queries against a database in Tokyo (ap-northeast-1, ~150 ms RTT) for every user request, resulting in a 6.1-second checkout delay. Operations proposes upgrading the inter-region circuit from 1 Gbps to 10 Gbps. How much faster will checkout become?',
      difficulty: 'intermediate',
      learningObjective:
        'Distinguish link bandwidth, achieved throughput, and application goodput — and never conflate pipe width (bandwidth) with travel time (latency)',
      options: [
        {
          id: 'a',
          label:
            'Roughly 10× faster (~0.61 seconds), because increasing link bandwidth 10× cuts total query transfer time proportionally.',
          correct: false,
          explanation:
            'Increasing bandwidth reduces serialization time (`L / R`), not fiber propagation time (`d / v`). Photons still travel at ~200,000 km/s in glass.',
        },
        {
          id: 'b',
          label:
            'Roughly 2× faster (~3.05 seconds), because 10 Gbps full-duplex optics transmit requests and replies concurrently, halving RTT.',
          correct: false,
          explanation:
            'Full-duplex links prevent half-duplex collisions, they do not double the speed of light across the Pacific Ocean.',
        },
        {
          id: 'c',
          label:
            'Virtually unchanged (~6.0 seconds), because 40 sequential RTTs are bound by propagation delay, not bandwidth.',
          correct: true,
          explanation:
            'Correct. Serializing small SQL packets takes microseconds even at 1 Gbps; the 6-second stall comes from 40 sequential speed-of-light propagation round-trips (40 × 150 ms = 6.0 s). Eliminating the N+1 query pattern or placing a read/regional replica near the service is required.',
        },
      ],
    },
    {
      id: 'net-kc-network-topologies-and-performance-5',
      type: 'multi-select',
      prompt:
        'Which two statements accurately describe queuing delay, jitter, and packet loss in packet-switched networks?',
      difficulty: 'advanced',
      learningObjective:
        'Predict how packet loss and jitter impact chatty RPC/database workloads versus bulk transfers and real-time voice/video',
      options: [
        {
          id: 'a',
          label:
            'Fluctuating router queue occupancy from competing bursts is the main cause of jitter, since physical propagation distance remains fixed.',
          correct: true,
          explanation:
            'Correct. Physical cable length does not change millisecond to millisecond; variations in switch/router output queue depth create inter-packet arrival variance (jitter).',
        },
        {
          id: 'b',
          label:
            'In real-time WebRTC calls, packets arriving past the receiver’s playout jitter buffer deadline are dropped and behave like packet loss.',
          correct: true,
          explanation:
            'Correct. Interactive media cannot pause playback indefinitely waiting for a late UDP packet; excessive jitter turns delayed packets into late-loss drops.',
        },
        {
          id: 'c',
          label:
            'Deploying oversized router FIFO queues prevents tail drops while keeping interactive queuing latency near zero across congested WAN links.',
          correct: false,
          explanation:
            'Huge unmanaged FIFO queues cause severe bufferbloat — eliminating drops at the cost of massive queuing latency spikes.',
        },
        {
          id: 'd',
          label:
            'Even 1% packet loss has negligible impact on single-stream TCP bulk throughput as long as the WAN link bandwidth is 10 Gbps or higher.',
          correct: false,
          explanation:
            'Loss-based TCP congestion control interprets packet drops as congestion and cuts its sending window sharply, severely throttling single-stream WAN throughput.',
        },
      ],
    },
    {
      id: 'net-kc-network-topologies-and-performance-6',
      type: 'single-choice',
      prompt:
        'How long is the minimum physical one-way propagation delay for a packet traveling across 4,000 km of terrestrial optical fiber (signal speed ≈ 200,000 km/s)?',
      difficulty: 'beginner',
      learningObjective:
        'Decompose end-to-end latency and RTT into propagation, transmission (serialization), queuing, and processing delays',
      options: [
        {
          id: 'a',
          label: '20 milliseconds one-way (40 ms minimum round-trip)',
          correct: true,
          explanation:
            'Correct. Propagation delay = d / v = 4,000 km / 200,000 km/s = 0.020 seconds = 20 ms one-way (5 µs per km × 4,000 km).',
        },
        {
          id: 'b',
          label: '0.2 milliseconds one-way, assuming a 100 Gbps optical transceiver',
          correct: false,
          explanation:
            '0.2 ms would require traveling 20,000,000 km/s — roughly 67× faster than light in a vacuum! Transceiver Gbps rate does not alter propagation velocity.',
        },
        {
          id: 'c',
          label: '200 milliseconds one-way (400 ms minimum round-trip)',
          correct: false,
          explanation:
            'This is off by a factor of 10 (4,000 / 200,000 = 0.02 s = 20 ms, not 0.2 s).',
        },
      ],
    },
  ],
};

const topologyExplorerLab: LabBody = {
  difficulty: 'beginner',
  estimatedTime: '20 min',
  description:
    'Explore how star, mesh, bus, ring, and datacenter leaf-spine topologies scale physical links, survive (or collapse under) switch and cable faults, and respond to changes in link bandwidth versus fiber distance.',
  learningObjectives: [
    'Compare link-scaling formulas (N vs. N(N - 1)/2 vs. N + 4) and identify single points of failure across five topologies',
    'Observe why Star and Bus topologies fail reachability under central-switch or trunk faults while Full Mesh and Leaf-Spine reroute seamlessly',
    'Verify experimentally that increasing link bandwidth 100× slashes serialization delay on a 1 km LAN yet barely moves RTT across a 5,000 km WAN',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'network-foundations-and-models',
      label: 'Network Foundations and Models',
      description: 'Understand hosts, NICs, switches, routers, and store-and-forward packet switching.',
    },
  ],
  content: {
    simulationId: 'net-sim-topology-explorer',
    parameters: [],
    instructions: [
      {
        id: 'step-compare-spof',
        label: '1. Observe Star vs. Bus single-point-of-failure collapse',
        description:
          'Start with Star topology, set Injected Fault to "Central Switch / Primary Spine Failure" (or select Shared Bus with "Single Link Cut"), and step through all 4 stages to observe total reachability loss.',
      },
      {
        id: 'step-compare-bandwidth-latency',
        label: '2. Test Bandwidth vs. Distance physics',
        description:
          'Set Injected Fault to "None", Distance to 5,000 km, and step to Stage 4 at 100 Mbps vs. 10,000 Mbps. Notice how single-flow goodput jumps 100× while the ~50 ms speed-of-light propagation RTT floor stays fixed.',
      },
      {
        id: 'step-pass-resilient-fabric',
        label: '3. Validate a fault-tolerant architecture under link failure',
        description:
          'Switch Network Topology to "Leaf-Spine Fabric" or "Full Mesh", inject a "Single Link Cut", and advance to Step 4 so Client A reaches Server B over a surviving path with 100% host reachability to pass all validation checks.',
      },
    ],
    validationRules: [
      {
        id: 'fault-test-executed',
        label: 'Active fault test completed: inject a single-link or switch fault and advance to Step 4',
        check: (state) => {
          const s = state as TopologyExplorerState;
          return s.stage === 4 && s.config.failedComponent !== 'none';
        },
      },
      {
        id: 'end-to-end-packet-delivered',
        label: 'End-to-end reachability preserved: Client A delivers packets to Server B over a surviving path',
        check: (state) => {
          const s = state as TopologyExplorerState;
          return s.stage === 4 && s.deliveryStatus === 'delivered' && s.effectiveThroughputMbps > 0;
        },
      },
      {
        id: 'resilient-no-spof-isolation',
        label: 'Zero-SPOF resilience: topology eliminates fabric-wide SPOFs and keeps 100% of endpoint hosts reachable under the active fault',
        check: (state) => {
          const s = state as TopologyExplorerState;
          return s.stage === 4 && !s.hasFabricSpof && s.reachableHostCount === s.config.nodeCount;
        },
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'net-network-topologies-and-performance': topologiesLesson,
    'net-bandwidth-throughput-latency-jitter': performanceLesson,
  },
  labs: {
    'net-sim-topology-explorer': topologyExplorerLab,
  },
  simulations: {
    'net-sim-topology-explorer': bindSimulation(
      topologyExplorerSimulation,
      renderTopologyExplorerState,
    ),
  },
};

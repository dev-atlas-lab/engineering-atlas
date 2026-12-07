import type {
  SimulationDefinition,
  SimulationParameter,
  SimulationParams,
  SimulationStep,
} from '../../../engines/simulation/types';

export type NetworkTopologyKind = 'star' | 'mesh' | 'bus' | 'ring' | 'leaf-spine';
export type FailedComponentKind = 'none' | 'central-switch' | 'single-link';
export type LinkBandwidthMbps = 100 | 1000 | 10000;
export type DistanceKm = 1 | 500 | 5000;
export type PacketHopVerdict = 'forwarded' | 'rerouted' | 'delivered' | 'dropped';
export type DeliveryStatus = 'pending' | 'delivered' | 'dropped';

export interface TopologyExplorerConfig {
  topology: NetworkTopologyKind;
  nodeCount: number;
  failedComponent: FailedComponentKind;
  linkBandwidthMbps: LinkBandwidthMbps;
  distanceKm: DistanceKm;
}

export interface PacketTraceHop {
  hopNumber: number;
  from: string;
  to: string;
  verdict: PacketHopVerdict;
  detail: string;
}

export interface DelayBreakdown {
  /** Round-trip speed-of-light delay in optical fiber (~5 microseconds per km one-way). */
  rttPropagationMs: number;
  /** Round-trip store-and-forward serialization delay for a 1500-byte Ethernet frame across traversed links. */
  rttSerializationMs: number;
  /** Round-trip switching, queuing, and contention overhead in milliseconds. */
  rttSwitchingAndQueueMs: number;
  /** Total round-trip time in milliseconds, or null when the packet is dropped. */
  totalRttMs: number | null;
}

export interface TopologyExplorerState {
  stage: 0 | 1 | 2 | 3 | 4;
  config: TopologyExplorerConfig;
  // Step 1: Topology & cabling geometry
  topologySummary: string;
  linkFormulaLabel: string;
  totalLinks: number;
  switchingDevicesCount: number;
  hasFabricSpof: boolean;
  spofExplanation: string;
  // Step 2: Fault injection & blast radius
  faultApplied: boolean;
  faultSummary: string;
  activeLinks: number;
  reachableHostCount: number;
  blastRadiusPercent: number;
  // Step 3: Packet trace Client A -> Server B
  packetHops: PacketTraceHop[];
  alternatePathsAvailable: number;
  roundTripLinkHops: number;
  // Step 4: Performance & delivery metrics
  deliveryStatus: DeliveryStatus;
  delayBreakdown: DelayBreakdown | null;
  effectiveThroughputMbps: number;
  aggregateFabricMbps: number;
  bandwidthVsLatencyInsight: string;
}

const VALID_TOPOLOGIES: readonly NetworkTopologyKind[] = ['star', 'mesh', 'bus', 'ring', 'leaf-spine'];
const VALID_FAULTS: readonly FailedComponentKind[] = ['none', 'central-switch', 'single-link'];
const VALID_BANDWIDTHS: readonly LinkBandwidthMbps[] = [100, 1000, 10000];
const VALID_DISTANCES: readonly DistanceKm[] = [1, 500, 5000];

/** Speed of light in silica optical fiber is ~200,000 km/s = 0.005 ms per km. */
export const FIBER_PROPAGATION_MS_PER_KM = 0.005;
/** Standard 1500-byte Ethernet payload packet = 12,000 bits. */
export const PACKET_BITS = 12_000;
/** TCP/IPv4 over Ethernet payload-to-wire efficiency (~1460 / 1538 ≈ 0.94). */
export const ETHERNET_TCP_EFFICIENCY = 0.94;

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function readTopologyConfig(params: SimulationParams): TopologyExplorerConfig {
  const rawTopology = String(params.topology ?? 'star');
  const topology: NetworkTopologyKind = (VALID_TOPOLOGIES as readonly string[]).includes(rawTopology)
    ? (rawTopology as NetworkTopologyKind)
    : 'star';

  const parsedNodes = Number(params.nodeCount ?? 6);
  const nodeCount = Number.isFinite(parsedNodes)
    ? Math.max(4, Math.min(8, Math.round(parsedNodes)))
    : 6;

  const rawFault = String(params.failedComponent ?? 'none');
  const failedComponent: FailedComponentKind = (VALID_FAULTS as readonly string[]).includes(rawFault)
    ? (rawFault as FailedComponentKind)
    : 'none';

  const parsedBw = Number(params.linkBandwidthMbps ?? 1000);
  const linkBandwidthMbps: LinkBandwidthMbps = (VALID_BANDWIDTHS as readonly number[]).includes(parsedBw)
    ? (parsedBw as LinkBandwidthMbps)
    : 1000;

  const parsedDist = Number(params.distanceKm ?? 1);
  const distanceKm: DistanceKm = (VALID_DISTANCES as readonly number[]).includes(parsedDist)
    ? (parsedDist as DistanceKm)
    : 1;

  return {
    topology,
    nodeCount,
    failedComponent,
    linkBandwidthMbps,
    distanceKm,
  };
}

export function computePhysicalLinkCount(topology: NetworkTopologyKind, nodeCount: number): {
  totalLinks: number;
  linkFormulaLabel: string;
  switchingDevicesCount: number;
  hasFabricSpof: boolean;
  topologySummary: string;
  spofExplanation: string;
} {
  switch (topology) {
    case 'star':
      return {
        totalLinks: nodeCount,
        linkFormulaLabel: `N = ${nodeCount} dedicated host uplinks`,
        switchingDevicesCount: 1,
        hasFabricSpof: true,
        topologySummary: `${nodeCount} endpoint hosts wired point-to-point into 1 central switch (SW-Core).`,
        spofExplanation:
          'Single Point of Failure: SW-Core is a fabric-wide SPOF (100% outage if lost), and each host relies on a single access link.',
      };
    case 'mesh': {
      const links = (nodeCount * (nodeCount - 1)) / 2;
      return {
        totalLinks: links,
        linkFormulaLabel: `N(N - 1) / 2 = ${nodeCount} × ${nodeCount - 1} / 2 = ${links} direct links`,
        switchingDevicesCount: 0,
        hasFabricSpof: false,
        topologySummary: `Full peer mesh connecting all ${nodeCount} routing-capable nodes directly (${nodeCount - 1} links per node).`,
        spofExplanation:
          `No Single Point of Failure: every endpoint pair has 1 direct link plus ${nodeCount - 2} independent 2-hop relay paths, at quadratic O(N²) cabling cost.`,
      };
    }
    case 'bus':
      return {
        totalLinks: nodeCount - 1,
        linkFormulaLabel: `N - 1 = ${nodeCount - 1} shared coaxial trunk segments`,
        switchingDevicesCount: 0,
        hasFabricSpof: true,
        topologySummary: `Legacy shared half-duplex coaxial bus tapped by ${nodeCount} stations between two 50-ohm terminators.`,
        spofExplanation:
          'Severe Single Point of Failure: all stations share one collision domain, and any trunk break causes signal reflections that halt the entire bus.',
      };
    case 'ring':
      return {
        totalLinks: nodeCount,
        linkFormulaLabel: `N = ${nodeCount} unidirectional point-to-point ring segments`,
        switchingDevicesCount: 0,
        hasFabricSpof: true,
        topologySummary: `${nodeCount} stations chained in a single closed unidirectional loop (Host-1 -> Host-2 -> ... -> Host-${nodeCount} -> Host-1).`,
        spofExplanation:
          'Single Point of Failure: without a second counter-rotating backup ring, any single link cut or active repeater failure breaks the loop.',
      };
    case 'leaf-spine': {
      const fabricLinks = 4; // 2 Leaf switches × 2 Spine switches
      const total = nodeCount + fabricLinks;
      return {
        totalLinks: total,
        linkFormulaLabel: `N + (L × S) = ${nodeCount} host links + (2 × 2) fabric links = ${total} links`,
        switchingDevicesCount: 4,
        hasFabricSpof: false,
        topologySummary: `2-tier Clos datacenter fabric: ${nodeCount} hosts across Leaf-1 & Leaf-2, with every Leaf wired to both Spine-1 and Spine-2 via ECMP.`,
        spofExplanation:
          'No Fabric SPOF: losing a Leaf-Spine link or an entire Spine switch degrades inter-rack bisection bandwidth by 50% while keeping 100% of hosts connected.',
      };
    }
  }
}

function applyStep1BuildTopology(state: TopologyExplorerState, params: SimulationParams): TopologyExplorerState {
  const config = readTopologyConfig(params);
  const built = computePhysicalLinkCount(config.topology, config.nodeCount);
  return {
    ...state,
    stage: 1,
    config,
    topologySummary: built.topologySummary,
    linkFormulaLabel: built.linkFormulaLabel,
    totalLinks: built.totalLinks,
    switchingDevicesCount: built.switchingDevicesCount,
    hasFabricSpof: built.hasFabricSpof,
    spofExplanation: built.spofExplanation,
    packetHops: [...state.packetHops],
  };
}

function applyStep2InjectFault(state: TopologyExplorerState): TopologyExplorerState {
  const { topology, nodeCount, failedComponent } = state.config;

  if (failedComponent === 'none') {
    return {
      ...state,
      stage: 2,
      faultApplied: true,
      faultSummary: 'No fault injected — all switches, repeaters, and physical links are healthy.',
      activeLinks: state.totalLinks,
      reachableHostCount: nodeCount,
      blastRadiusPercent: 0,
      packetHops: [...state.packetHops],
    };
  }

  if (failedComponent === 'central-switch') {
    switch (topology) {
      case 'star':
        return {
          ...state,
          stage: 2,
          faultApplied: true,
          faultSummary:
            'Central switch SW-Core failed! All host uplinks lose carrier simultaneously — 100% fabric outage.',
          activeLinks: 0,
          reachableHostCount: 0,
          blastRadiusPercent: 100,
          packetHops: [...state.packetHops],
        };
      case 'mesh':
        return {
          ...state,
          stage: 2,
          faultApplied: true,
          faultSummary:
            'No central switch exists in a full mesh — all peer links remain intact with zero central-switch blast radius.',
          activeLinks: state.totalLinks,
          reachableHostCount: nodeCount,
          blastRadiusPercent: 0,
          packetHops: [...state.packetHops],
        };
      case 'bus':
        return {
          ...state,
          stage: 2,
          faultApplied: true,
          faultSummary:
            'Shared bus terminator / trunk tap failed — impedance mismatch floods the coaxial cable with reflections, taking down all hosts.',
          activeLinks: 0,
          reachableHostCount: 0,
          blastRadiusPercent: 100,
          packetHops: [...state.packetHops],
        };
      case 'ring':
        return {
          ...state,
          stage: 2,
          faultApplied: true,
          faultSummary:
            'Intermediate ring repeater node failed — unidirectional token/frame circulation halts across the ring.',
          activeLinks: Math.max(0, state.totalLinks - 2),
          reachableHostCount: 0,
          blastRadiusPercent: 100,
          packetHops: [...state.packetHops],
        };
      case 'leaf-spine':
        return {
          ...state,
          stage: 2,
          faultApplied: true,
          faultSummary:
            'Primary Spine-1 failed (2 fabric uplinks offline). ECMP automatically shifts all inter-rack flows onto surviving Spine-2 — 0 hosts lost.',
          activeLinks: state.totalLinks - 2,
          reachableHostCount: nodeCount,
          blastRadiusPercent: 0,
          packetHops: [...state.packetHops],
        };
    }
  }

  // failedComponent === 'single-link'
  switch (topology) {
    case 'star':
      return {
        ...state,
        stage: 2,
        faultApplied: true,
        faultSummary:
          `Access link between Client A (Host-1) and SW-Core severed. Client A is completely isolated while the remaining ${nodeCount - 1} hosts stay connected.`,
        activeLinks: state.totalLinks - 1,
        reachableHostCount: nodeCount - 1,
        blastRadiusPercent: roundTo((1 / nodeCount) * 100, 1),
        packetHops: [...state.packetHops],
      };
    case 'mesh':
      return {
        ...state,
        stage: 2,
        faultApplied: true,
        faultSummary:
          `Direct link Client A <-> Server B severed (${state.totalLinks - 1}/${state.totalLinks} links active). All ${nodeCount} hosts remain reachable via ${nodeCount - 2} alternate relay peers.`,
        activeLinks: state.totalLinks - 1,
        reachableHostCount: nodeCount,
        blastRadiusPercent: 0,
        packetHops: [...state.packetHops],
      };
    case 'bus':
      return {
        ...state,
        stage: 2,
        faultApplied: true,
        faultSummary:
          'Single coaxial trunk cut partitions the shared bus into unterminated segments — signal reflections corrupt frames for 100% of stations.',
        activeLinks: 0,
        reachableHostCount: 0,
        blastRadiusPercent: 100,
        packetHops: [...state.packetHops],
      };
    case 'ring':
      return {
        ...state,
        stage: 2,
        faultApplied: true,
        faultSummary:
          'Ring segment Host-1 -> Host-2 severed. Without a counter-rotating secondary ring, unidirectional forwarding cannot complete a round-trip.',
        activeLinks: state.totalLinks - 1,
        reachableHostCount: 0,
        blastRadiusPercent: 100,
        packetHops: [...state.packetHops],
      };
    case 'leaf-spine':
      return {
        ...state,
        stage: 2,
        faultApplied: true,
        faultSummary:
          `Fabric uplink Leaf-1 <-> Spine-1 severed (${state.totalLinks - 1}/${state.totalLinks} links active). Leaf-1 immediately re-hashes flows onto Leaf-1 <-> Spine-2 with 0 hosts isolated.`,
        activeLinks: state.totalLinks - 1,
        reachableHostCount: nodeCount,
        blastRadiusPercent: 0,
        packetHops: [...state.packetHops],
      };
  }
}

function applyStep3TracePacket(state: TopologyExplorerState): TopologyExplorerState {
  const { topology, nodeCount, failedComponent } = state.config;
  const serverLabel = `Server B (Host-${nodeCount})`;

  if (topology === 'star') {
    if (failedComponent === 'central-switch') {
      return {
        ...state,
        stage: 3,
        alternatePathsAvailable: 0,
        roundTripLinkHops: 0,
        packetHops: [
          {
            hopNumber: 1,
            from: 'Client A (Host-1)',
            to: 'SW-Core',
            verdict: 'dropped',
            detail: 'SW-Core switching backplane is offline; frame dropped with no alternate switch path.',
          },
        ],
      };
    }
    if (failedComponent === 'single-link') {
      return {
        ...state,
        stage: 3,
        alternatePathsAvailable: 0,
        roundTripLinkHops: 0,
        packetHops: [
          {
            hopNumber: 1,
            from: 'Client A (Host-1)',
            to: 'SW-Core',
            verdict: 'dropped',
            detail: 'Client A single access link is severed (no LACP/MLAG dual-homing in basic star).',
          },
        ],
      };
    }
    return {
      ...state,
      stage: 3,
      alternatePathsAvailable: 0,
      roundTripLinkHops: 4,
      packetHops: [
        {
          hopNumber: 1,
          from: 'Client A (Host-1)',
          to: 'SW-Core',
          verdict: 'forwarded',
          detail: 'Frame serialized up dedicated access link to central switch.',
        },
        {
          hopNumber: 2,
          from: 'SW-Core',
          to: serverLabel,
          verdict: 'delivered',
          detail: `MAC table hit on SW-Core forwards packet directly out ${serverLabel} port.`,
        },
      ],
    };
  }

  if (topology === 'mesh') {
    if (failedComponent === 'single-link') {
      return {
        ...state,
        stage: 3,
        alternatePathsAvailable: Math.max(0, nodeCount - 3),
        roundTripLinkHops: 4,
        packetHops: [
          {
            hopNumber: 1,
            from: 'Client A (Host-1)',
            to: 'Relay Peer (Host-2)',
            verdict: 'rerouted',
            detail: `Direct link Client A <-> ${serverLabel} is down; routing table selects surviving peer Host-2.`,
          },
          {
            hopNumber: 2,
            from: 'Relay Peer (Host-2)',
            to: serverLabel,
            verdict: 'delivered',
            detail: `Host-2 forwards packet over its intact direct mesh link to ${serverLabel}.`,
          },
        ],
      };
    }
    return {
      ...state,
      stage: 3,
      alternatePathsAvailable: nodeCount - 2,
      roundTripLinkHops: 2,
      packetHops: [
        {
          hopNumber: 1,
          from: 'Client A (Host-1)',
          to: serverLabel,
          verdict: 'delivered',
          detail: `Delivered in 1 hop over dedicated point-to-point mesh link (${nodeCount - 2} alternate relay paths on standby).`,
        },
      ],
    };
  }

  if (topology === 'bus') {
    if (failedComponent !== 'none') {
      return {
        ...state,
        stage: 3,
        alternatePathsAvailable: 0,
        roundTripLinkHops: 0,
        packetHops: [
          {
            hopNumber: 1,
            from: 'Client A (Host-1)',
            to: 'Coaxial Backbone',
            verdict: 'dropped',
            detail: 'Shared bus cable break / missing termination causes severe signal reflections; CSMA/CD aborts transmission.',
          },
        ],
      };
    }
    return {
      ...state,
      stage: 3,
      alternatePathsAvailable: 0,
      roundTripLinkHops: 2,
      packetHops: [
        {
          hopNumber: 1,
          from: 'Client A (Host-1)',
          to: `Shared Bus -> ${serverLabel}`,
          verdict: 'delivered',
          detail: `Broadcast propagates past all ${nodeCount} taps on half-duplex coax; ${serverLabel} accepts matching MAC while peers discard.`,
        },
      ],
    };
  }

  if (topology === 'ring') {
    if (failedComponent !== 'none') {
      return {
        ...state,
        stage: 3,
        alternatePathsAvailable: 0,
        roundTripLinkHops: 0,
        packetHops: [
          {
            hopNumber: 1,
            from: 'Client A (Host-1)',
            to: 'Host-2 (Ring Next Hop)',
            verdict: 'dropped',
            detail: 'Unidirectional ring loop is broken; frame cannot circulate around the severed segment.',
          },
        ],
      };
    }

    const hops: PacketTraceHop[] = [];
    for (let i = 1; i < nodeCount; i += 1) {
      const fromLabel = i === 1 ? 'Client A (Host-1)' : `Host-${i}`;
      const isLast = i === nodeCount - 1;
      const toLabel = isLast ? serverLabel : `Host-${i + 1}`;
      hops.push({
        hopNumber: i,
        from: fromLabel,
        to: toLabel,
        verdict: isLast ? 'delivered' : 'forwarded',
        detail: isLast
          ? `Frame reaches ${serverLabel}; return ACK completes the ${nodeCount}-link unidirectional loop back to Host-1.`
          : `Active ring repeater on ${toLabel} regenerates and forwards frame clockwise.`,
      });
    }

    return {
      ...state,
      stage: 3,
      alternatePathsAvailable: 0,
      roundTripLinkHops: nodeCount,
      packetHops: hops,
    };
  }

  // leaf-spine
  const rerouted = failedComponent !== 'none';
  const chosenSpine = rerouted ? 'Spine-2' : 'Spine-1';
  return {
    ...state,
    stage: 3,
    alternatePathsAvailable: rerouted ? 0 : 1,
    roundTripLinkHops: 8,
    packetHops: [
      {
        hopNumber: 1,
        from: 'Client A (Rack 1)',
        to: 'Leaf-1 (ToR)',
        verdict: 'forwarded',
        detail: 'Packet enters Rack 1 Top-of-Rack Leaf-1 switch.',
      },
      {
        hopNumber: 2,
        from: 'Leaf-1 (ToR)',
        to: chosenSpine,
        verdict: rerouted ? 'rerouted' : 'forwarded',
        detail: rerouted
          ? 'Spine-1 path unavailable; Leaf-1 ECMP group immediately steers flow over surviving Spine-2 uplink.'
          : 'Layer 3 ECMP 5-tuple hash selects Spine-1 (Spine-2 active in parallel).',
      },
      {
        hopNumber: 3,
        from: chosenSpine,
        to: 'Leaf-2 (ToR)',
        verdict: 'forwarded',
        detail: `${chosenSpine} routes packet in 1 predictable spine hop down to Rack 2 Leaf-2.`,
      },
      {
        hopNumber: 4,
        from: 'Leaf-2 (ToR)',
        to: `${serverLabel} (Rack 2)`,
        verdict: 'delivered',
        detail: `Leaf-2 delivers packet to ${serverLabel} — deterministic 4-link-hop east-west path preserved.`,
      },
    ],
  };
}

function applyStep4ComputeMetrics(state: TopologyExplorerState): TopologyExplorerState {
  const { topology, nodeCount, failedComponent, linkBandwidthMbps, distanceKm } = state.config;
  const lastHop = state.packetHops[state.packetHops.length - 1];
  const delivered = lastHop?.verdict === 'delivered';

  if (!delivered) {
    return {
      ...state,
      stage: 4,
      deliveryStatus: 'dropped',
      delayBreakdown: {
        rttPropagationMs: roundTo(2 * distanceKm * FIBER_PROPAGATION_MS_PER_KM, 3),
        rttSerializationMs: 0,
        rttSwitchingAndQueueMs: 0,
        totalRttMs: null,
      },
      effectiveThroughputMbps: 0,
      aggregateFabricMbps:
        topology === 'star' && failedComponent === 'single-link'
          ? roundTo(Math.floor((nodeCount - 1) / 2) * linkBandwidthMbps * ETHERNET_TCP_EFFICIENCY, 1)
          : 0,
      bandwidthVsLatencyInsight:
        'Delivery failed (0 Mbps throughput): no amount of link bandwidth rescues a topology whose single point of failure severed all paths between Client A and Server B.',
      packetHops: [...state.packetHops],
    };
  }

  // Round-trip propagation delay = 2 * distanceKm * 0.005 ms/km (pure physics — independent of bandwidth!)
  const rttPropagationMs = roundTo(2 * distanceKm * FIBER_PROPAGATION_MS_PER_KM, 4);

  // Per-link serialization delay for 1500-byte (12,000-bit) frame = 12 / linkBandwidthMbps ms
  const perHopSerializationMs = PACKET_BITS / (linkBandwidthMbps * 1_000);
  const rttSerializationMs = roundTo(state.roundTripLinkHops * perHopSerializationMs, 4);

  // Deterministic switching + queuing overhead
  let rttSwitchingAndQueueMs = 0.04;
  if (topology === 'bus') {
    // Half-duplex CSMA/CD contention delay increases with station count
    rttSwitchingAndQueueMs = roundTo(0.08 * (nodeCount - 1), 4);
  } else if (topology === 'ring') {
    rttSwitchingAndQueueMs = roundTo(0.03 * nodeCount, 4);
  } else if (topology === 'leaf-spine') {
    rttSwitchingAndQueueMs = failedComponent === 'none' ? 0.06 : 0.11;
  } else if (topology === 'mesh') {
    rttSwitchingAndQueueMs = failedComponent === 'single-link' ? 0.05 : 0.02;
  }

  const totalRttMs = roundTo(rttPropagationMs + rttSerializationMs + rttSwitchingAndQueueMs, 3);

  // Effective single-flow goodput and aggregate fabric capacity
  let effectiveThroughputMbps: number;
  let aggregateFabricMbps: number;

  switch (topology) {
    case 'bus': {
      const contentionFactor = 1 / (1 + 0.25 * (nodeCount - 1));
      effectiveThroughputMbps = roundTo(linkBandwidthMbps * ETHERNET_TCP_EFFICIENCY * contentionFactor, 1);
      aggregateFabricMbps = effectiveThroughputMbps;
      break;
    }
    case 'ring': {
      effectiveThroughputMbps = roundTo(linkBandwidthMbps * 0.9, 1);
      aggregateFabricMbps = effectiveThroughputMbps;
      break;
    }
    case 'star': {
      effectiveThroughputMbps = roundTo(linkBandwidthMbps * ETHERNET_TCP_EFFICIENCY, 1);
      aggregateFabricMbps = roundTo((nodeCount / 2) * linkBandwidthMbps * ETHERNET_TCP_EFFICIENCY, 1);
      break;
    }
    case 'mesh': {
      effectiveThroughputMbps = roundTo(linkBandwidthMbps * ETHERNET_TCP_EFFICIENCY, 1);
      aggregateFabricMbps = roundTo(state.activeLinks * linkBandwidthMbps * ETHERNET_TCP_EFFICIENCY, 1);
      break;
    }
    case 'leaf-spine': {
      effectiveThroughputMbps = roundTo(linkBandwidthMbps * ETHERNET_TCP_EFFICIENCY, 1);
      const activeSpinePaths = failedComponent === 'none' ? 2 : 1;
      aggregateFabricMbps = roundTo(activeSpinePaths * linkBandwidthMbps * ETHERNET_TCP_EFFICIENCY, 1);
      break;
    }
  }

  const bandwidthVsLatencyInsight =
    distanceKm >= 500
      ? `Notice physics at ${distanceKm.toLocaleString()} km: fiber propagation alone accounts for ${rttPropagationMs} ms of the ${totalRttMs} ms RTT, while serializing 1,500 B at ${linkBandwidthMbps.toLocaleString()} Mbps takes just ${rttSerializationMs} ms. Widening link bandwidth 10× cannot beat the speed of light.`
      : `At ${distanceKm} km LAN scale, fiber propagation is only ${rttPropagationMs} ms, so link serialization (${rttSerializationMs} ms across ${state.roundTripLinkHops} hops) and switching/contention (${rttSwitchingAndQueueMs} ms) dominate total RTT (${totalRttMs} ms).`;

  return {
    ...state,
    stage: 4,
    deliveryStatus: 'delivered',
    delayBreakdown: {
      rttPropagationMs,
      rttSerializationMs,
      rttSwitchingAndQueueMs,
      totalRttMs,
    },
    effectiveThroughputMbps,
    aggregateFabricMbps,
    bandwidthVsLatencyInsight,
    packetHops: [...state.packetHops],
  };
}

const parameters: SimulationParameter[] = [
  {
    key: 'topology',
    label: 'Network Topology',
    type: 'select',
    default: 'star',
    options: [
      { label: 'Star (Single Central Switch)', value: 'star' },
      { label: 'Full Mesh (Peer-to-Peer Links)', value: 'mesh' },
      { label: 'Shared Bus (Legacy Coax)', value: 'bus' },
      { label: 'Unidirectional Ring', value: 'ring' },
      { label: 'Leaf-Spine Fabric (Datacenter Clos)', value: 'leaf-spine' },
    ],
    description: 'Physical and logical interconnect structure between hosts and switches.',
  },
  {
    key: 'nodeCount',
    label: 'Endpoint Host Count (N)',
    type: 'number',
    default: 6,
    min: 4,
    max: 8,
    description: 'Number of endpoint hosts (4 to 8), from Client A (Host-1) to Server B (Host-N).',
  },
  {
    key: 'failedComponent',
    label: 'Injected Fault',
    type: 'select',
    default: 'none',
    options: [
      { label: 'None (Healthy Fabric)', value: 'none' },
      { label: 'Central Switch / Primary Spine Failure', value: 'central-switch' },
      { label: 'Single Link Cut', value: 'single-link' },
    ],
    description: 'Inject a switch or cable outage to observe path redundancy and blast radius.',
  },
  {
    key: 'linkBandwidthMbps',
    label: 'Link Bandwidth (Mbps)',
    type: 'select',
    default: 1000,
    options: [
      { label: '100 Mbps (Fast Ethernet)', value: 100 },
      { label: '1,000 Mbps (1 Gbps)', value: 1000 },
      { label: '10,000 Mbps (10 Gbps)', value: 10000 },
    ],
    description: 'Raw bit-serialization rate per physical link.',
  },
  {
    key: 'distanceKm',
    label: 'Path Distance (km)',
    type: 'select',
    default: 1,
    options: [
      { label: '1 km (Datacenter / Campus LAN)', value: 1 },
      { label: '500 km (Regional Metro WAN)', value: 500 },
      { label: '5,000 km (Transcontinental WAN)', value: 5000 },
    ],
    description: 'One-way fiber length between Client A and Server B governing propagation delay.',
  },
];

export function createInitialTopologyState(params: SimulationParams): TopologyExplorerState {
  const config = readTopologyConfig(params);
  const built = computePhysicalLinkCount(config.topology, config.nodeCount);
  return {
    stage: 0,
    config,
    topologySummary: built.topologySummary,
    linkFormulaLabel: built.linkFormulaLabel,
    totalLinks: built.totalLinks,
    switchingDevicesCount: built.switchingDevicesCount,
    hasFabricSpof: built.hasFabricSpof,
    spofExplanation: built.spofExplanation,
    faultApplied: false,
    faultSummary: 'Pending Step 2 fault evaluation.',
    activeLinks: built.totalLinks,
    reachableHostCount: config.nodeCount,
    blastRadiusPercent: 0,
    packetHops: [],
    alternatePathsAvailable: 0,
    roundTripLinkHops: 0,
    deliveryStatus: 'pending',
    delayBreakdown: null,
    effectiveThroughputMbps: 0,
    aggregateFabricMbps: 0,
    bandwidthVsLatencyInsight: '',
  };
}

function buildSteps(): SimulationStep<TopologyExplorerState>[] {
  return [
    {
      id: 'build-topology',
      label: '1. Build topology & link count',
      description:
        'Construct the physical switching/cabling layout for N endpoints, calculate total required links, and identify whether the design contains a fabric-wide Single Point of Failure (SPOF).',
      apply: (state, params) => applyStep1BuildTopology(state, params),
    },
    {
      id: 'inject-fault',
      label: '2. Inject component or link fault',
      description:
        'Apply the configured hardware or fiber fault to compute surviving active links, reachable endpoint hosts, and outage blast radius.',
      apply: (state) => applyStep2InjectFault(state),
    },
    {
      id: 'trace-packet',
      label: '3. Trace packet Client A -> Server B',
      description:
        'Trace a 1,500-byte packet from Client A (Host-1) to Server B (Host-N) across surviving links, observing ECMP or mesh rerouting versus hard drops.',
      apply: (state) => applyStep3TracePacket(state),
    },
    {
      id: 'compute-metrics',
      label: '4. Compute RTT, throughput & blast radius',
      description:
        'Calculate total Round-Trip Time (separating fiber propagation delay from bandwidth-dependent serialization delay), effective goodput, and final reachability status.',
      apply: (state) => applyStep4ComputeMetrics(state),
    },
  ];
}

export const topologyExplorerSimulation: SimulationDefinition<TopologyExplorerState> = {
  id: 'net-sim-topology-explorer',
  title: 'Network Topology & Performance Explorer',
  description:
    'Step through cabling geometry, fault injection, surviving packet paths, and the distinct physics of link bandwidth versus propagation latency across five classic and modern network topologies.',
  parameters,
  createInitialState: createInitialTopologyState,
  steps: () => buildSteps(),
};

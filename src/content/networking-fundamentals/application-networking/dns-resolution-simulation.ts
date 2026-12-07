import type {
  SimulationDefinition,
  SimulationParams,
  SimulationStep,
} from '../../../engines/simulation/types';

export type DnsCacheState = 'cold-cache' | 'os-cached' | 'resolver-cached';
export type DnsRecordChain = 'direct-a' | 'cname-to-a' | 'nxdomain';
export type DnsResponseSize = 'standard-udp' | 'large-tcp-fallback';
export type DnsTransportProtocol = 'local-memory' | 'UDP/53' | 'TCP/53';

export interface DnsExchangeHop {
  readonly index: number;
  readonly from: string;
  readonly to: string;
  readonly transport: DnsTransportProtocol;
  readonly querySummary: string;
  readonly responseSummary: string;
  readonly flags: string;
  readonly rttMs: number;
  readonly truncatedTc1: boolean;
  readonly udpPackets?: number;
}

export interface DnsCacheEntry {
  readonly layer: 'OS Stub Cache' | 'Recursive Resolver Cache';
  readonly name: string;
  readonly recordType: 'A' | 'CNAME' | 'NXDOMAIN (SOA)';
  readonly value: string;
  readonly ttlSeconds: number;
}

export interface DnsResolutionState {
  readonly cacheState: DnsCacheState;
  readonly recordChain: DnsRecordChain;
  readonly responseSize: DnsResponseSize;
  readonly queriedDomain: string;
  readonly canonicalTarget: string | null;
  readonly rcode: 'PENDING' | 'NOERROR' | 'NXDOMAIN';
  readonly resolvedIp: string | null;
  readonly effectiveTtlSeconds: number | null;
  readonly totalElapsedMs: number;
  readonly udpPacketsSent: number;
  readonly tcpFallbackUsed: boolean;
  readonly pendingTruncatedRetry: boolean;
  readonly completed: boolean;
  readonly hops: readonly DnsExchangeHop[];
  readonly cacheEntries: readonly DnsCacheEntry[];
  readonly diagnosticNote: string;
}

const VALID_CACHE_STATES: readonly DnsCacheState[] = [
  'cold-cache',
  'os-cached',
  'resolver-cached',
];
const VALID_CHAINS: readonly DnsRecordChain[] = ['direct-a', 'cname-to-a', 'nxdomain'];
const VALID_SIZES: readonly DnsResponseSize[] = ['standard-udp', 'large-tcp-fallback'];

export function readDnsSimConfig(params: SimulationParams): {
  cacheState: DnsCacheState;
  recordChain: DnsRecordChain;
  responseSize: DnsResponseSize;
} {
  const rawCache = String(params.cacheState ?? 'cold-cache');
  const cacheState: DnsCacheState = (VALID_CACHE_STATES as readonly string[]).includes(rawCache)
    ? (rawCache as DnsCacheState)
    : 'cold-cache';

  const rawChain = String(params.recordChain ?? 'direct-a');
  const recordChain: DnsRecordChain = (VALID_CHAINS as readonly string[]).includes(rawChain)
    ? (rawChain as DnsRecordChain)
    : 'direct-a';

  const rawSize = String(params.responseSize ?? 'standard-udp');
  const responseSize: DnsResponseSize = (VALID_SIZES as readonly string[]).includes(rawSize)
    ? (rawSize as DnsResponseSize)
    : 'standard-udp';

  return { cacheState, recordChain, responseSize };
}

function domainForChain(chain: DnsRecordChain): string {
  switch (chain) {
    case 'direct-a':
      return 'api.atlas-cloud.example.com';
    case 'cname-to-a':
      return 'app.atlas-cloud.example.com';
    case 'nxdomain':
      return 'typo-svc.atlas-cloud.example.com';
  }
}

function appendHops(
  state: DnsResolutionState,
  newHops: Omit<DnsExchangeHop, 'index'>[],
  patch: Partial<DnsResolutionState>,
): DnsResolutionState {
  const baseIdx = state.hops.length + 1;
  const numbered: DnsExchangeHop[] = newHops.map((h, i) => ({
    ...h,
    index: baseIdx + i,
  }));
  const addedMs = numbered.reduce((acc, h) => acc + h.rttMs, 0);
  const addedUdp = numbered.reduce(
    (acc, h) => acc + (h.udpPackets ?? (h.transport === 'UDP/53' ? 2 : 0)),
    0,
  );

  return {
    ...state,
    ...patch,
    totalElapsedMs: state.totalElapsedMs + addedMs,
    udpPacketsSent: state.udpPacketsSent + addedUdp,
    hops: [...state.hops, ...numbered],
  };
}

function buildFinalCacheEntries(
  chain: DnsRecordChain,
  domain: string,
  ttlScale: 'fresh' | 'aged',
): {
  rcode: 'NOERROR' | 'NXDOMAIN';
  resolvedIp: string | null;
  canonicalTarget: string | null;
  effectiveTtlSeconds: number;
  entries: DnsCacheEntry[];
} {
  if (chain === 'direct-a') {
    const ttl = ttlScale === 'fresh' ? 300 : 184;
    return {
      rcode: 'NOERROR',
      resolvedIp: '198.51.100.42',
      canonicalTarget: null,
      effectiveTtlSeconds: ttl,
      entries: [
        {
          layer: 'Recursive Resolver Cache',
          name: domain,
          recordType: 'A',
          value: '198.51.100.42',
          ttlSeconds: ttl,
        },
        {
          layer: 'OS Stub Cache',
          name: domain,
          recordType: 'A',
          value: '198.51.100.42',
          ttlSeconds: ttl,
        },
      ],
    };
  }

  if (chain === 'cname-to-a') {
    const cnameTtl = ttlScale === 'fresh' ? 600 : 412;
    const aTtl = ttlScale === 'fresh' ? 60 : 38;
    return {
      rcode: 'NOERROR',
      resolvedIp: '203.0.113.77',
      canonicalTarget: 'edge.atlas-cdn.net',
      effectiveTtlSeconds: aTtl,
      entries: [
        {
          layer: 'Recursive Resolver Cache',
          name: domain,
          recordType: 'CNAME',
          value: 'edge.atlas-cdn.net',
          ttlSeconds: cnameTtl,
        },
        {
          layer: 'Recursive Resolver Cache',
          name: 'edge.atlas-cdn.net',
          recordType: 'A',
          value: '203.0.113.77',
          ttlSeconds: aTtl,
        },
        {
          layer: 'OS Stub Cache',
          name: domain,
          recordType: 'A',
          value: '203.0.113.77 (via CNAME edge.atlas-cdn.net)',
          ttlSeconds: aTtl,
        },
      ],
    };
  }

  const negTtl = ttlScale === 'fresh' ? 120 : 75;
  return {
    rcode: 'NXDOMAIN',
    resolvedIp: null,
    canonicalTarget: null,
    effectiveTtlSeconds: negTtl,
    entries: [
      {
        layer: 'Recursive Resolver Cache',
        name: domain,
        recordType: 'NXDOMAIN (SOA)',
        value: 'Non-existent domain (RFC 2308 negative cache)',
        ttlSeconds: negTtl,
      },
      {
        layer: 'OS Stub Cache',
        name: domain,
        recordType: 'NXDOMAIN (SOA)',
        value: 'Negative entry cached from SOA minimum TTL',
        ttlSeconds: negTtl,
      },
    ],
  };
}

function buildOsCachedSteps(
  chain: DnsRecordChain,
  domain: string,
): SimulationStep<DnsResolutionState>[] {
  const outcome = buildFinalCacheEntries(chain, domain, 'aged');

  return [
    {
      id: 'step-os-cache-hit',
      label: '1. OS Stub Resolver Cache HIT (0 ms · 0 wire packets)',
      description:
        'getaddrinfo() checks the local OS stub cache (systemd-resolved / mDNSResponder / Windows DNS Client) and finds an unexpired TTL entry — zero UDP/53 or TCP/53 packets leave the NIC!',
      apply: (state) =>
        appendHops(
          state,
          [
            {
              from: 'Application (getaddrinfo)',
              to: 'OS Stub Cache (127.0.0.53)',
              transport: 'local-memory',
              querySummary: `Lookup ${domain} IN A`,
              responseSummary:
                outcome.rcode === 'NXDOMAIN'
                  ? `Cached NXDOMAIN returned immediately (remaining TTL ${outcome.effectiveTtlSeconds}s)`
                  : `Cached ${outcome.resolvedIp} returned immediately (remaining TTL ${outcome.effectiveTtlSeconds}s)`,
              flags: 'QR=1, RA=1 (Local Cache)',
              rttMs: 0,
              truncatedTc1: false,
            },
          ],
          {
            rcode: outcome.rcode,
            resolvedIp: outcome.resolvedIp,
            canonicalTarget: outcome.canonicalTarget,
            effectiveTtlSeconds: outcome.effectiveTtlSeconds,
            cacheEntries: outcome.entries.filter((e) => e.layer === 'OS Stub Cache'),
            completed: true,
            diagnosticNote:
              'Fastest possible path (0 ms): while TTL > 0 in the OS cache, even changing records on your authoritative DNS server will NOT be seen by this client until TTL expires or local cache is flushed.',
          },
        ),
    },
  ];
}

function buildResolverCachedSteps(
  chain: DnsRecordChain,
  size: DnsResponseSize,
  domain: string,
): SimulationStep<DnsResolutionState>[] {
  const outcome = buildFinalCacheEntries(chain, domain, 'aged');
  const steps: SimulationStep<DnsResolutionState>[] = [
    {
      id: 'step-stub-to-resolver-udp',
      label: '1. OS Stub Miss → Recursive Query (RD=1) to Recursive Resolver over UDP/53',
      description:
        size === 'large-tcp-fallback'
          ? 'Stub cache misses and queries Recursive Resolver (1.1.1.1:53) over UDP/53. Resolver has a warm cache, but the 1,840B DNSSEC-signed response exceeds the UDP payload limit and returns TC=1 (Truncated)!'
          : 'Stub cache misses and sends a recursive query (RD=1) to Recursive Resolver (1.1.1.1:53) over UDP/53, hitting the resolver’s warm shared cache (AA=0, RA=1).',
      apply: (state) => {
        if (size === 'large-tcp-fallback') {
          return appendHops(
            state,
            [
              {
                from: 'OS Stub Resolver',
                to: 'Recursive Resolver (1.1.1.1)',
                transport: 'UDP/53',
                querySummary: `Q: ${domain} IN A (RD=1)`,
                responseSummary:
                  'Resolver cache HIT, but 1,840B DNSSEC RRset > UDP limit → replies with TC=1 (Truncated) signaling client to retry over TCP/53!',
                flags: 'QR=1, RD=1, RA=1, TC=1 (Truncated!)',
                rttMs: 8,
                truncatedTc1: true,
              },
            ],
            {
              pendingTruncatedRetry: true,
              diagnosticNote:
                'DNS is NEVER UDP-only! When a response exceeds the 512-byte classic limit (or negotiated EDNS0 UDP buffer), the server sets TC=1 so the client retries over TCP/53.',
            },
          );
        }

        return appendHops(
          state,
          [
            {
              from: 'OS Stub Resolver',
              to: 'Recursive Resolver (1.1.1.1)',
              transport: 'UDP/53',
              querySummary: `Q: ${domain} IN A (RD=1)`,
              responseSummary:
                outcome.rcode === 'NXDOMAIN'
                  ? `Warm negative-cache HIT → RCODE=NXDOMAIN (remaining TTL ${outcome.effectiveTtlSeconds}s)`
                  : `Warm cache HIT → ${outcome.canonicalTarget ? `CNAME ${outcome.canonicalTarget} → ` : ''}A ${outcome.resolvedIp} (TTL ${outcome.effectiveTtlSeconds}s)`,
              flags: `QR=1, RD=1, RA=1, AA=0, RCODE=${outcome.rcode}`,
              rttMs: 8,
              truncatedTc1: false,
            },
          ],
          {
            rcode: outcome.rcode,
            resolvedIp: outcome.resolvedIp,
            canonicalTarget: outcome.canonicalTarget,
            effectiveTtlSeconds: outcome.effectiveTtlSeconds,
            cacheEntries: outcome.entries,
            completed: true,
            diagnosticNote:
              'Notice AA=0 (Non-Authoritative Answer): the recursive resolver answered from its RAM cache in 8 ms without contacting Root, TLD, or Authoritative servers.',
          },
        );
      },
    },
  ];

  if (size === 'large-tcp-fallback') {
    steps.push({
      id: 'step-resolver-tcp53-fallback',
      label: '2. Stub Retries over TCP/53 → Full 1,840B Response Delivered',
      description:
        'Seeing TC=1, the OS stub resolver opens a reliable TCP connection to 1.1.1.1:53 and retrieves the complete untruncated 1,840-byte response.',
      apply: (state) =>
        appendHops(
          state,
          [
            {
              from: 'OS Stub Resolver',
              to: 'Recursive Resolver (1.1.1.1)',
              transport: 'TCP/53',
              querySummary: `TCP 3-way handshake + 2B length-prefixed Q: ${domain} IN A`,
              responseSummary:
                outcome.rcode === 'NXDOMAIN'
                  ? `Full 1,840B NSEC3-signed NXDOMAIN delivered intact over TCP/53 (TTL ${outcome.effectiveTtlSeconds}s)`
                  : `Full 1,840B RRSIG-signed answer → ${outcome.resolvedIp} delivered intact over TCP/53 (TTL ${outcome.effectiveTtlSeconds}s)`,
              flags: `QR=1, RD=1, RA=1, TC=0, RCODE=${outcome.rcode}`,
              rttMs: 16,
              truncatedTc1: false,
            },
          ],
          {
            rcode: outcome.rcode,
            resolvedIp: outcome.resolvedIp,
            canonicalTarget: outcome.canonicalTarget,
            effectiveTtlSeconds: outcome.effectiveTtlSeconds,
            tcpFallbackUsed: true,
            pendingTruncatedRetry: false,
            cacheEntries: outcome.entries,
            completed: true,
            diagnosticNote:
              'Blocking TCP/53 in firewall rules ("because DNS only uses UDP") breaks large DNSSEC responses, multi-record cloud RRsets, and truncated replies!',
          },
        ),
    });
  }

  return steps;
}

function buildColdCacheSteps(
  chain: DnsRecordChain,
  size: DnsResponseSize,
  domain: string,
): SimulationStep<DnsResolutionState>[] {
  const outcome = buildFinalCacheEntries(chain, domain, 'fresh');

  const steps: SimulationStep<DnsResolutionState>[] = [
    {
      id: 'step-cold-1-stub-to-recursor',
      label: '1. Stub Cache Miss → Recursive Query (RD=1) to Recursive Resolver',
      description:
        'Application calls getaddrinfo(); OS stub cache is empty, so it sends a recursive query (RD=1) over UDP/53 to Recursive Resolver 1.1.1.1.',
      apply: (state) =>
        appendHops(
          state,
          [
            {
              from: 'OS Stub Resolver',
              to: 'Recursive Resolver (1.1.1.1)',
              transport: 'UDP/53',
              querySummary: `Q: ${domain} IN A (RD=1 — "do full recursion for me")`,
              responseSummary: 'Resolver cache MISS → begins iterative walk from Root (.)',
              flags: 'RD=1',
              rttMs: 4,
              truncatedTc1: false,
              udpPackets: 1,
            },
          ],
          {
            diagnosticNote:
              'Stub resolvers are lightweight forwarders (RD=1); the recursive resolver performs the heavy iterative hierarchy walk on the client’s behalf.',
          },
        ),
    },
    {
      id: 'step-cold-2-root-referral',
      label: '2. Iterative Query to Root Nameserver (`.`) → `.com` TLD Referral',
      description:
        'Recursive resolver queries a Root server (a.root-servers.net, Anycast) with RD=0. Root never holds leaf A records — it returns NS + glue referrals for `.com`.',
      apply: (state) =>
        appendHops(
          state,
          [
            {
              from: 'Recursive Resolver (1.1.1.1)',
              to: 'Root Server (`.` · 198.41.0.4)',
              transport: 'UDP/53',
              querySummary: `Iterative Q: ${domain} IN A (RD=0)`,
              responseSummary:
                'Referral: `.com.` NS a.gtld-servers.net (192.5.6.30, TTL 172,800s)',
              flags: 'QR=1, AA=0 (Referral)',
              rttMs: 18,
              truncatedTc1: false,
            },
          ],
          {
            diagnosticNote:
              'Because `.com` NS referrals carry 48-hour TTLs (172,800s), real recursive resolvers rarely need to ask Root servers twice for `.com`!',
          },
        ),
    },
    {
      id: 'step-cold-3-tld-referral',
      label: '3. Iterative Query to `.com` TLD Server → Authoritative NS Referral',
      description:
        'Recursive resolver asks `.com` TLD server (192.5.6.30), which delegates `atlas-cloud.example.com` to authoritative nameserver `ns1.atlas-cloud.example.com`.',
      apply: (state) =>
        appendHops(
          state,
          [
            {
              from: 'Recursive Resolver (1.1.1.1)',
              to: '`.com` TLD Server (192.5.6.30)',
              transport: 'UDP/53',
              querySummary: `Iterative Q: ${domain} IN A (RD=0)`,
              responseSummary:
                'Referral: `atlas-cloud.example.com.` NS ns1.atlas-cloud.example.com (198.51.100.2, TTL 86,400s)',
              flags: 'QR=1, AA=0 (Delegation)',
              rttMs: 22,
              truncatedTc1: false,
            },
          ],
          {
            diagnosticNote:
              'TLD servers know which authoritative nameservers own a registered zone (`NS` delegation + glue records), not individual application subdomains.',
          },
        ),
    },
    {
      id: 'step-cold-4-authoritative-lookup',
      label:
        size === 'large-tcp-fallback'
          ? '4. Authoritative Query Over UDP/53 → Truncated (`TC=1`)!'
          : chain === 'cname-to-a'
            ? '4. Authoritative Lookup (`AA=1`): CNAME Alias → Chase Target `A` Record'
            : chain === 'nxdomain'
              ? '4. Authoritative Lookup (`AA=1`): Returns `NXDOMAIN` + SOA Negative TTL'
              : '4. Authoritative Lookup (`AA=1`): Returns `A 198.51.100.42`',
      description:
        size === 'large-tcp-fallback'
          ? 'Authoritative nameserver (`ns1.atlas-cloud.example.com`) builds a 1,840B DNSSEC-signed response exceeding the UDP buffer limit and replies with `TC=1` (Truncated)!'
          : chain === 'cname-to-a'
            ? 'Authoritative NS returns `CNAME edge.atlas-cdn.net` (TTL 600s); the recursive resolver automatically chases `edge.atlas-cdn.net` to `ns1.atlas-cdn.net`, receiving `A 203.0.113.77` (TTL 60s).'
            : chain === 'nxdomain'
              ? 'Authoritative NS confirms `typo-svc` does not exist in the zone (`RCODE=NXDOMAIN`, `AA=1`) and attaches its `SOA` record so resolvers negatively cache the miss for 120s.'
              : 'Authoritative NS (`AA=1`) returns `A 198.51.100.42` (TTL 300s), which the recursive resolver caches and forwards back to the OS stub resolver.',
      apply: (state) => {
        if (size === 'large-tcp-fallback') {
          return appendHops(
            state,
            [
              {
                from: 'Recursive Resolver (1.1.1.1)',
                to: 'Authoritative NS (ns1.atlas-cloud.example.com)',
                transport: 'UDP/53',
                querySummary: `Iterative Q: ${domain} IN A + DNSSEC DO=1`,
                responseSummary:
                  'Payload 1,840B > UDP ceiling → Authoritative NS sets TC=1 (Truncated); full answer withheld until TCP/53 retry!',
                flags: 'QR=1, AA=1, TC=1 (Truncated!)',
                rttMs: 25,
                truncatedTc1: true,
              },
            ],
            {
              pendingTruncatedRetry: true,
              diagnosticNote:
                'Authoritative server signaled TC=1! Next step: Recursive resolver opens a TCP/53 connection to fetch the complete 1,840-byte payload without IP fragmentation.',
            },
          );
        }

        const authHops: Omit<DnsExchangeHop, 'index'>[] = [];
        if (chain === 'cname-to-a') {
          authHops.push(
            {
              from: 'Recursive Resolver (1.1.1.1)',
              to: 'Authoritative NS (ns1.atlas-cloud.example.com)',
              transport: 'UDP/53',
              querySummary: `Iterative Q: ${domain} IN A`,
              responseSummary: 'AA=1 Answer: CNAME edge.atlas-cdn.net (TTL 600s)',
              flags: 'QR=1, AA=1, RCODE=NOERROR',
              rttMs: 24,
              truncatedTc1: false,
            },
            {
              from: 'Recursive Resolver (1.1.1.1)',
              to: 'CDN Authoritative NS (ns1.atlas-cdn.net)',
              transport: 'UDP/53',
              querySummary: 'Chase CNAME target: edge.atlas-cdn.net IN A',
              responseSummary: 'AA=1 Answer: A 203.0.113.77 (TTL 60s)',
              flags: 'QR=1, AA=1, RCODE=NOERROR',
              rttMs: 19,
              truncatedTc1: false,
            },
          );
        } else if (chain === 'nxdomain') {
          authHops.push({
            from: 'Recursive Resolver (1.1.1.1)',
            to: 'Authoritative NS (ns1.atlas-cloud.example.com)',
            transport: 'UDP/53',
            querySummary: `Iterative Q: ${domain} IN A`,
            responseSummary: 'AA=1 Authority SOA → RCODE=NXDOMAIN (Negative TTL 120s)',
            flags: 'QR=1, AA=1, RCODE=NXDOMAIN',
            rttMs: 24,
            truncatedTc1: false,
          });
        } else {
          authHops.push({
            from: 'Recursive Resolver (1.1.1.1)',
            to: 'Authoritative NS (ns1.atlas-cloud.example.com)',
            transport: 'UDP/53',
            querySummary: `Iterative Q: ${domain} IN A`,
            responseSummary: 'AA=1 Answer: A 198.51.100.42 (TTL 300s)',
            flags: 'QR=1, AA=1, RCODE=NOERROR',
            rttMs: 24,
            truncatedTc1: false,
          });
        }

        authHops.push({
          from: 'Recursive Resolver (1.1.1.1)',
          to: 'OS Stub Resolver',
          transport: 'UDP/53',
          querySummary: `Final recursive reply for ${domain}`,
          responseSummary:
            outcome.rcode === 'NXDOMAIN'
              ? 'Delivers NXDOMAIN; cached in both Resolver & OS Stub for 120s'
              : `Delivers ${outcome.resolvedIp}; cached with effective TTL ${outcome.effectiveTtlSeconds}s`,
          flags: `QR=1, RD=1, RA=1, RCODE=${outcome.rcode}`,
          rttMs: 4,
          truncatedTc1: false,
          udpPackets: 1,
        });

        return appendHops(state, authHops, {
          rcode: outcome.rcode,
          resolvedIp: outcome.resolvedIp,
          canonicalTarget: outcome.canonicalTarget,
          effectiveTtlSeconds: outcome.effectiveTtlSeconds,
          cacheEntries: outcome.entries,
          completed: true,
          diagnosticNote:
            chain === 'cname-to-a'
              ? 'CNAME adds an extra lookup chain when cold, and downstream clients honor the shortest TTL in the chain (60s edge PoP TTL) for agility.'
              : chain === 'nxdomain'
                ? 'Negative caching (RFC 2308) prevents typo loops from hammering Root/Authoritative servers, but also means creating a brand-new DNS record AFTER querying it early can stay cached as NXDOMAIN for its negative TTL!'
                : 'Full cold resolution took 4 network hops (~72 ms); the next request within 300s will resolve in 0 ms from OS Stub Cache!',
        });
      },
    },
  ];

  if (size === 'large-tcp-fallback') {
    steps.push({
      id: 'step-cold-5-tcp53-fallback',
      label: '5. Automatic TCP/53 Fallback → Full Authoritative Answer & Cache Write',
      description:
        'Recursive resolver retries the authoritative server over TCP/53 (3-way handshake + length-prefixed stream), chases any CNAME target, and delivers the complete signed answer to the stub resolver (retrying stub-to-resolver over TCP/53 if truncated).',
      apply: (state) => {
        const tcpHops: Omit<DnsExchangeHop, 'index'>[] = [
          {
            from: 'Recursive Resolver (1.1.1.1)',
            to: 'Authoritative NS (ns1.atlas-cloud.example.com)',
            transport: 'TCP/53',
            querySummary: `TCP/53 retry for ${domain} (1,840B DNSSEC payload)`,
            responseSummary:
              chain === 'cname-to-a'
                ? 'Full signed CNAME edge.atlas-cdn.net RRset delivered over TCP/53'
                : chain === 'nxdomain'
                  ? 'Full signed NSEC3 NXDOMAIN proof + SOA delivered over TCP/53'
                  : 'Full signed A 198.51.100.42 RRset delivered intact over TCP/53',
            flags: `QR=1, AA=1, TC=0, RCODE=${outcome.rcode}`,
            rttMs: 42,
            truncatedTc1: false,
          },
        ];

        if (chain === 'cname-to-a') {
          tcpHops.push({
            from: 'Recursive Resolver (1.1.1.1)',
            to: 'CDN Authoritative NS (ns1.atlas-cdn.net)',
            transport: 'UDP/53',
            querySummary: 'Chase CNAME target: edge.atlas-cdn.net IN A',
            responseSummary: 'AA=1 Answer: A 203.0.113.77 (TTL 60s)',
            flags: 'QR=1, AA=1, RCODE=NOERROR',
            rttMs: 19,
            truncatedTc1: false,
            udpPackets: 2,
          });
        }

        tcpHops.push(
          {
            from: 'Recursive Resolver (1.1.1.1)',
            to: 'OS Stub Resolver',
            transport: 'UDP/53',
            querySummary: `Stub receives 1,840B signed reply for ${domain}`,
            responseSummary:
              'Signed answer exceeds stub EDNS0 UDP limit → Resolver sets TC=1 (Truncated) signaling stub to retry over TCP/53',
            flags: 'QR=1, RA=1, TC=1 (Truncated!)',
            rttMs: 4,
            truncatedTc1: true,
            udpPackets: 1,
          },
          {
            from: 'OS Stub Resolver',
            to: 'Recursive Resolver (1.1.1.1)',
            transport: 'TCP/53',
            querySummary: `Stub retries over TCP/53 for untruncated reply`,
            responseSummary:
              outcome.rcode === 'NXDOMAIN'
                ? `NXDOMAIN + NSEC3 proof cached (${outcome.effectiveTtlSeconds}s)`
                : `Resolved ${outcome.resolvedIp} + RRSIG cached (${outcome.effectiveTtlSeconds}s)`,
            flags: `QR=1, RA=1, TC=0, RCODE=${outcome.rcode}`,
            rttMs: 8,
            truncatedTc1: false,
          },
        );

        return appendHops(state, tcpHops, {
          rcode: outcome.rcode,
          resolvedIp: outcome.resolvedIp,
          canonicalTarget: outcome.canonicalTarget,
          effectiveTtlSeconds: outcome.effectiveTtlSeconds,
          tcpFallbackUsed: true,
          pendingTruncatedRetry: false,
          cacheEntries: outcome.entries,
          completed: true,
          diagnosticNote:
            'TCP/53 fallback succeeded! DNS always pairs fast 1-RTT UDP/53 for small answers with reliable TCP/53 for truncated (>512B/EDNS0) payloads and zone transfers.',
        });
      },
    });
  }

  return steps;
}

export function hasCompletedDnsLookup(rawState: unknown): boolean {
  const state = rawState as DnsResolutionState | undefined;
  return Boolean(state && state.completed && state.cacheEntries.length > 0);
}

export function hasResolvedRoutableIpv4(rawState: unknown): boolean {
  const state = rawState as DnsResolutionState | undefined;
  return Boolean(
    state && state.completed && state.rcode === 'NOERROR' && state.resolvedIp !== null,
  );
}

export function hasCleanDnsTransportDelivery(rawState: unknown): boolean {
  const state = rawState as DnsResolutionState | undefined;
  if (!state || !state.completed || state.pendingTruncatedRetry) return false;
  if (state.responseSize === 'large-tcp-fallback' && state.cacheState !== 'os-cached') {
    return state.tcpFallbackUsed;
  }
  return true;
}

export const dnsResolutionSimulation: SimulationDefinition<DnsResolutionState> = {
  id: 'net-sim-dns-resolution',
  title: 'DNS Recursive Resolution & TTL Cache Simulator',
  description:
    'Trace how stub and recursive resolvers walk the Root → TLD → Authoritative hierarchy, chase CNAME aliases, negatively cache NXDOMAIN, and automatically fall back from UDP/53 to TCP/53 when TC=1 truncation occurs.',
  parameters: [
    {
      key: 'cacheState',
      label: 'Cache Warmth',
      type: 'select',
      default: 'cold-cache',
      options: [
        { label: 'Cold Cache (Full Root → TLD → Authoritative Walk)', value: 'cold-cache' },
        { label: 'OS Stub Cached (0 ms Local Memory Hit)', value: 'os-cached' },
        { label: 'Recursive Resolver Cached (1-Hop Warm Hit)', value: 'resolver-cached' },
      ],
      description: 'Choose whether local OS stub or upstream recursive resolver caches already hold unexpired TTL records.',
    },
    {
      key: 'recordChain',
      label: 'DNS Record Chain',
      type: 'select',
      default: 'direct-a',
      options: [
        { label: 'Direct A Record (api.atlas-cloud.example.com)', value: 'direct-a' },
        { label: 'CNAME Alias → A Record (app.atlas-cloud.example.com)', value: 'cname-to-a' },
        { label: 'Non-Existent Domain — NXDOMAIN (Negative Cache)', value: 'nxdomain' },
      ],
      description: 'Compare a direct A lookup, a multi-zone CNAME alias chain, and an authoritative NXDOMAIN miss.',
    },
    {
      key: 'responseSize',
      label: 'DNS Payload Size & Transport',
      type: 'select',
      default: 'standard-udp',
      options: [
        { label: 'Standard Compact Payload (UDP/53)', value: 'standard-udp' },
        { label: 'Large DNSSEC Payload > Limit (TC=1 → TCP/53 Fallback)', value: 'large-tcp-fallback' },
      ],
      description: 'Test standard 1-RTT UDP/53 delivery versus TC=1 truncation forcing automatic TCP/53 fallback.',
    },
  ],
  createInitialState: (params: SimulationParams): DnsResolutionState => {
    const { cacheState, recordChain, responseSize } = readDnsSimConfig(params);
    const queriedDomain = domainForChain(recordChain);

    return {
      cacheState,
      recordChain,
      responseSize,
      queriedDomain,
      canonicalTarget: null,
      rcode: 'PENDING',
      resolvedIp: null,
      effectiveTtlSeconds: null,
      totalElapsedMs: 0,
      udpPacketsSent: 0,
      tcpFallbackUsed: false,
      pendingTruncatedRetry: false,
      completed: false,
      hops: [],
      cacheEntries: [],
      diagnosticNote: `Application invoked getaddrinfo("${queriedDomain}"). Step forward to trace DNS resolution.`,
    };
  },
  steps: (params: SimulationParams): SimulationStep<DnsResolutionState>[] => {
    const { cacheState, recordChain, responseSize } = readDnsSimConfig(params);
    const domain = domainForChain(recordChain);

    switch (cacheState) {
      case 'os-cached':
        return buildOsCachedSteps(recordChain, domain);
      case 'resolver-cached':
        return buildResolverCachedSteps(recordChain, responseSize, domain);
      case 'cold-cache':
        return buildColdCacheSteps(recordChain, responseSize, domain);
    }
  },
};

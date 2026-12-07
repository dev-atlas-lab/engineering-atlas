import type {
  SimulationDefinition,
  SimulationParams,
  SimulationStep,
} from '../../../engines/simulation/types';

export type CloudProviderView = 'aws-vpc' | 'azure-vnet';

export type CloudTrafficFlow =
  | 'user-https-to-web-app-db'
  | 'private-app-os-updates'
  | 'internet-direct-to-private-db';

export type HopStatus = 'pending' | 'forwarded' | 'allowed' | 'dropped' | 'blocked' | 'warning';

export type FlowOutcome =
  | 'pending'
  | 'delivered'
  | 'dropped-routing'
  | 'blocked-unroutable-private';

export type SecurityPosture = 'pending' | 'secure-least-privilege' | 'overpermissive-db-rule';

export interface SubnetSummary {
  readonly name: string;
  readonly cidr: string;
  readonly tier: 'public-web' | 'private-app' | 'private-db';
  readonly azScope: string;
  readonly reservedIps: number;
  readonly usableHostIps: number;
  readonly defaultRouteTarget: string;
}

export interface RouteEntryView {
  readonly prefix: string;
  readonly nextHop: string;
  readonly prefixLength: number;
  readonly matched: boolean;
}

export interface TraceHop {
  readonly stepNumber: number;
  readonly component: string;
  readonly status: HopStatus;
  readonly detail: string;
}

export interface CloudNetworkTopologyState {
  readonly providerView: CloudProviderView;
  readonly trafficFlow: CloudTrafficFlow;
  readonly igwAttached: boolean;
  readonly natGatewayConfigured: boolean;
  readonly dbSecurityGroupScoped: boolean;
  readonly completedStep: number;
  readonly networkCidr: string;
  readonly azModelSummary: string;
  readonly subnets: readonly SubnetSummary[];
  readonly activeRouteTableName: string;
  readonly evaluatedDestinationIp: string;
  readonly routeEntries: readonly RouteEntryView[];
  readonly selectedNextHop: string | null;
  readonly natTranslationSummary: string | null;
  readonly natUsed: boolean;
  readonly securityControlSummary: string | null;
  readonly securityPosture: SecurityPosture;
  readonly traceHops: readonly TraceHop[];
  readonly finalOutcome: FlowOutcome;
  readonly diagnosticSummary: string;
}

function readProviderView(params: SimulationParams): CloudProviderView {
  return params['providerView'] === 'azure-vnet' ? 'azure-vnet' : 'aws-vpc';
}

function readTrafficFlow(params: SimulationParams): CloudTrafficFlow {
  const raw = params['trafficFlow'];
  if (
    raw === 'user-https-to-web-app-db' ||
    raw === 'private-app-os-updates' ||
    raw === 'internet-direct-to-private-db'
  ) {
    return raw;
  }
  return 'private-app-os-updates';
}

function readBool(params: SimulationParams, key: string, fallback: boolean): boolean {
  const val = params[key];
  return typeof val === 'boolean' ? val : fallback;
}

function buildSubnets(
  providerView: CloudProviderView,
  igwAttached: boolean,
  natGatewayConfigured: boolean,
): readonly SubnetSummary[] {
  if (providerView === 'aws-vpc') {
    return [
      {
        name: 'subnet-public-web-1a',
        cidr: '10.20.1.0/24',
        tier: 'public-web',
        azScope: 'Single AZ (us-east-1a) — requires sibling 10.20.11.0/24 in us-east-1b for Multi-AZ ALB',
        reservedIps: 5,
        usableHostIps: 251,
        defaultRouteTarget: igwAttached ? 'igw-01 (Internet Gateway)' : 'blackhole (no IGW attached)',
      },
      {
        name: 'subnet-private-app-1a',
        cidr: '10.20.2.0/24',
        tier: 'private-app',
        azScope: 'Single AZ (us-east-1a)',
        reservedIps: 5,
        usableHostIps: 251,
        defaultRouteTarget: natGatewayConfigured
          ? igwAttached
            ? 'nat-gw-1a (in 10.20.1.0/24 → igw-01)'
            : 'nat-gw-1a (broken upstream: VPC has no IGW!)'
          : 'none (local 10.20.0.0/16 only)',
      },
      {
        name: 'subnet-private-db-1a',
        cidr: '10.20.3.0/24',
        tier: 'private-db',
        azScope: 'Single AZ (us-east-1a)',
        reservedIps: 5,
        usableHostIps: 251,
        defaultRouteTarget: 'none (isolated local 10.20.0.0/16 only)',
      },
    ];
  }

  return [
    {
      name: 'snet-public-web',
      cidr: '10.20.1.0/24',
      tier: 'public-web',
      azScope: 'Regional (spans Availability Zones 1, 2, and 3 across the Azure region)',
      reservedIps: 5,
      usableHostIps: 251,
      defaultRouteTarget: igwAttached
        ? 'Internet (system route + Public Load Balancer Frontend IP)'
        : 'Disabled (no Public Frontend IP attached; UDR 0.0.0.0/0 → None)',
    },
    {
      name: 'snet-private-app',
      cidr: '10.20.2.0/24',
      tier: 'private-app',
      azScope: 'Regional (spans Availability Zones 1, 2, and 3)',
      reservedIps: 5,
      usableHostIps: 251,
      defaultRouteTarget: natGatewayConfigured
        ? 'Azure NAT Gateway (203.0.113.45 static SNAT egress)'
        : 'None (private subnet with default outbound access disabled)',
    },
    {
      name: 'snet-private-db',
      cidr: '10.20.3.0/24',
      tier: 'private-db',
      azScope: 'Regional (spans Availability Zones 1, 2, and 3)',
      reservedIps: 5,
      usableHostIps: 251,
      defaultRouteTarget: 'UDR 0.0.0.0/0 → None (isolated local VirtualNetwork only)',
    },
  ];
}

function createInitialState(params: SimulationParams): CloudNetworkTopologyState {
  const providerView = readProviderView(params);
  const trafficFlow = readTrafficFlow(params);
  const igwAttached = readBool(params, 'igwAttached', true);
  const natGatewayConfigured = readBool(params, 'natGatewayConfigured', false);
  const dbSecurityGroupScoped = readBool(params, 'dbSecurityGroupScoped', false);

  const evaluatedDestinationIp =
    trafficFlow === 'user-https-to-web-app-db'
      ? '198.51.100.10 (Public Load Balancer VIP → 10.20.2.15 → 10.20.3.25)'
      : trafficFlow === 'private-app-os-updates'
        ? '198.51.100.50:443 (External OS Package Mirror)'
        : '10.20.3.25:5432 (Private Database IP targeted from Internet 203.0.113.99)';

  return {
    providerView,
    trafficFlow,
    igwAttached,
    natGatewayConfigured,
    dbSecurityGroupScoped,
    completedStep: 0,
    networkCidr: '10.20.0.0/16',
    azModelSummary:
      providerView === 'aws-vpc'
        ? 'AWS VPC (10.20.0.0/16): Subnets are bound to a single Availability Zone; Internet Gateway attachment is explicit at the VPC boundary.'
        : 'Azure VNet (10.20.0.0/16): Subnets are regional across Availability Zones 1–3; system routes exist automatically while NAT Gateway provides deterministic SNAT.',
    subnets: [],
    activeRouteTableName: 'Not evaluated yet',
    evaluatedDestinationIp,
    routeEntries: [],
    selectedNextHop: null,
    natTranslationSummary: null,
    natUsed: false,
    securityControlSummary: null,
    securityPosture: 'pending',
    traceHops: [],
    finalOutcome: 'pending',
    diagnosticSummary: 'Step forward to evaluate subnet layout, longest-prefix routing, NAT behavior, and security controls.',
  };
}

function buildSimulationSteps(): SimulationStep<CloudNetworkTopologyState>[] {
  return [
    {
      id: 'step-1-az-and-subnet-allocation',
      label: '1. Address Space, Reserved IPs & AZ Scope',
      description:
        'Carve 10.20.0.0/16 into /24 tier subnets, reserve 5 platform IPs per subnet (.0, .1, .2, .3, .255 → 251 usable IPs), and establish AZ scope.',
      apply: (state) => {
        const subnets = buildSubnets(
          state.providerView,
          state.igwAttached,
          state.natGatewayConfigured,
        );
        const hopDetail =
          state.providerView === 'aws-vpc'
            ? 'Allocated 3 × /24 subnets (251 usable IPs each after 5 AWS-reserved addresses: .0 network, .1 VPC router, .2 Route 53 Resolver, .3 future use, .255 broadcast). Each AWS subnet lives in one AZ (us-east-1a).'
            : 'Allocated 3 × /24 subnets (251 usable IPs each after 5 Azure-reserved addresses: .0 network, .1 default gateway, .2/.3 Azure DNS mapping, .255 broadcast). Each Azure subnet spans Availability Zones 1–3 regionally.';

        return {
          ...state,
          completedStep: 1,
          subnets,
          traceHops: [
            ...state.traceHops,
            {
              stepNumber: 1,
              component: state.providerView === 'aws-vpc' ? 'AWS VPC 10.20.0.0/16' : 'Azure VNet 10.20.0.0/16',
              status: 'forwarded',
              detail: hopDetail,
            },
          ],
          diagnosticSummary:
            'Subnets initialized with 251 usable hosts per /24. Ready to evaluate longest-prefix-match route tables.',
        };
      },
    },
    {
      id: 'step-2-route-table-and-edge-lookup',
      label: '2. Edge Entry & Longest-Prefix Route Lookup',
      description:
        'Evaluate the cloud edge boundary and look up the packet destination in the originating tier’s route table using longest-prefix match.',
      apply: (state) => {
        const isAws = state.providerView === 'aws-vpc';

        if (state.trafficFlow === 'user-https-to-web-app-db') {
          const tableName = isAws ? 'rtb-public-web (10.20.1.0/24)' : 'System Routes — snet-public-web (10.20.1.0/24)';
          const localTarget = isAws ? 'local' : 'VirtualNetwork';
          const defaultTarget = state.igwAttached
            ? isAws
              ? 'igw-01'
              : 'Internet (Public LB Frontend)'
            : 'blackhole / None';

          const routeEntries: readonly RouteEntryView[] = [
            { prefix: '10.20.0.0/16', nextHop: localTarget, prefixLength: 16, matched: state.igwAttached },
            { prefix: '0.0.0.0/0', nextHop: defaultTarget, prefixLength: 0, matched: false },
          ];

          if (!state.igwAttached) {
            return {
              ...state,
              completedStep: 2,
              activeRouteTableName: tableName,
              routeEntries,
              selectedNextHop: null,
              traceHops: [
                ...state.traceHops,
                {
                  stepNumber: 2,
                  component: isAws ? 'VPC Internet Boundary (Missing IGW)' : 'Public Edge (Missing Public Frontend IP)',
                  status: 'dropped',
                  detail: isAws
                    ? 'Client HTTPS SYN to 198.51.100.10:443 fails at the VPC edge because no Internet Gateway (igw-01) is attached to the VPC.'
                    : 'Client HTTPS SYN to 198.51.100.10:443 fails because public ingress is disabled (no Public IP frontend / default route overridden to None).',
                },
              ],
              diagnosticSummary:
                'Inbound HTTPS traffic cannot enter the public web tier without an active internet edge attachment.',
            };
          }

          return {
            ...state,
            completedStep: 2,
            activeRouteTableName: tableName,
            routeEntries,
            selectedNextHop: `${localTarget} (longest prefix /16 beats /0 for internal tier hops)`,
            traceHops: [
              ...state.traceHops,
              {
                stepNumber: 2,
                component: tableName,
                status: 'forwarded',
                detail: isAws
                  ? 'Client HTTPS reaches ALB via igw-01; ALB forwards to App 10.20.2.15 matching 10.20.0.0/16 → local (/16 beats 0.0.0.0/0).'
                  : 'Client HTTPS reaches Azure Public Load Balancer / App Gateway; forwards to App 10.20.2.15 matching 10.20.0.0/16 → VirtualNetwork (/16 beats 0.0.0.0/0).',
              },
            ],
            diagnosticSummary:
              'Edge ingress succeeded and internal /16 longest-prefix route selected for east-west tier forwarding.',
          };
        }

        if (state.trafficFlow === 'private-app-os-updates') {
          const tableName = isAws ? 'rtb-private-app (10.20.2.0/24)' : 'Route Table — snet-private-app (10.20.2.0/24)';
          const localTarget = isAws ? 'local' : 'VirtualNetwork';
          const defaultTarget = state.natGatewayConfigured
            ? isAws
              ? 'nat-gw-1a'
              : 'Azure NAT Gateway'
            : 'None (no 0.0.0.0/0 egress route)';

          const routeEntries: readonly RouteEntryView[] = state.natGatewayConfigured
            ? [
                { prefix: '10.20.0.0/16', nextHop: localTarget, prefixLength: 16, matched: false },
                { prefix: '0.0.0.0/0', nextHop: defaultTarget, prefixLength: 0, matched: true },
              ]
            : [{ prefix: '10.20.0.0/16', nextHop: localTarget, prefixLength: 16, matched: false }];

          if (!state.natGatewayConfigured) {
            return {
              ...state,
              completedStep: 2,
              activeRouteTableName: tableName,
              routeEntries,
              selectedNextHop: null,
              traceHops: [
                ...state.traceHops,
                {
                  stepNumber: 2,
                  component: tableName,
                  status: 'dropped',
                  detail:
                    'Private App VM (10.20.2.15) sends TCP SYN to 198.51.100.50:443. 10.20.0.0/16 does not match and no 0.0.0.0/0 → NAT Gateway route exists — packet dropped!',
                },
              ],
              diagnosticSummary:
                'Outbound update traffic dropped in the private subnet: configure a NAT Gateway for 0.0.0.0/0 egress.',
            };
          }

          return {
            ...state,
            completedStep: 2,
            activeRouteTableName: tableName,
            routeEntries,
            selectedNextHop: defaultTarget,
            traceHops: [
              ...state.traceHops,
              {
                stepNumber: 2,
                component: tableName,
                status: 'forwarded',
                detail: `Destination 198.51.100.50 misses 10.20.0.0/16 and matches 0.0.0.0/0 → ${defaultTarget}.`,
              },
            ],
            diagnosticSummary: `Private subnet route table matched 0.0.0.0/0 and steered packet toward ${defaultTarget}.`,
          };
        }

        // internet-direct-to-private-db
        const tableName = isAws ? 'VPC Edge & rtb-private-db (10.20.3.0/24)' : 'VNet Edge & snet-private-db (10.20.3.0/24)';
        const localTarget = isAws ? 'local' : 'VirtualNetwork';
        const routeEntries: readonly RouteEntryView[] = [
          { prefix: '10.20.0.0/16', nextHop: localTarget, prefixLength: 16, matched: false },
        ];

        return {
          ...state,
          completedStep: 2,
          activeRouteTableName: tableName,
          routeEntries,
          selectedNextHop: null,
          traceHops: [
            ...state.traceHops,
            {
              stepNumber: 2,
              component: 'Cloud Edge (RFC 1918 Isolation)',
              status: 'blocked',
              detail:
                'External host 203.0.113.99 targets private IP 10.20.3.25:5432. RFC 1918 space is non-routable on the public internet and 10.20.3.25 has no public IP or DNAT mapping.',
            },
          ],
          diagnosticSummary:
            'Unsolicited internet packet to 10.20.3.25 cannot enter the private database subnet.',
        };
      },
    },
    {
      id: 'step-3-nat-and-tier-forwarding',
      label: '3. SNAT Translation & Multi-Tier Forwarding',
      description:
        'Process outbound SNAT port allocation (including AWS NAT GW’s upstream IGW dependency vs. Azure’s standalone NAT GW) or internal App-to-DB forwarding.',
      apply: (state) => {
        const isAws = state.providerView === 'aws-vpc';

        if (state.trafficFlow === 'user-https-to-web-app-db') {
          if (!state.igwAttached) {
            return {
              ...state,
              completedStep: 3,
              natTranslationSummary: 'Skipped — request already dropped at public edge.',
              natUsed: false,
              traceHops: [
                ...state.traceHops,
                {
                  stepNumber: 3,
                  component: 'Internal Fabric (10.20.0.0/16)',
                  status: 'dropped',
                  detail: 'No internal Web → App → DB traffic generated because ingress failed at Step 2.',
                },
              ],
            };
          }

          return {
            ...state,
            completedStep: 3,
            natTranslationSummary:
              'No SNAT needed between tiers: Web/LB → App (10.20.2.15:8080) → DB (10.20.3.25:5432) preserves private source IPs across 10.20.0.0/16.',
            natUsed: false,
            traceHops: [
              ...state.traceHops,
              {
                stepNumber: 3,
                component: 'East-West Fabric (App 10.20.2.15 → DB 10.20.3.25)',
                status: 'forwarded',
                detail:
                  'App tier receives request on TCP 8080 and opens backend PostgreSQL connection 10.20.2.15:49152 → 10.20.3.25:5432 over local virtual network routing.',
              },
            ],
            diagnosticSummary:
              'Internal private IPs preserved end-to-end across subnets; inspecting database security rules next.',
          };
        }

        if (state.trafficFlow === 'private-app-os-updates') {
          if (!state.natGatewayConfigured) {
            return {
              ...state,
              completedStep: 3,
              natTranslationSummary: 'No NAT Gateway configured — private source 10.20.2.15 cannot be translated.',
              natUsed: false,
              traceHops: [
                ...state.traceHops,
                {
                  stepNumber: 3,
                  component: 'NAT Layer',
                  status: 'dropped',
                  detail: 'No SNAT gateway exists to rewrite RFC 1918 source IP 10.20.2.15.',
                },
              ],
            };
          }

          // Crucial AWS vs Azure architectural distinction!
          if (isAws && !state.igwAttached) {
            return {
              ...state,
              completedStep: 3,
              natTranslationSummary:
                'AWS NAT Gateway (10.20.1.10) rewrote source to 203.0.113.45:52410, but dropped upstream because the VPC has no Internet Gateway attached!',
              natUsed: false,
              traceHops: [
                ...state.traceHops,
                {
                  stepNumber: 3,
                  component: 'nat-gw-1a (Public Subnet 10.20.1.0/24)',
                  status: 'dropped',
                  detail:
                    'AWS architectural trap: NAT Gateway lives inside a public subnet and relies on 0.0.0.0/0 → igw-01. Because igwAttached is false, NAT Gateway has no path out of the VPC!',
                },
              ],
              diagnosticSummary:
                'AWS NAT Gateway failed upstream because the VPC lacks an attached Internet Gateway.',
            };
          }

          return {
            ...state,
            completedStep: 3,
            natTranslationSummary: isAws
              ? 'SNAT active: 10.20.2.15:44820 → 203.0.113.45:52410 via nat-gw-1a, then forwarded out igw-01.'
              : 'SNAT active: 10.20.2.15:44820 → 203.0.113.45:52410 via Azure NAT Gateway directly to Azure internet edge (independent of public web frontend).',
            natUsed: true,
            traceHops: [
              ...state.traceHops,
              {
                stepNumber: 3,
                component: isAws ? 'AWS NAT Gateway → igw-01' : 'Azure NAT Gateway (203.0.113.45)',
                status: 'forwarded',
                detail: isAws
                  ? 'Rewrote 10.20.2.15:44820 to EIP 203.0.113.45:52410, recorded stateful mapping, and exited via igw-01.'
                  : 'Rewrote 10.20.2.15:44820 to Public IP 203.0.113.45:52410 (64,512 SNAT ports per IP) and exited directly via Azure edge.',
              },
            ],
            diagnosticSummary:
              'Outbound SNAT succeeded while keeping 10.20.2.15 unreachable to unsolicited inbound internet traffic.',
          };
        }

        // internet-direct-to-private-db
        return {
          ...state,
          completedStep: 3,
          natTranslationSummary: state.natGatewayConfigured
            ? 'NAT Gateway (203.0.113.45) rejects unsolicited inbound TCP SYN on 5432: outbound-only SNAT table has no matching conntrack entry.'
            : 'No inbound DNAT or public IP exists for 10.20.3.25.',
          natUsed: false,
          traceHops: [
            ...state.traceHops,
            {
              stepNumber: 3,
              component: 'Outbound-Only NAT / Private Boundary',
              status: 'blocked',
              detail:
                'Even when NAT Gateway is enabled, SNAT is strictly one-way (private-initiated). Unsolicited inbound SYN packets to 203.0.113.45:5432 have no translation state and are dropped.',
            },
          ],
          diagnosticSummary:
            'Verified that enabling a NAT Gateway never exposes private subnets to inbound internet connections.',
        };
      },
    },
    {
      id: 'step-4-security-controls-evaluation',
      label: '4. Security Groups, NSGs & Defense-in-Depth Audit',
      description:
        'Evaluate stateful Security Groups / NSGs (and stateless AWS NACLs) and audit whether database rules enforce least privilege.',
      apply: (state) => {
        const isAws = state.providerView === 'aws-vpc';
        const posture: SecurityPosture = state.dbSecurityGroupScoped
          ? 'secure-least-privilege'
          : 'overpermissive-db-rule';

        const controlName = isAws
          ? 'AWS Security Groups (sg-alb, sg-app, sg-db) + Subnet NACLs'
          : 'Azure Network Security Groups (nsg-web, nsg-app, nsg-db)';

        if (state.trafficFlow === 'user-https-to-web-app-db') {
          if (!state.igwAttached) {
            return {
              ...state,
              completedStep: 4,
              securityPosture: posture,
              securityControlSummary: `${controlName}: Not reached by live packet (dropped at edge), but DB rule audit is ${
                state.dbSecurityGroupScoped
                  ? 'least-privilege (TCP 5432 from App tier only).'
                  : 'OVERPERMISSIVE (TCP 5432 open to 0.0.0.0/0 — lateral movement risk!).'
              }`,
              traceHops: [
                ...state.traceHops,
                {
                  stepNumber: 4,
                  component: controlName,
                  status: state.dbSecurityGroupScoped ? 'dropped' : 'warning',
                  detail: state.dbSecurityGroupScoped
                    ? 'DB security rule is properly scoped to App tier, though ingress remains offline.'
                    : 'Audit warning: DB rule currently allows TCP 5432 from 0.0.0.0/0 instead of scoping to the App tier!',
                },
              ],
            };
          }

          return {
            ...state,
            completedStep: 4,
            securityPosture: posture,
            securityControlSummary: state.dbSecurityGroupScoped
              ? `${controlName}: Inbound 443 allowed on Web/LB; App allows 8080 from Web/LB; DB allows 5432 EXCLUSIVELY from ${
                  isAws ? 'sg-app' : 'asg-private-app (10.20.2.0/24)'
                }. Stateful return traffic permitted automatically.`
              : `${controlName}: Traffic allowed, BUT AUDIT WARNING — DB rule allows TCP 5432 from 0.0.0.0/0! A compromised web server in 10.20.1.0/24 could bypass the App tier and query the DB directly.`,
            traceHops: [
              ...state.traceHops,
              {
                stepNumber: 4,
                component: controlName,
                status: state.dbSecurityGroupScoped ? 'allowed' : 'warning',
                detail: state.dbSecurityGroupScoped
                  ? isAws
                    ? 'sg-db matched source security group sg-app on TCP 5432 (and stateless NACL allowed ephemeral ports 1024–65535).'
                    : 'nsg-db matched source 10.20.2.0/24 (asg-app) on TCP 5432; stateful flow record created for return packets.'
                  : 'Packet permitted on TCP 5432, but rule source is 0.0.0.0/0 — violates least-privilege tier segmentation!',
              },
            ],
            diagnosticSummary: state.dbSecurityGroupScoped
              ? 'Stateful security controls verified least-privilege Web → App → DB segmentation.'
              : 'Traffic reached DB, but overpermissive DB firewall rules expose 5432 to every subnet!',
          };
        }

        if (state.trafficFlow === 'private-app-os-updates') {
          const deliveredSoFar =
            state.natGatewayConfigured && (!isAws || state.igwAttached);
          return {
            ...state,
            completedStep: 4,
            securityPosture: posture,
            securityControlSummary: `${controlName}: App outbound HTTPS (443) allowed; stateful connection tracking permits return SYN-ACK packets without any inbound allow rule. DB rule audit: ${
              state.dbSecurityGroupScoped ? 'scoped to App tier.' : 'OVERPERMISSIVE (5432 open to 0.0.0.0/0).'
            }`,
            traceHops: [
              ...state.traceHops,
              {
                stepNumber: 4,
                component: controlName,
                status: deliveredSoFar
                  ? state.dbSecurityGroupScoped
                    ? 'allowed'
                    : 'warning'
                  : 'dropped',
                detail: deliveredSoFar
                  ? isAws
                    ? 'sg-app allows outbound 443 and stateful conntrack permits return packets; public/private NACLs permit ephemeral return ports.'
                    : 'nsg-app default AllowInternetOutBound permits TCP 443 and stateful session tracking permits return packets.'
                  : 'Security group permits outbound 443, but routing/NAT layer already dropped the packet (routing and filtering are independent checks!).',
              },
            ],
          };
        }

        // internet-direct-to-private-db
        return {
          ...state,
          completedStep: 4,
          securityPosture: posture,
          securityControlSummary: state.dbSecurityGroupScoped
            ? `${controlName}: Defense-in-depth intact — even if a route misconfiguration ever exposed 10.20.3.0/24, DB firewall denies all sources except the App tier.`
            : `${controlName}: AUDIT FAILURE — DB rule permits 0.0.0.0/0 on 5432! Only private routing prevented a breach; a single accidental public IP or route change would expose the database globally.`,
          traceHops: [
            ...state.traceHops,
            {
              stepNumber: 4,
              component: controlName,
              status: state.dbSecurityGroupScoped ? 'blocked' : 'warning',
              detail: state.dbSecurityGroupScoped
                ? 'Defense-in-depth confirmed: both private routing AND scoped DB security rules block external access.'
                : 'Fragile isolation warning: private routing blocked the packet, but DB security rules are wide open (0.0.0.0/0)!',
            },
          ],
        };
      },
    },
    {
      id: 'step-5-end-to-end-verdict',
      label: '5. End-to-End Reachability & Architecture Verdict',
      description:
        'Verify round-trip return path symmetry, final packet delivery or isolation outcome, and overall reference architecture compliance.',
      apply: (state) => {
        const isAws = state.providerView === 'aws-vpc';

        if (state.trafficFlow === 'user-https-to-web-app-db') {
          const delivered = state.igwAttached;
          const outcome: FlowOutcome = delivered ? 'delivered' : 'dropped-routing';
          const summary = delivered
            ? state.dbSecurityGroupScoped
              ? 'DELIVERED (Secure 3-Tier Architecture): HTTPS terminated on public LB, routed locally to private App, and queried isolated DB with scoped least-privilege rules.'
              : 'DELIVERED WITH SECURITY WARNING: 3-tier flow succeeded, but DB security rules must be scoped to the App tier (enable dbSecurityGroupScoped).'
            : isAws
              ? 'DROPPED AT EDGE: Attach an Internet Gateway (igwAttached = true) so public web/ALB traffic can enter the AWS VPC.'
              : 'DROPPED AT EDGE: Enable public ingress frontend (igwAttached = true) so external HTTPS clients can reach the Azure public tier.';

          return {
            ...state,
            completedStep: 5,
            finalOutcome: outcome,
            diagnosticSummary: summary,
            traceHops: [
              ...state.traceHops,
              {
                stepNumber: 5,
                component: 'End-to-End Verdict',
                status: delivered
                  ? state.dbSecurityGroupScoped
                    ? 'allowed'
                    : 'warning'
                  : 'dropped',
                detail: summary,
              },
            ],
          };
        }

        if (state.trafficFlow === 'private-app-os-updates') {
          const delivered = state.natGatewayConfigured && (!isAws || state.igwAttached);
          const outcome: FlowOutcome = delivered ? 'delivered' : 'dropped-routing';
          const summary = delivered
            ? isAws
              ? 'DELIVERED VIA NAT GATEWAY: Private App (10.20.2.15) downloaded HTTPS updates through nat-gw-1a → igw-01 while remaining unreachable from the internet.'
              : 'DELIVERED VIA AZURE NAT GATEWAY: Private App (10.20.2.15) downloaded HTTPS updates via static SNAT IP 203.0.113.45 (even if public web ingress is disabled).'
            : !state.natGatewayConfigured
              ? 'DROPPED (No Private Egress): Enable natGatewayConfigured so 10.20.2.0/24 has a 0.0.0.0/0 → NAT Gateway route.'
              : 'DROPPED AT AWS VPC EDGE: nat-gw-1a translated the packet, but AWS VPC requires igwAttached = true for NAT Gateway upstream internet access!';

          return {
            ...state,
            completedStep: 5,
            finalOutcome: outcome,
            diagnosticSummary: summary,
            traceHops: [
              ...state.traceHops,
              {
                stepNumber: 5,
                component: 'End-to-End Verdict',
                status: delivered ? 'allowed' : 'dropped',
                detail: summary,
              },
            ],
          };
        }

        // internet-direct-to-private-db
        const summary = state.dbSecurityGroupScoped
          ? 'BLOCKED (Defense-in-Depth Verified): External attacker cannot route to private DB 10.20.3.25, SNAT rejects unsolicited inbound packets, and DB firewall rules only trust the App tier.'
          : 'BLOCKED BY ROUTING ONLY (Warning): External packet could not route to 10.20.3.25, but enable dbSecurityGroupScoped so private addressing is backed by least-privilege firewall rules!';

        return {
          ...state,
          completedStep: 5,
          finalOutcome: 'blocked-unroutable-private',
          diagnosticSummary: summary,
          traceHops: [
            ...state.traceHops,
            {
              stepNumber: 5,
              component: 'End-to-End Verdict',
              status: state.dbSecurityGroupScoped ? 'blocked' : 'warning',
              detail: summary,
            },
          ],
        };
      },
    },
  ];
}

export function hasValidPrivateOutboundTopology(state: unknown): boolean {
  const s = state as CloudNetworkTopologyState | undefined;
  if (!s || s.completedStep < 5) return false;
  if (!s.natGatewayConfigured) return false;
  if (s.providerView === 'aws-vpc' && !s.igwAttached) return false;
  return true;
}

export function hasScopedDatabaseSecurity(state: unknown): boolean {
  const s = state as CloudNetworkTopologyState | undefined;
  if (!s || s.completedStep < 5) return false;
  return s.dbSecurityGroupScoped && s.securityPosture === 'secure-least-privilege';
}

export function hasVerifiedExpectedFlowOutcome(state: unknown): boolean {
  const s = state as CloudNetworkTopologyState | undefined;
  if (!s || s.completedStep < 5) return false;
  if (s.trafficFlow === 'user-https-to-web-app-db') {
    return s.finalOutcome === 'delivered';
  }
  if (s.trafficFlow === 'private-app-os-updates') {
    return s.finalOutcome === 'delivered' && s.natUsed;
  }
  return s.finalOutcome === 'blocked-unroutable-private';
}

export const cloudNetworkTopologySimulation: SimulationDefinition<CloudNetworkTopologyState> = {
  id: 'net-sim-cloud-network-topology',
  title: 'Cloud VNet vs. VPC Topology & Reachability Explorer',
  description:
    'Compare AWS VPC (single-AZ subnets, explicit Internet Gateway) and Azure VNet (regional multi-AZ subnets, standalone NAT Gateway), then trace 3-tier ingress, private outbound NAT egress, and direct database isolation.',
  parameters: [
    {
      key: 'providerView',
      label: 'Cloud Provider Model',
      type: 'select',
      default: 'aws-vpc',
      options: [
        { label: 'AWS VPC (AZ-scoped subnets + explicit IGW)', value: 'aws-vpc' },
        { label: 'Azure VNet (Regional multi-AZ subnets + system routes)', value: 'azure-vnet' },
      ],
      description: 'Switch between AWS VPC and Azure VNet architectural semantics.',
    },
    {
      key: 'trafficFlow',
      label: 'Traffic Scenario',
      type: 'select',
      default: 'private-app-os-updates',
      options: [
        {
          label: 'Private App → Internet OS Updates (Outbound HTTPS 443)',
          value: 'private-app-os-updates',
        },
        {
          label: 'External User → Public LB → Private App → Private DB',
          value: 'user-https-to-web-app-db',
        },
        {
          label: 'External Attacker → Private DB 10.20.3.25:5432 (Direct)',
          value: 'internet-direct-to-private-db',
        },
      ],
      description: 'Choose which packet path to trace across the virtual network.',
    },
    {
      key: 'igwAttached',
      label: 'Internet Edge / IGW Attached',
      type: 'boolean',
      default: true,
      description:
        'AWS: Attach igw-01 to VPC. Azure: Expose Public Frontend IP on the public web tier.',
    },
    {
      key: 'natGatewayConfigured',
      label: 'NAT Gateway Configured on Private App Subnet',
      type: 'boolean',
      default: false,
      description:
        'Route 0.0.0.0/0 from 10.20.2.0/24 through an outbound-only NAT Gateway.',
    },
    {
      key: 'dbSecurityGroupScoped',
      label: 'Scope DB Security Rule to App Tier Only',
      type: 'boolean',
      default: false,
      description:
        'Restrict TCP 5432 inbound on the DB tier strictly to the Private App tier instead of 0.0.0.0/0.',
    },
  ],
  createInitialState,
  steps: () => buildSimulationSteps(),
};

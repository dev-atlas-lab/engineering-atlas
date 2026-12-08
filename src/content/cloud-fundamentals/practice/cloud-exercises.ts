import type { PracticeExercise } from '../../../engines/practice/types';

// Cloud Fundamentals Phase 1 Practice Engine pilot exercises (10 deterministic drills).
// Covers all 7 previously lab-less Cloud concepts plus IAM, Object Storage, and Disaster Recovery.
// Loaded lazily via src/content/practice-loaders.ts — never imported eagerly (ADR-007 / ADR-010).

export const cloudPracticeExercises: Record<string, PracticeExercise> = {
  'cloud-practice-matching-service-models': {
    id: 'cloud-practice-matching-service-models',
    type: 'matching',
    title: 'Classify Azure and AWS Services by Abstraction Model',
    instructions:
      'Match each concrete cloud service or workload deployment pattern to the operational abstraction layer that accurately reflects who manages OS patching, runtime, and scaling.',
    difficulty: 'beginner',
    learningObjective:
      'Distinguish IaaS, Managed PaaS Databases, Serverless Containers, Serverless Functions (FaaS), and SaaS across Azure and AWS',
    prompts: [
      {
        id: 'iaas-vm',
        label: 'Azure Virtual Machines / Amazon EC2 instances requiring customer OS kernel patching',
      },
      {
        id: 'paas-managed-db',
        label: 'Azure SQL Managed Instance / Amazon RDS (or DynamoDB / Cosmos DB managed data stores)',
      },
      {
        id: 'serverless-faas',
        label: 'Azure Functions (Consumption) / AWS Lambda scaling per event invocation',
      },
      {
        id: 'serverless-containers',
        label: 'Azure Container Apps / AWS Fargate running containers with zero worker-VM management',
      },
      {
        id: 'saas-turnkey',
        label: 'Microsoft 365 / Salesforce delivered as turnkey multi-tenant end-user software',
      },
    ],
    targets: [
      { id: 'model-serverless-containers', label: 'Serverless Containers (Container PaaS)' },
      { id: 'model-saas', label: 'Software as a Service (SaaS)' },
      { id: 'model-iaas', label: 'Infrastructure as a Service (IaaS)' },
      { id: 'model-paas-db', label: 'Managed PaaS / Serverless Data Service' },
      { id: 'model-faas', label: 'Function as a Service (FaaS / Event-Driven Serverless)' },
    ],
    expectedPairs: {
      'iaas-vm': 'model-iaas',
      'paas-managed-db': 'model-paas-db',
      'serverless-faas': 'model-faas',
      'serverless-containers': 'model-serverless-containers',
      'saas-turnkey': 'model-saas',
    },
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Ask whether you SSH/RDP into the guest OS (IaaS), hand the cloud engine your schema/data (Managed PaaS database), deploy OCI images without node VMs (Serverless Containers), or supply event handlers alone (FaaS).',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Managed databases such as Azure SQL MI, Amazon RDS, Cosmos DB, and DynamoDB are PaaS/Serverless cloud data services rather than SaaS productivity applications.',
      },
    ],
    explanation:
      'Virtual Machines / EC2 expose the guest OS and belong to IaaS. Managed databases (RDS, Azure SQL MI, DynamoDB, Cosmos DB) belong to Managed PaaS / Serverless Data Services because you still own schema, queries, and IAM rather than buying turnkey end-user software (SaaS). Azure Container Apps and AWS Fargate run OCI containers without VM host patching, while Azure Functions and AWS Lambda execute event-driven functions (FaaS).',
  },

  'cloud-practice-scenario-deployment-model': {
    id: 'cloud-practice-scenario-deployment-model',
    type: 'scenario-decision',
    title: 'Select a Hybrid Governance and Edge Deployment Architecture',
    instructions:
      'Review the enterprise manufacturing constraints below and select the deployment architecture that satisfies every technical and lifecycle requirement.',
    difficulty: 'intermediate',
    learningObjective:
      'Select modern hybrid control planes (Azure Arc) and supported edge platforms (Azure Local / AWS Outposts) over retired legacy appliances',
    scenario:
      'A global manufacturer operates existing Dell and HPE virtualization servers across 14 regional plants that must remain operational on existing hardware for unified RBAC, patching, and policy compliance. Simultaneously, two automated assembly plants require local single-digit millisecond inference and autonomous operation during intermittent WAN drops without relying on retired cloud migration hardware.',
    constraints: [
      'Existing Dell and HPE servers across all 14 sites must be centrally governed from the cloud control plane without buying proprietary racks for every plant.',
      'The two assembly plants require local edge compute resilient to temporary internet disconnects with active, vendor-supported product families.',
      'Solutions relying on retired hardware families (such as AWS Snowcone) or commercial discontinued appliances must be excluded.',
    ],
    options: [
      {
        id: 'pure-public-cloud',
        label: 'Migrate all 14 plants exclusively into a distant public cloud region over HTTPS',
        summary: 'Decommission on-premises servers and stream robotic sensor loops round-trip to a regional cloud.',
        correct: false,
        reasoning:
          'Violates both the single-digit millisecond local latency requirement and resilience during temporary WAN disconnects, and ignores the requirement to keep existing servers across the 14 plants.',
      },
      {
        id: 'azure-arc-and-azure-local',
        label: 'Use Azure Arc to govern existing Dell/HPE fleets and Azure Local for disconnected factory edge sites',
        summary:
          'Install Azure Arc agents on existing servers for unified Azure Policy/RBAC governance, and deploy Azure Local on validated factory edge nodes.',
        correct: true,
        reasoning:
          'Azure Arc extends centralized control, tagging, Azure Policy, and Defender governance onto existing heterogeneous hardware, while Azure Local (formerly Azure Stack HCI) is Microsoft’s supported hyperconverged platform for low-latency local and disconnected edge workloads.',
      },
      {
        id: 'aws-snowcone-fleet',
        label: 'Deploy AWS Snowcone devices across the plants as long-term production compute clusters',
        summary: 'Run core manufacturing automation permanently on portable Snowcone edge units.',
        correct: false,
        reasoning:
          'AWS Snowcone was retired on November 12, 2024 (end of support November 12, 2025) and is unsuitable for modern long-term production infrastructure; AWS Outposts or AWS DataSync / Data Transfer Terminal replace Snow family migration/edge roles.',
      },
      {
        id: 'outposts-all-14-sites',
        label: 'Mandate full 42U AWS Outposts racks across all 14 plants to replace Dell/HPE hardware',
        summary: 'Rip out existing plant virtualization servers everywhere and lease proprietary cloud racks.',
        correct: false,
        reasoning:
          'Directly violates the constraint that existing Dell/HPE hardware across the 14 sites must be governed without purchasing proprietary racks at every facility.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Distinguish a hybrid management control plane that projects existing hardware into cloud governance (Azure Arc / AWS Systems Manager) from dedicated on-premises hardware platforms.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Watch hardware lifecycle currency: Azure Stack HCI was renamed Azure Local, whereas AWS Snowcone is retired.',
      },
    ],
    explanation:
      'Hybrid cloud engineering separates governance projection from physical hardware replacement. Azure Arc governs existing on-premises Linux/Windows servers and Kubernetes clusters uniformly without hardware replacement, while Azure Local (formerly Azure Stack HCI) provides actively supported local hyperconverged compute for low-latency or intermittently connected plants — avoiding legacy retired AWS Snowcone devices.',
  },

  'cloud-practice-choice-edge-vs-az': {
    id: 'cloud-practice-choice-edge-vs-az',
    type: 'choice',
    title: 'Separate Edge Locations (PoPs) from Availability Zones',
    instructions:
      'Select every statement that accurately differentiates CDN Edge Locations / Points of Presence (PoPs) from Regional Availability Zones (AZs).',
    difficulty: 'intermediate',
    learningObjective:
      'Distinguish global edge caching and TLS termination from zonal fault-domain isolation for stateful compute and databases',
    selectionMode: 'multiple',
    allowPartialCredit: true,
    options: [
      {
        id: 'edge-caches-tls',
        label: 'Edge locations accelerate static HTTP assets and terminate TLS close to end users (e.g., CloudFront and Azure Front Door) to avoid full-distance origin round trips.',
        correct: true,
        explanation:
          'Terminating TLS at a nearby edge PoP avoids multiple transcontinental RTTs during handshakes and serves cacheable responses directly from local PoP memory/NVMe.',
      },
      {
        id: 'az-independent-fault-domains',
        label: 'Availability Zones are physically separate datacenter facilities inside one cloud Region with independent power, cooling, and network feeds designed to host stateful compute and multi-AZ databases.',
        correct: true,
        explanation:
          'Unlike lightweight caching PoPs, AZs provide high-bandwidth, ultra-low-latency fiber links within a Region so synchronous replication and multi-AZ VM/database clusters survive facility failures.',
      },
      {
        id: 'private-cache-control-isolation',
        label: 'Responses marked `Cache-Control: private` must not be stored in shared CDN edge caches so personalized user data cannot leak across callers.',
        correct: true,
        explanation:
          'Shared edge PoP caches serve many subscribers; `Cache-Control: private` restricts caching to the end-user’s browser/client and forces requests back to the origin.',
      },
      {
        id: 'primary-oltp-at-edge',
        label: 'Deploying your primary relational OLTP write database exclusively on CDN Edge PoPs eliminates multi-AZ setup because edge PoPs store authoritative system-of-record tables.',
        correct: false,
        explanation:
          'CDN edge PoPs handle caching, routing, TLS termination, WAF inspection, and lightweight edge scripts — authoritative primary databases belong inside regional Availability Zones.',
      },
      {
        id: 'edge-replaces-region-dr',
        label: 'Having 100+ global edge PoPs means your backend API instances inside a single AZ automatically survive a regional datacenter blackout.',
        correct: false,
        explanation:
          'Edge PoPs still forward dynamic misses and API writes back to your regional origin infrastructure; a single-AZ origin remains a single point of failure without Multi-AZ or multi-region architecture.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Ask where stateful systems of record and synchronous replicas run (inside AZs within a Region) vs. where HTTP caching, DNS answering, and TLS termination sit closest to users (Edge PoPs).',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Three statements are true: CDN PoPs speed up caching/TLS, AZs provide isolated power/cooling inside a region for core workloads, and shared edge caches must respect `Cache-Control: private`.',
      },
    ],
    explanation:
      'Regions contain physically isolated Availability Zones engineered for core compute, private VPC/VNet routing, and low-latency database replication. Global Edge Locations (PoPs) sit inside major metro areas worldwide to terminate TLS, run WAF inspection, answer global DNS, and serve cached HTTP content — they accelerate delivery but never substitute for Multi-AZ or Multi-Region origin resilience.',
  },

  'cloud-practice-debugging-serverless-timeout': {
    id: 'cloud-practice-debugging-serverless-timeout',
    type: 'debugging',
    title: 'Debug Serverless Queue Timeout Storms and Duplicate Orders',
    instructions:
      'An event-driven `order-processor` function drains an async message queue, yet customers are being double-billed during traffic spikes while CloudWatch/Monitor logs show repeated 3-second timeouts. Diagnose the root cause from the telemetry snapshot and harden the function configuration JSON.',
    difficulty: 'advanced',
    learningObjective:
      'Diagnose serverless cold-start + timeout + queue redelivery amplification loops and apply memory/timeout/concurrency/DLQ/idempotency controls',
    artifact: {
      language: 'text',
      caption: 'Serverless Execution Telemetry & Queue Snapshot (order-processor)',
      code: `Trigger Source:     Queue (visibilityTimeout = 30s, maxReceiveCount = unlimited)
Observed Cold Start: 2.1s (runtime + SDK client init at 128 MB memory / minimal vCPU fraction)
Downstream Payment:  p95 = 1.8s, p99 = 4.2s
Configured Function: timeoutSeconds = 3, memoryMb = 128, reservedConcurrency = null (unreserved — unbounded burst)
Outcome Trace:
  00:00.000Z  Invocation #1 (cold) starts -> SDK init 2.1s -> calls chargeCard (succeeds at +3.4s)
  00:03.000Z  Runtime KILLS invocation #1 at timeoutSeconds=3s BEFORE handler deletes message!
  00:30.000Z  Queue visibility expires -> re-delivers SAME message -> Invocation #2 charges card AGAIN`,
    },
    diagnosisPrompt:
      'Why does this serverless architecture cause both execution failures and duplicate customer charges?',
    diagnosisOptions: [
      {
        id: 'timeout-too-short-plus-no-idempotency-dlq',
        label: 'Tiny memory (128 MB) slows cold start to 2.1s, the 3s timeout kills execution before downstream calls finish, and infinite queue retries without an idempotency key or DLQ repeatedly re-charge the card.',
        correct: true,
        explanation:
          'At 128 MB, CPU share is throttled so SDK initialization consumes 2.1s of a 3s timeout budget. Killing the handler leaves the queue message unacknowledged so it redelivers every 30s forever without idempotency protection or a dead-letter queue.',
      },
      {
        id: 'serverless-never-scales-past-one',
        label: 'Serverless functions only execute one message per hour globally unless moved onto Virtual Machines.',
        correct: false,
        explanation:
          'Event-driven functions scale concurrently out of the box; here unbounded concurrency can actually overwhelm downstream payment gateways unless capped safely.',
      },
      {
        id: 'queue-encrypts-payload-on-retry',
        label: 'Message queues intentionally scramble the JSON body after the first delivery attempt, preventing handlers from reading order IDs.',
        correct: false,
        explanation:
          'The queue redelivers the original message identically after visibility timeout expiration because the timed-out function never acknowledged/deleted it.',
      },
    ],
    fix: {
      kind: 'json-config',
      starterCode: `{
  "functionName": "order-processor",
  "memoryMb": 128,
  "timeoutSeconds": 3,
  "reservedConcurrency": null,
  "deadLetterQueueEnabled": false,
  "idempotencyKeyRequired": false
}`,
      rules: [
        {
          id: 'fn-name',
          path: 'functionName',
          operator: 'equals',
          expected: 'order-processor',
          message: 'Keep `functionName` set to `"order-processor"`.',
        },
        {
          id: 'fn-memory',
          path: 'memoryMb',
          operator: 'number-min',
          expected: 512,
          message: 'Increase `memoryMb` to at least `512` MB so vCPU allocation speeds up cold-start initialization.',
        },
        {
          id: 'fn-timeout',
          path: 'timeoutSeconds',
          operator: 'number-min',
          expected: 15,
          message: 'Raise `timeoutSeconds` to at least `15` (and no higher than queue visibility timeout) so cold start + downstream p99 complete safely.',
        },
        {
          id: 'fn-timeout-max',
          path: 'timeoutSeconds',
          operator: 'number-max',
          expected: 30,
          message: 'Keep `timeoutSeconds` <= `30` so function timeout never exceeds the 30s queue visibility timeout.',
        },
        {
          id: 'fn-concurrency',
          path: 'reservedConcurrency',
          operator: 'number-min',
          expected: 1,
          message: 'Set a positive `reservedConcurrency` ceiling (`>= 1`) to protect downstream dependencies from unbounded burst overload.',
        },
        {
          id: 'fn-dlq',
          path: 'deadLetterQueueEnabled',
          operator: 'equals',
          expected: true,
          message: 'Set `deadLetterQueueEnabled` to `true` so poison messages stop retrying infinitely.',
        },
        {
          id: 'fn-idempotency',
          path: 'idempotencyKeyRequired',
          operator: 'equals',
          expected: true,
          message: 'Set `idempotencyKeyRequired` to `true` so at-least-once queue retries cannot double-charge customers.',
        },
      ],
    },
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Compare the sum of cold start (`2.1s`) + downstream `p99` (`4.2s`) against `timeoutSeconds = 3` and queue `visibilityTimeout = 30`.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Raise `memoryMb` (>= 512), set `timeoutSeconds` between `15` and `30`, set a positive `reservedConcurrency`, and enable both `deadLetterQueueEnabled: true` and `idempotencyKeyRequired: true`.',
      },
    ],
    explanation:
      'In serverless architectures, memory controls proportional CPU allocation, so starving a function at 128 MB inflates cold starts. Setting function timeout safely above p99 (15–25s) while staying below queue visibility timeout (30s) avoids premature termination, capping reserved concurrency prevents overwhelming downstream databases/APIs, a DLQ bounds poison retries, and an idempotency key guarantees at-least-once queue delivery stays safe.',
  },

  'cloud-practice-fill-blank-block-iops': {
    id: 'cloud-practice-fill-blank-block-iops',
    type: 'fill-blank',
    title: 'Calculate Cloud Block Storage Throughput and Provisioning Limits',
    instructions:
      'Using the cloud block storage relationship `throughput = IOPS × I/O size`, calculate the expected throughput in MB/s and complete the AWS EBS / Azure Managed Disks architectural constraints below.',
    difficulty: 'intermediate',
    learningObjective:
      'Compute IOPS-to-throughput relationships and recall baseline AWS gp3, incremental snapshot, and zonal attachment properties',
    language: 'text',
    template: `1. A workload generating 3,000 IOPS at 16 KB (16,000 bytes) per I/O sustains {{throughputMbs}} MB/s (enter integer).
2. AWS gp3 baseline includes {{gp3BaselineIops}} IOPS and 125 MB/s regardless of volume size.
3. Cloud block volume snapshots are {{snapshotBehavior}} after the initial full capture (each subsequent snapshot saves only changed blocks).
4. A standard Amazon EBS volume can only attach to EC2 instances inside the same {{attachmentScope}}.`,
    blanks: [
      {
        id: 'throughputMbs',
        label: 'Throughput in MB/s (integer)',
        placeholder: 'integer MB/s',
        acceptedValues: ['48'],
        caseSensitive: false,
      },
      {
        id: 'gp3BaselineIops',
        label: 'AWS gp3 included baseline IOPS',
        placeholder: 'integer IOPS',
        acceptedValues: ['3000', '3,000'],
      },
      {
        id: 'snapshotBehavior',
        label: 'How subsequent block snapshots store changes',
        placeholder: 'snapshot type',
        acceptedValues: ['incremental'],
        caseSensitive: false,
      },
      {
        id: 'attachmentScope',
        label: 'Fault-domain scope to which a standard EBS volume attaches',
        placeholder: 'fault-domain scope',
        acceptedValues: ['Availability Zone', 'AZ', 'single AZ', 'single availability zone'],
        caseSensitive: false,
        collapseWhitespace: true,
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Multiply IOPS by per-operation payload size: `3,000 IOPS × 16 KB = 48,000 KB/s`, then divide by `1,000` (`1 MB = 1,000 KB`).',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Check AWS `gp3` baseline provisioning, how deltas are persisted after the initial full snapshot, and the fault-domain scope that constrains standard EBS attachment (unlike Azure ZRS disks).',
      },
    ],
    explanation:
      'Block throughput scales linearly with IOPS times block size (`3,000 × 16 KB = 48,000 KB/s = 48 MB/s`), and effective disk speed is always capped by the lower of the volume ceiling and the attached VM’s disk-bandwidth ceiling. AWS `gp3` (`3,000` baseline IOPS / `125 MB/s`) and Azure Premium SSD v2 / Ultra Disk decouple performance from capacity, snapshots persist `incremental` block deltas in durable object storage, and standard EBS volumes remain scoped to a single `Availability Zone`.',
  },

  'cloud-practice-json-alb-routing-rules': {
    id: 'cloud-practice-json-alb-routing-rules',
    type: 'json-config',
    title: 'Fix Layer 7 Application Load Balancer Listener Rule Shadowing',
    instructions:
      'A Layer 7 Application Load Balancer / Application Gateway terminates HTTP instead of HTTPS and puts a wildcard rule (`/*`) at priority `10`, shadowing the specific `/api/*` rule below it! Harden the JSON routing config so: (1) `listener.protocol` is `"HTTPS"` on port `443` with `tlsTermination: true`, (2) `rules[0]` routes `/api/*` to `"api-backend-pool"` at priority `10` (evaluated FIRST), and (3) `rules[1]` handles catch-all `/*` to `"web-backend-pool"` at priority `20` with `healthProbe.path` set to `"/healthz"`.',
    difficulty: 'intermediate',
    learningObjective:
      'Configure HTTPS TLS termination and specificity-first priority ordering on Layer 7 load balancer routing rules',
    starterJson: `{
  "listener": {
    "protocol": "HTTP",
    "port": 80,
    "tlsTermination": false,
    "forwardClientIpHeader": "X-Forwarded-For"
  },
  "rules": [
    {
      "name": "catch-all-web",
      "priority": 10,
      "pathPattern": "/*",
      "backendPool": "web-backend-pool"
    },
    {
      "name": "api-routes",
      "priority": 20,
      "pathPattern": "/api/*",
      "backendPool": "api-backend-pool"
    }
  ],
  "healthProbe": {
    "protocol": "HTTP",
    "path": "/"
  }
}`,
    rules: [
      {
        id: 'alb-protocol',
        path: 'listener.protocol',
        operator: 'equals',
        expected: 'HTTPS',
        message: 'Set `listener.protocol` to `"HTTPS"` to terminate encrypted client connections.',
      },
      {
        id: 'alb-port',
        path: 'listener.port',
        operator: 'equals',
        expected: 443,
        message: 'Set `listener.port` to numeric `443`.',
      },
      {
        id: 'alb-tls',
        path: 'listener.tlsTermination',
        operator: 'equals',
        expected: true,
        message: 'Set `listener.tlsTermination` to `true` so the Layer 7 proxy can inspect URL paths.',
      },
      {
        id: 'alb-xff',
        path: 'listener.forwardClientIpHeader',
        operator: 'equals',
        expected: 'X-Forwarded-For',
        message: 'Preserve `listener.forwardClientIpHeader` as `"X-Forwarded-For"` so backends retain client IPs.',
      },
      {
        id: 'alb-rule0-path',
        path: 'rules[0].pathPattern',
        operator: 'equals',
        expected: '/api/*',
        message: 'Place the specific `"/api/*"` rule first at `rules[0].pathPattern` so it is not shadowed.',
      },
      {
        id: 'alb-rule0-pool',
        path: 'rules[0].backendPool',
        operator: 'equals',
        expected: 'api-backend-pool',
        message: 'Point `rules[0].backendPool` (`"/api/*"`) to `"api-backend-pool"`.',
      },
      {
        id: 'alb-rule0-priority',
        path: 'rules[0].priority',
        operator: 'equals',
        expected: 10,
        message: 'Assign highest precedence priority `10` to `rules[0]`.',
      },
      {
        id: 'alb-rule1-path',
        path: 'rules[1].pathPattern',
        operator: 'equals',
        expected: '/*',
        message: 'Place the broad catch-all `"/*"` rule second at `rules[1].pathPattern`.',
      },
      {
        id: 'alb-rule1-pool',
        path: 'rules[1].backendPool',
        operator: 'equals',
        expected: 'web-backend-pool',
        message: 'Point `rules[1].backendPool` (`"/*"`) to `"web-backend-pool"`.',
      },
      {
        id: 'alb-rule1-priority',
        path: 'rules[1].priority',
        operator: 'equals',
        expected: 20,
        message: 'Set lower precedence priority `20` on `rules[1]`.',
      },
      {
        id: 'alb-health-path',
        path: 'healthProbe.path',
        operator: 'equals',
        expected: '/healthz',
        message: 'Update `healthProbe.path` to `"/healthz"`.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Lower priority numbers evaluate first (`10` before `20`). Place the specific `/api/*` rule in `rules[0]` with `priority: 10` before the broad `/*` fallback.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Update `listener` to `"HTTPS"`, port `443`, `tlsTermination: true`, swap `rules[0]` and `rules[1]` cleanly, and set `healthProbe.path` to `"/healthz"`.',
      },
    ],
    explanation:
      'Layer 7 proxies (AWS ALB and Azure Application Gateway) terminate TLS so they can inspect HTTP paths and headers, forward the client source IP in `X-Forwarded-For`, and evaluate listener rules strictly in priority order. Ordering broad wildcards (`/*`) ahead of specific paths (`/api/*`) silently hijacks API requests onto the web pool.',
  },

  'cloud-practice-scenario-l4-load-balancing': {
    id: 'cloud-practice-scenario-l4-load-balancing',
    type: 'scenario-decision',
    title: 'Choose a Regional Layer 4 Load Balancer for Binary TCP Telemetry',
    instructions:
      'Evaluate the workload protocol and lifecycle constraints below and choose the correct load balancing solution.',
    difficulty: 'intermediate',
    learningObjective:
      'Distinguish regional Layer 4 passthrough load balancing (Azure Standard LB / AWS NLB) from L7 proxies, DNS routing, and retired Azure Basic LB',
    scenario:
      'An industrial telemetry ingestion cluster handles 250,000 concurrent raw binary TCP telemetry streams inside a single cloud region. Connections must preserve the original client IP at the VM NIC without HTTP proxy headers (`X-Forwarded-For`), sustain sub-millisecond forwarding overhead, and comply with current active cloud SKU support.',
    constraints: [
      'Traffic uses a custom non-HTTP binary TCP protocol (must not fail HTTP parsing).',
      'Backend servers inspect the kernel peer socket IP directly — client source IP must be preserved without terminating TLS or inserting HTTP headers.',
      'Only active, supported cloud SKUs may be used (Azure Basic Load Balancer retired September 30, 2025).',
    ],
    options: [
      {
        id: 'regional-l4-standard',
        label: 'Azure Standard Load Balancer or AWS Network Load Balancer (NLB) using Layer 4 TCP forwarding',
        summary: 'Deploy a zone-redundant Azure Standard Load Balancer or AWS NLB with a TCP listener targeting the backend VMs.',
        correct: true,
        reasoning:
          'Regional Layer 4 load balancers perform 5-tuple flow hashing over raw TCP/UDP packets with sub-ms overhead, preserve client source IPs natively at the network layer, and rely exclusively on actively supported Standard/NLB tiers.',
      },
      {
        id: 'regional-l7-alb',
        label: 'AWS Application Load Balancer (ALB) or Azure Application Gateway',
        summary: 'Front the binary TCP fleet with a regional HTTP/HTTPS Layer 7 reverse proxy.',
        correct: false,
        reasoning:
          'ALB and Application Gateway only support HTTP/HTTPS/WebSockets/gRPC over HTTP, terminate client connections, and replace the socket peer IP with the proxy IP.',
      },
      {
        id: 'azure-basic-lb',
        label: 'Azure Basic Load Balancer to keep initial licensing at zero cost',
        summary: 'Provision a regional Basic SKU Load Balancer with TCP health probes.',
        correct: false,
        reasoning:
          'Azure Basic Load Balancer was retired on September 30, 2025 and lacks zone redundancy and HTTPS probes; Standard SKU is mandatory.',
      },
      {
        id: 'dns-traffic-manager',
        label: 'Azure Traffic Manager alone with weighted DNS records pointing directly to VM NICs',
        summary: 'Use global DNS round-robin across individual backend instance IPs.',
        correct: false,
        reasoning:
          'Traffic Manager is DNS-only and not in the packet data path; DNS caching ignores seconds-scale instance crashes and leaks unhealthy VM IPs until client TTLs expire.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Non-HTTP binary TCP + original client socket IP preservation points directly to an active regional Layer 4 passthrough load balancer.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Eliminate Layer 7 proxies (HTTP-only), DNS-only routers (cache TTL lag), and retired SKUs (Azure Basic Load Balancer retired Sept 2025).',
      },
    ],
    explanation:
      'Azure Standard Load Balancer and AWS Network Load Balancer distribute raw TCP/UDP flows by 5-tuple hash without parsing HTTP headers, preserving original client source IPs and delivering zone-redundant low-latency throughput. Note that Basic SKU on Azure retired September 30, 2025, leaving Standard (and Gateway for NVA insertion) as the supported tiers.',
  },

  'cloud-practice-json-iam-least-privilege': {
    id: 'cloud-practice-json-iam-least-privilege',
    type: 'json-config',
    title: 'Harden an Overly Permissive AWS IAM S3 Policy to Least Privilege',
    instructions:
      'An analytics reporting role currently holds `"Action": "s3:*"` on `"*"` with no transport security check. Harden both statements cleanly: (1) set `Statement[0]` (`ReadExports`) to `"Effect": "Allow"`, `"Action": "s3:GetObject"`, and `"Resource": "arn:aws:s3:::prod-reports-bucket/exports/*"`, and (2) add/update `Statement[1]` (`DenyInsecureTransport`) to `"Effect": "Deny"`, `"Action": "s3:*"`, `"Resource": "arn:aws:s3:::prod-reports-bucket/*"`, and `"Condition": { "Bool": { "aws:SecureTransport": "false" } }` so non-TLS HTTP requests are explicitly denied.',
    difficulty: 'intermediate',
    learningObjective:
      'Apply least-privilege IAM action/resource scoping and explicit Deny TLS-enforcement conditions in AWS JSON policy documents',
    starterJson: `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadExports",
      "Effect": "Allow",
      "Action": "s3:*",
      "Resource": "*"
    },
    {
      "Sid": "DenyInsecureTransport",
      "Effect": "Allow",
      "Action": "s3:*",
      "Resource": "arn:aws:s3:::prod-reports-bucket/*",
      "Condition": {
        "Bool": {
          "aws:SecureTransport": "true"
        }
      }
    }
  ]
}`,
    rules: [
      {
        id: 'iam-version',
        path: 'Version',
        operator: 'equals',
        expected: '2012-10-17',
        message: 'Preserve policy `Version` `"2012-10-17"`.',
      },
      {
        id: 'iam-s0-effect',
        path: 'Statement[0].Effect',
        operator: 'equals',
        expected: 'Allow',
        message: 'Keep `Statement[0].Effect` set to `"Allow"`.',
      },
      {
        id: 'iam-s0-action',
        path: 'Statement[0].Action',
        operator: 'one-of',
        expected: ['s3:GetObject', ['s3:GetObject']],
        message: 'Scope `Statement[0].Action` down from `"s3:*"` to `"s3:GetObject"`.',
      },
      {
        id: 'iam-s0-resource',
        path: 'Statement[0].Resource',
        operator: 'equals',
        expected: 'arn:aws:s3:::prod-reports-bucket/exports/*',
        message: 'Scope `Statement[0].Resource` to `"arn:aws:s3:::prod-reports-bucket/exports/*"`.',
      },
      {
        id: 'iam-s1-effect',
        path: 'Statement[1].Effect',
        operator: 'equals',
        expected: 'Deny',
        message: 'Change `Statement[1].Effect` (`DenyInsecureTransport`) to `"Deny"` so explicit deny blocks unencrypted access.',
      },
      {
        id: 'iam-s1-action',
        path: 'Statement[1].Action',
        operator: 'one-of',
        expected: ['s3:*', ['s3:*']],
        message: 'Keep `Statement[1].Action` covering `"s3:*"`.',
      },
      {
        id: 'iam-s1-resource',
        path: 'Statement[1].Resource',
        operator: 'equals',
        expected: 'arn:aws:s3:::prod-reports-bucket/*',
        message: 'Keep `Statement[1].Resource` scoped to `"arn:aws:s3:::prod-reports-bucket/*"`.',
      },
      {
        id: 'iam-s1-condition',
        path: 'Statement[1].Condition.Bool.aws:SecureTransport',
        operator: 'one-of',
        expected: ['false', false],
        message: 'Set `Statement[1].Condition.Bool["aws:SecureTransport"]` to `"false"` (deny whenever TLS is false).',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Never leave `"Action": "s3:*"` on `"Resource": "*"` — replace both in `Statement[0]` with read-only `"s3:GetObject"` and prefix `"arn:aws:s3:::prod-reports-bucket/exports/*"`.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'To block plaintext requests via explicit deny, `Statement[1]` must combine `"Effect": "Deny"` with `"aws:SecureTransport": "false"`.',
      },
    ],
    explanation:
      'AWS IAM policy evaluation applies default deny and gives explicit Deny absolute priority over any Allow. Scoping `Statement[0]` to `s3:GetObject` and `/exports/*` enforces least privilege, while `Statement[1]` uses `"Effect": "Deny"` on `aws:SecureTransport == false` so no caller or future policy can accidentally bypass HTTPS/TLS.',
  },

  'cloud-practice-json-storage-lifecycle-policy': {
    id: 'cloud-practice-json-storage-lifecycle-policy',
    type: 'json-config',
    title: 'Harden Object Storage Public Access Guardrails and Lifecycle Rules',
    instructions:
      'A compliance audit flagged an object store configuration that permits anonymous public reads, lacks versioning, and never tiers cold audit logs. Update the JSON config so: (1) `blockPublicAccess`, `enforceHttpsOnly`, and `versioningEnabled` are all `true`, and (2) `lifecycleRules[0]` transitions objects to Cool/IA at `30` days, Archive/Glacier at `90` days, and expires at `365` days.',
    difficulty: 'intermediate',
    learningObjective:
      'Enforce account/bucket public-access guardrails, versioning protection, and multi-tier lifecycle transitions for cloud object storage',
    starterJson: `{
  "bucketName": "prod-audit-archives",
  "blockPublicAccess": false,
  "enforceHttpsOnly": false,
  "versioningEnabled": false,
  "lifecycleRules": [
    {
      "id": "archive-old-logs",
      "transitionToCoolDays": 0,
      "transitionToArchiveDays": 0,
      "expireDays": 0
    }
  ]
}`,
    rules: [
      {
        id: 'obj-name',
        path: 'bucketName',
        operator: 'equals',
        expected: 'prod-audit-archives',
        message: 'Preserve `bucketName` as `"prod-audit-archives"`.',
      },
      {
        id: 'obj-public',
        path: 'blockPublicAccess',
        operator: 'equals',
        expected: true,
        message: 'Set `blockPublicAccess` to `true` to block accidental anonymous ACLs or public policies.',
      },
      {
        id: 'obj-https',
        path: 'enforceHttpsOnly',
        operator: 'equals',
        expected: true,
        message: 'Set `enforceHttpsOnly` to `true` to reject unencrypted HTTP requests.',
      },
      {
        id: 'obj-versioning',
        path: 'versioningEnabled',
        operator: 'equals',
        expected: true,
        message: 'Set `versioningEnabled` to `true` to guard against accidental overwrite or deletion.',
      },
      {
        id: 'obj-cool',
        path: 'lifecycleRules[0].transitionToCoolDays',
        operator: 'equals',
        expected: 30,
        message: 'Set `lifecycleRules[0].transitionToCoolDays` to `30`.',
      },
      {
        id: 'obj-archive',
        path: 'lifecycleRules[0].transitionToArchiveDays',
        operator: 'equals',
        expected: 90,
        message: 'Set `lifecycleRules[0].transitionToArchiveDays` to `90`.',
      },
      {
        id: 'obj-expire',
        path: 'lifecycleRules[0].expireDays',
        operator: 'equals',
        expected: 365,
        message: 'Set `lifecycleRules[0].expireDays` to `365`.',
      },
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Enable all three boolean security/durability controls (`blockPublicAccess`, `enforceHttpsOnly`, and `versioningEnabled`) before configuring tier day counts.',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Use unquoted integers (`30`, `90`, `365`) under `lifecycleRules[0]` so objects move chronologically from Hot → Cool/IA → Archive → Expiration.',
      },
    ],
    explanation:
      'Both Amazon S3 (Block Public Access + Versioning + Lifecycle Policies) and Azure Blob Storage (disallow anonymous blob access + Secure transfer required + Versioning + Lifecycle Management) protect data in depth: account/bucket guardrails block accidental public exposure, versioning preserves prior object states against overwrites or ransomware, and lifecycle tiers automate Hot → Cool (30d) → Archive (90d) → Delete (365d) cost savings.',
  },

  'cloud-practice-ordering-dr-failover': {
    id: 'cloud-practice-ordering-dr-failover',
    type: 'ordering',
    title: 'Sequence a Split-Brain-Safe Cross-Region Disaster Recovery Failover',
    instructions:
      'Your primary region suffers a sustained outage and leadership approves a Warm Standby regional failover. Arrange the 6 operational failover steps in strict execution order to minimize data loss and prevent split-brain database corruption.',
    difficulty: 'advanced',
    learningObjective:
      'Order verification, write fencing, database promotion, capacity scale-out, traffic shift, and reverse replication safely during regional failover',
    items: [
      {
        id: 'shift-global-traffic',
        label: 'Switch global ingress routing (Front Door / Traffic Manager / Route 53) to the healthy secondary region',
      },
      {
        id: 'scale-secondary-compute',
        label: 'Scale Warm Standby secondary compute and worker pools to 100% production capacity and pass health checks',
      },
      {
        id: 'confirm-primary-outage',
        label: 'Confirm via health probes and provider status that the primary region outage is genuine and beyond local AZ recovery',
      },
      {
        id: 'establish-reverse-replication',
        label: 'Establish reverse replication and fresh backups once the new primary region is serving production traffic steadily',
      },
      {
        id: 'fence-primary-writes',
        label: 'Fence/halt writes to the degraded primary endpoint to prevent split-brain divergence',
      },
      {
        id: 'promote-secondary-db',
        label: 'Promote the secondary region database replica (Azure SQL Failover Group / RDS / Aurora) to read-write primary',
      },
    ],
    acceptedOrders: [
      [
        'confirm-primary-outage',
        'fence-primary-writes',
        'promote-secondary-db',
        'scale-secondary-compute',
        'shift-global-traffic',
        'establish-reverse-replication',
      ],
    ],
    hints: [
      {
        id: 'h1',
        label: 'Hint 1',
        text: 'Never promote a secondary database while primary clients are still accepting writes (`fence-primary-writes` immediately follows outage confirmation).',
      },
      {
        id: 'h2',
        label: 'Hint 2',
        text: 'Before shifting user traffic (`shift-global-traffic`), both the read-write database and full-scale secondary compute fleet must be ready.',
      },
    ],
    explanation:
      'Safe cross-region failover prevents split-brain corruption by executing in sequence: (1) verify the primary outage warrants cross-region cutover, (2) fence writes in the failing primary so two primaries cannot accept conflicting writes, (3) promote the secondary database replica, (4) scale secondary compute and verify health probes before admitting load, (5) cut global DNS/Anycast routing over, and (6) initialize reverse replication so the new primary region is protected.',
  },
};

import type { ConceptContentModule, LabBody, LessonBody } from '../../types';
import type { SceneDefinition } from '../../../engines/visualization/types';

export const drStrategiesSpectrumScene: SceneDefinition = {
  id: 'dr-strategies-spectrum',
  type: 'topology',
  title: 'Disaster Recovery Strategy Spectrum',
  description:
    'Visualizing the spectrum of cloud disaster recovery strategies comparing recovery time (RTO), data loss (RPO), and operational cost.',
  nodes: [
    {
      id: 'trafficDirector',
      type: 'loadbalancer',
      label: 'Global Traffic Director (DNS / Anycast)',
      position: { x: 260, y: 30 },
      data: {
        Routing: 'Health checks and automated DNS failover across regions',
      },
      status: 'active',
    },
    {
      id: 'primaryRegionCompute',
      type: 'server',
      label: 'Primary Region (Active Fleet)',
      position: { x: 80, y: 150 },
      data: {
        Compute: 'Full auto-scaling production tier',
        Database: 'Primary Read/Write DB with transaction logging',
      },
      status: 'active',
    },
    {
      id: 'backupStore',
      type: 'database',
      label: 'Strategy 1: Cross-Region Backup Vault',
      position: { x: 440, y: 90 },
      data: {
        Cost: '$ (Lowest)',
        RTO: '24–48 hours to provision and restore',
        RPO: 'Hours to 1 day (last backup snapshot)',
      },
      status: 'inactive',
    },
    {
      id: 'pilotLightCompute',
      type: 'database',
      label: 'Strategy 2: Pilot Light (Live Data, Cold Compute)',
      position: { x: 440, y: 170 },
      data: {
        Cost: '$$ (Low)',
        RTO: '10–30 minutes to launch compute fleet',
        RPO: 'Seconds to minutes (asynchronous DB replica)',
      },
      status: 'inactive',
    },
    {
      id: 'warmStandbyCompute',
      type: 'server',
      label: 'Strategy 3: Warm Standby (Scaled-Down Fleet)',
      position: { x: 440, y: 250 },
      data: {
        Cost: '$$$ (Medium)',
        RTO: 'Minutes (scale up pre-running instances)',
        RPO: 'Seconds (continuous replication)',
      },
      status: 'active',
    },
    {
      id: 'activeActiveCompute',
      type: 'server',
      label: 'Strategy 4: Multi-Site Active-Active',
      position: { x: 440, y: 330 },
      data: {
        Cost: '$$$$ (Highest)',
        RTO: 'Near zero (instant traffic redirection)',
        RPO: 'Near zero (multi-region distributed writes)',
      },
      status: 'active',
    },
  ],
  edges: [
    { id: 'td-primary', source: 'trafficDirector', target: 'primaryRegionCompute', edgeType: 'request', label: '100% Traffic' },
    { id: 'pri-backup', source: 'primaryRegionCompute', target: 'backupStore', edgeType: 'data', label: 'Daily Snapshots' },
    { id: 'pri-pilot', source: 'primaryRegionCompute', target: 'pilotLightCompute', edgeType: 'data', label: 'Async DB Replication' },
    { id: 'pri-warm', source: 'primaryRegionCompute', target: 'warmStandbyCompute', edgeType: 'data', label: 'Continuous DB Sync' },
    { id: 'td-active', source: 'trafficDirector', target: 'activeActiveCompute', edgeType: 'request', label: 'Active-Active Traffic' },
  ],
  boundaries: [
    { id: 'primary-zone', label: 'Primary Cloud Region (e.g., East US / us-east-1)', kind: 'region', nodeIds: ['primaryRegionCompute'] },
    {
      id: 'secondary-zone',
      label: 'Secondary Disaster Recovery Region (e.g., West US / us-west-2)',
      kind: 'region',
      nodeIds: ['backupStore', 'pilotLightCompute', 'warmStandbyCompute', 'activeActiveCompute'],
    },
  ],
  states: [
    {
      id: 'spectrum-overview',
      label: 'The Disaster Recovery Spectrum',
      description:
        'Cloud disaster recovery balances Recovery Time Objective (RTO) and Recovery Point Objective (RPO) against infrastructure cost. As RTO and RPO approach zero, operational complexity and cost increase exponentially.',
    },
    {
      id: 'backup-restore-state',
      label: 'Backup and Restore',
      description:
        'Data is periodically backed up and copied cross-region. In a regional disaster, compute and storage must be rebuilt from scratch before restoring data. Lowest cost, but highest RTO and RPO.',
      nodeOverrides: {
        backupStore: { status: 'active' },
        pilotLightCompute: { status: 'inactive' },
        warmStandbyCompute: { status: 'inactive' },
        activeActiveCompute: { status: 'inactive' },
      },
      edgeOverrides: {
        'pri-backup': { animated: true },
      },
    },
    {
      id: 'pilot-light-state',
      label: 'Pilot Light',
      description:
        'Core databases replicate continuously to the DR region, while compute instances remain powered off or unprovisioned. During disaster, compute is spun up from pre-baked AMIs or templates.',
      nodeOverrides: {
        backupStore: { status: 'inactive' },
        pilotLightCompute: { status: 'active' },
        warmStandbyCompute: { status: 'inactive' },
        activeActiveCompute: { status: 'inactive' },
      },
      edgeOverrides: {
        'pri-pilot': { animated: true },
      },
    },
    {
      id: 'warm-standby-state',
      label: 'Warm Standby',
      description:
        'A scaled-down version of the fully functional environment runs continuously in the DR region. Upon primary failure, the DR fleet quickly scales out to handle production load.',
      nodeOverrides: {
        backupStore: { status: 'inactive' },
        pilotLightCompute: { status: 'inactive' },
        warmStandbyCompute: { status: 'active' },
        activeActiveCompute: { status: 'inactive' },
      },
      edgeOverrides: {
        'pri-warm': { animated: true },
      },
    },
    {
      id: 'active-active-state',
      label: 'Multi-Site Active-Active',
      description:
        'Production traffic is served concurrently by both regions. If either region fails, the global traffic director instantly routes all traffic to the remaining healthy region with near-zero downtime.',
      nodeOverrides: {
        backupStore: { status: 'inactive' },
        pilotLightCompute: { status: 'inactive' },
        warmStandbyCompute: { status: 'inactive' },
        activeActiveCompute: { status: 'active' },
      },
      edgeOverrides: {
        'td-primary': { animated: true },
        'td-active': { animated: true },
      },
    },
  ],
};

const rtoRpoFundamentals: LessonBody = {
  learningObjectives: [
    'Define Recovery Time Objective (RTO) and Recovery Point Objective (RPO) with precision',
    'Calculate the financial and operational cost of downtime vs. data loss',
    'Analyze the trade-off curve between recovery speed and ongoing infrastructure expenditure',
  ],
  analogy:
    'Think of RPO as how often you save your document: if you save every 10 minutes and your computer crashes, you lose at most 10 minutes of typing (RPO = 10 minutes). RTO is how long it takes you to borrow a replacement laptop and resume typing (RTO = 30 minutes).',
  sections: [
    {
      heading: 'The Two Core Metrics of Disaster Recovery',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every disaster recovery plan is governed by two business and engineering parameters: Recovery Point Objective (RPO) and Recovery Time Objective (RTO).',
        },
        {
          type: 'list',
          items: [
            'Recovery Point Objective (RPO): The maximum acceptable amount of data loss measured in time backward from the moment of disruption. If your last successful database sync was at 2:00 PM and disaster strikes at 2:15 PM, an RPO of 15 minutes was experienced.',
            'Recovery Time Objective (RTO): The maximum acceptable duration of time that the system can remain offline before normal operations are restored. RTO includes incident detection, failover decision, compute provisioning, and DNS convergence.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'High Availability (HA) handles localized component and zone failures within a region automatically in seconds. Disaster Recovery (DR) handles catastrophic events — such as wide-scale regional power grid loss, natural disasters, or fiber cuts — across geographic regions.',
        },
      ],
    },
    {
      heading: 'The Cost vs. Recovery Curve',
      blocks: [
        {
          type: 'paragraph',
          text: 'Achieving lower RTO and RPO requires increasingly redundant hardware, continuous network bandwidth for replication, and automated orchestration:',
        },
        {
          type: 'comparisonTable',
          headers: ['Metric Target', 'Typical Architecture', 'Cost Multiplier', 'Operational Complexity'],
          rows: [
            ['RTO: 24h, RPO: 24h', 'Nightly object storage backups (Backup & Restore)', '1.0x (Baseline)', 'Low — standard backup scripts'],
            ['RTO: 1h, RPO: 15m', 'Continuous DB replication + Cold Compute (Pilot Light)', '1.3x – 1.5x', 'Medium — automated IaC provisioning'],
            ['RTO: 5m, RPO: 1m', 'Scaled-down running fleet (Warm Standby)', '2.0x – 2.5x', 'High — auto-scaling triggers & traffic failover'],
            ['RTO: 0m, RPO: 0m', 'Active-Active across two regions', '3.0x – 4.0x+', 'Very High — distributed consensus & split-brain risk'],
          ],
        },
      ],
    },
  ],
  visualization: drStrategiesSpectrumScene,
  knowledgeCheck: [
    {
      id: 'dr-metrics-rto-rpo-distinction',
      type: 'scenario',
      prompt: 'A catastrophic regional flood destroys a cloud datacenter at 10:00 AM. The operations team restores the database from the 9:45 AM snapshot and routes user traffic to the secondary region by 10:30 AM. What are the realized RPO and RTO for this incident?',
      difficulty: 'beginner',
      learningObjective: 'Define Recovery Time Objective (RTO) and Recovery Point Objective (RPO) with precision',
      options: [
        {
          id: 'a',
          label: 'RPO is 15 minutes; RTO is 30 minutes.',
          correct: true,
          explanation: 'RPO is data loss duration (10:00 AM - 9:45 AM = 15 minutes of lost data). RTO is service outage duration (10:00 AM to 10:30 AM = 30 minutes of downtime).',
        },
        {
          id: 'b',
          label: 'RPO is 30 minutes; RTO is 15 minutes.',
          correct: false,
          explanation: 'This reverses the definitions: RPO measures data loss, while RTO measures downtime duration.',
        },
        {
          id: 'c',
          label: 'Both RTO and RPO are 45 minutes.',
          correct: false,
          explanation: 'RTO and RPO are separate metrics and do not add together into one combined duration.',
        },
        {
          id: 'd',
          label: 'RPO is zero because data was successfully recovered from backup.',
          correct: false,
          explanation: 'Transactions committed between 9:45 AM and 10:00 AM were permanently lost, so RPO is not zero.',
        },
      ],
    },
  ],
};

const drStrategiesLesson: LessonBody = {
  learningObjectives: [
    'Analyze the four classic cloud disaster recovery strategies: Backup and Restore, Pilot Light, Warm Standby, and Multi-Site Active-Active',
    'Examine asynchronous cross-region data replication and replication lag',
    'Identify trade-offs between cost, operational overhead, and recovery time',
  ],
  analogy:
    'Think of heating a winter cabin: Backup and Restore is storing a bag of chopped firewood in the shed (cheap, but lighting the fire and warming the house takes hours). Pilot Light is keeping a tiny gas flame burning 24/7 (quick to turn on the main furnace). Warm Standby is keeping a low radiator running in the hallway (house is already partly warm). Active-Active is keeping two identical heated cabins ready at all times.',
  sections: [
    {
      heading: 'The Four Standard Disaster Recovery Strategies',
      blocks: [
        {
          type: 'paragraph',
          text: 'Cloud architectures classify cross-region disaster recovery into four standard patterns with increasing speed and cost:',
        },
        {
          type: 'list',
          items: [
            '1. Backup and Restore: Application data is backed up regularly and copied to object storage in a secondary region. Compute resources in the secondary region do not exist until a disaster occurs. Recovery involves deploying infrastructure via Infrastructure as Code (Terraform, Bicep, CloudFormation) and restoring database dumps.',
            '2. Pilot Light: Critical data (databases, object storage) is continuously replicated asynchronously to the secondary region. Core database instances run 24/7 in a standby role, but application servers are kept powered off or unprovisioned until failover is declared.',
            '3. Warm Standby: A scaled-down but fully functional version of the entire application environment runs continuously in the secondary region. It handles synthetic health checks or small amounts of internal traffic. Upon disaster, auto-scaling groups rapidly expand instance counts to absorb 100% of production traffic.',
            '4. Multi-Site Active-Active: Full production capacity runs concurrently across two or more independent regions. Global load balancers route user requests to the nearest region. If one region fails, traffic automatically shifts to the healthy region with zero manual intervention.',
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Warm Standby and Pilot Light represent the optimal cost-to-recovery sweet spot for most enterprise applications: they eliminate the slow hours of database restoration while avoiding the massive double-infrastructure expense of full Active-Active fleets.',
        },
      ],
    },
    {
      heading: 'Asynchronous Replication and Replication Lag',
      blocks: [
        {
          type: 'paragraph',
          text: 'Because public cloud regions are separated by hundreds or thousands of kilometers, synchronous replication across regions introduces unacceptable latency due to the speed of light in silica optical fiber (~5 ms one-way, or ~10 ms round-trip, per 1,000 km).',
        },
        {
          type: 'list',
          items: [
            'Asynchronous Replication: The primary database commits transactions locally first, then transmits change logs asynchronously to the secondary region. Application write latency is not penalized.',
            'Replication Lag: The delay between a commit in Region 1 and its replay in Region 2. Under heavy network traffic or database load, replication lag may grow from milliseconds to several seconds. In an abrupt disaster, un-replicated transactions are permanently lost.',
          ],
        },
      ],
    },
  ],
  visualization: drStrategiesSpectrumScene,
  activityRefs: [
    {
      kind: 'practice',
      id: 'cloud-practice-ordering-dr-failover',
      title: 'Sequence a Split-Brain-Safe Cross-Region Disaster Recovery Failover',
    },
  ],
  knowledgeCheck: [
    {
      id: 'dr-strategy-tradeoff-scenario',
      type: 'scenario',
      prompt: 'An online retailer needs a disaster recovery strategy with an RTO of under 15 minutes and an RPO of under 1 minute. Their budget cannot support paying for 100% duplicate running server capacity 24/7. Which strategy best balances their requirements?',
      difficulty: 'intermediate',
      learningObjective: 'Analyze the four classic cloud disaster recovery strategies: Backup and Restore, Pilot Light, Warm Standby, and Multi-Site Active-Active',
      options: [
        {
          id: 'a',
          label: 'Backup and Restore using nightly tape exports',
          correct: false,
          explanation: 'Backup and Restore has an RTO of hours to days, failing the 15-minute RTO requirement.',
        },
        {
          id: 'b',
          label: 'Pilot Light with continuous asynchronous database replication and automated infrastructure as code deployment',
          correct: true,
          explanation: 'Pilot Light maintains live replicated databases (meeting the <1m RPO) while keeping application compute dormant or minimal, allowing rapid auto-scaling within 10–15 minutes at a fraction of full fleet cost.',
        },
        {
          id: 'c',
          label: 'Full Multi-Site Active-Active at 100% capacity in both regions',
          correct: false,
          explanation: 'Active-Active meets RTO/RPO but violates the budget constraint by requiring duplicate running server capacity.',
        },
        {
          id: 'd',
          label: 'Single-zone deployment with no backups',
          correct: false,
          explanation: 'A single zone has zero disaster recovery capability and will fail completely during any regional or zone outage.',
        },
      ],
    },
  ],
};

const azureDisasterRecovery: LessonBody = {
  learningObjectives: [
    'Explain Azure Site Recovery (ASR) architecture and continuous replication for VMs',
    'Evaluate Azure Storage replication tiers: GRS, GZRS, and read-access options (RA-GRS)',
    'Configure Azure Traffic Manager and Azure Front Door for cross-region routing failover',
  ],
  analogy:
    'Azure Site Recovery is like having a digital twin of your production server: every time a block of data changes on your primary virtual disk, a background agent quietly sends that delta over encrypted fiber to a staging disk in the paired region, ready to power up a clone in minutes.',
  sections: [
    {
      heading: 'Azure Site Recovery (ASR)',
      blocks: [
        {
          type: 'paragraph',
          text: 'Azure Site Recovery (ASR) is a native disaster recovery as a service (DRaaS) offering that orchestrates replication, failover, and recovery of Azure VMs, on-premises VMware/Hyper-V machines, and physical servers to a secondary Azure region.',
        },
        {
          type: 'list',
          items: [
            'Replication Mechanics: A lightweight mobility service or VM extension captures data changes and continuously writes them to a cache storage account, which then writes to target managed disks.',
            'Recovery Plans: ASR Recovery Plans allow defining multi-tier failover sequences (e.g., databases start first, followed by backend APIs, followed by frontend web servers) with automated PowerShell Runbooks.',
            'Test Failovers (Drills): ASR allows running non-disruptive disaster recovery drills in an isolated virtual network without impacting production replication or primary workloads.',
          ],
        },
      ],
    },
    {
      heading: 'Azure Storage Geo-Redundancy and Global Routing',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Service / Feature', 'Architecture', 'Failover Behavior'],
          rows: [
            ['Geo-Redundant Storage (GRS)', 'Replicates data synchronously 3x in primary region (LRS), then asynchronously 3x to paired region', 'Customer-managed account failover changes primary DNS endpoint to paired region'],
            ['Read-Access GRS (RA-GRS)', 'Provides a secondary read-only endpoint (*-secondary.blob.core.windows.net) in paired region', 'Applications can read from secondary region immediately during primary region read outages'],
            ['Azure Traffic Manager', 'DNS-based global traffic routing with health probing endpoints', 'Fails over DNS resolution to secondary region endpoint when primary health probe fails'],
            ['Azure Front Door', 'Anycast global layer 7 reverse proxy with SSL termination at edge', 'Instant sub-second traffic rerouting across backend pools without waiting for DNS TTL expiration'],
          ],
        },
      ],
    },
  ],
  providerDetails: {
    providerId: 'azure',
    serviceName: 'Azure Site Recovery & Storage Redundancy',
    keyFeatures: [
      'Continuous block-level replication with Azure Site Recovery (ASR)',
      'Zero-downtime test failover in isolated virtual networks',
      'Geo-redundant storage (GRS/GZRS) with asynchronous secondary pairing',
      'Automated failover group management for Azure SQL Database',
    ],
    terminology: {
      'ASR': 'Azure Site Recovery orchestration engine',
      'Test Failover': 'Sandbox failover drill without interrupting replication',
      'Failback': 'Resynchronization and return to primary region',
    },
    architecturalNotes: [
      'Azure regions are organized into default paired regions typically separated by at least 300 miles.',
      'Test failover creates VMs in an isolated VNet, leaving production replication untouched.',
    ],
    limitations: [
      'GRS read access requires explicit opt-in to RA-GRS endpoint.',
      'Customer-managed storage failover distinguishes planned failover (zero data loss, supports planned failback) from unplanned failover during a primary outage (converts to LRS in the secondary region with potential RPO data loss until geo-redundancy is re-enabled and resynchronized).',
    ],
    documentationUrl: 'https://learn.microsoft.com/en-us/azure/site-recovery/site-recovery-overview',
  },
  visualization: drStrategiesSpectrumScene,
  knowledgeCheck: [
    {
      id: 'azure-dr-test-failover',
      type: 'single-choice',
      prompt: 'Why is the "Test Failover" capability in Azure Site Recovery (ASR) considered a critical operational best practice for regulatory compliance?',
      difficulty: 'intermediate',
      learningObjective: 'Examine Azure Site Recovery (ASR) architecture and non-disruptive test failovers',
      options: [
        {
          id: 'a',
          label: 'It permanently deletes production VMs to verify that staff can work without computers.',
          correct: false,
          explanation: 'Test failover never deletes production systems.',
        },
        {
          id: 'b',
          label: 'It creates test VMs in an isolated virtual network to validate disaster recovery without interrupting ongoing production replication or primary workloads.',
          correct: true,
          explanation: 'ASR Test Failover provisions virtual machines in a sandboxed VNet, verifying that applications boot and databases mount properly without stopping primary production or breaking ongoing delta replication.',
        },
        {
          id: 'c',
          label: 'It automatically halves monthly Azure billing during the drill.',
          correct: false,
          explanation: 'Billing is not discounted during drills; test resources incur standard runtime charges during the test.',
        },
        {
          id: 'd',
          label: 'It replaces all DNS records across the global internet with test IP addresses.',
          correct: false,
          explanation: 'Test failover uses an isolated network specifically so external DNS and public users are completely unaffected.',
        },
      ],
    },
  ],
};

const awsDisasterRecovery: LessonBody = {
  learningObjectives: [
    'Describe AWS Elastic Disaster Recovery (AWS DRS) architecture and block-level replication',
    'Examine Amazon S3 Cross-Region Replication (CRR) and Amazon RDS Cross-Region Read Replicas',
    'Configure Amazon Route 53 DNS failover routing policies and health checks',
  ],
  analogy:
    'AWS Elastic Disaster Recovery is like keeping a warm staging bay in another city: a tiny low-cost server receives continuous byte-level disk changes from your primary servers. If your primary datacenter goes dark, AWS instantly converts those staged disks into full-sized running EC2 instances.',
  sections: [
    {
      heading: 'AWS Elastic Disaster Recovery (AWS DRS)',
      blocks: [
        {
          type: 'paragraph',
          text: 'AWS Elastic Disaster Recovery (AWS DRS) minimizes downtime and data loss by providing fast, reliable recovery of on-premises and cloud-based applications using affordable storage, minimal compute, and point-in-time recovery.',
        },
        {
          type: 'list',
          items: [
            'Continuous Block-Level Replication: The AWS Replication Agent runs at the OS kernel level, intercepting disk writes and streaming compressed blocks to lightweight staging instances in the target AWS region.',
            'Cost Efficiency: During normal operations, you only pay for low-cost staging EBS storage and modest t3 replication instances, rather than running full-sized standby servers.',
            'Point-in-Time Recovery (PITR): DRS maintains a rolling journal of change history, allowing recovery not only from regional infrastructure disasters, but also from ransomware encryption or data corruption events.',
          ],
        },
      ],
    },
    {
      heading: 'AWS Cross-Region Primitives & Route 53 Failover',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['AWS Primitive', 'Capabilities', 'Failover Role'],
          rows: [
            ['Amazon RDS Cross-Region Read Replica', 'Asynchronously replicates transactional database writes to another AWS region', 'Can be promoted to a standalone read/write master database in minutes during regional disaster'],
            ['Amazon S3 Cross-Region Replication (CRR)', 'Automatic, asynchronous copying of objects across S3 buckets in distinct regions', 'Ensures static assets, documents, and backups exist in secondary region with independent KMS encryption'],
            ['Amazon Route 53 Failover Routing', 'DNS routing policy evaluating CloudWatch health checks against primary endpoint', 'Reroutes DNS traffic to secondary region ALB or CloudFront distribution upon primary failure'],
          ],
        },
        {
          type: 'callout',
          tone: 'info',
          text: 'Route 53 DNS failover requires tuning DNS Time to Live (TTL). A 60-second TTL ensures that client resolvers flush cached primary IP addresses within one minute of an automated failover event.',
        },
      ],
    },
  ],
  providerDetails: {
    providerId: 'aws',
    serviceName: 'AWS Elastic Disaster Recovery & Backup',
    keyFeatures: [
      'Continuous block-level replication using lightweight OS kernel agent',
      'Low-cost staging area utilizing minimal t3 instances and EBS storage',
      'Point-in-time recovery (PITR) with rolling recovery point journal',
      'Amazon Route 53 DNS health checks and active-passive failover routing',
    ],
    terminology: {
      'AWS DRS': 'AWS Elastic Disaster Recovery service',
      'Staging Area': 'Low-cost secondary region environment receiving block deltas',
      'Failback Client': 'Agent used to replicate changes back to original on-prem or EC2 source',
    },
    architecturalNotes: [
      'DRS separates data replication from compute execution, keeping standby costs low.',
      'Amazon S3 Cross-Region Replication (CRR) supports Replication Time Control (RTC) with 15-minute 99.9% SLA.',
    ],
    limitations: [
      'Cross-region replication is subject to network egress transfer costs.',
      'Point-in-time recovery journal retention consumes additional staging volume capacity.',
    ],
    documentationUrl: 'https://docs.aws.amazon.com/drs/latest/userguide/what-is-drs.html',
  },
  visualization: drStrategiesSpectrumScene,
  knowledgeCheck: [
    {
      id: 'aws-drs-replication-benefit',
      type: 'single-choice',
      prompt: 'What primary cost advantage does AWS Elastic Disaster Recovery (AWS DRS) provide over traditional active-passive standby architectures?',
      difficulty: 'intermediate',
      learningObjective: 'Describe AWS Elastic Disaster Recovery (AWS DRS) architecture and block-level replication',
      options: [
        {
          id: 'a',
          label: 'It provides completely free EC2 compute instances during production outages.',
          correct: false,
          explanation: 'Compute launched during outages incurs normal EC2 pricing.',
        },
        {
          id: 'b',
          label: 'It uses lightweight low-cost staging instances and storage for ongoing replication, launching full-sized production compute only when disaster strikes or during drills.',
          correct: true,
          explanation: 'AWS DRS uses a lightweight staging area (small EC2 instances and low-cost EBS volumes) to absorb continuous block writes, avoiding the cost of maintaining full production-capacity instances in the secondary region until failover.',
        },
        {
          id: 'c',
          label: 'It eliminates the need for internet connectivity.',
          correct: false,
          explanation: 'Replication requires continuous network connectivity between source and target environments.',
        },
        {
          id: 'd',
          label: 'It guarantees zero milliseconds RPO for all network connections worldwide.',
          correct: false,
          explanation: 'Cross-region replication is asynchronous and subject to minor replication latency; zero RPO across regions is not physically guaranteed.',
        },
      ],
    },
  ],
};

const disasterRecoveryComparison: LessonBody = {
  learningObjectives: [
    'Compare disaster recovery architectural building blocks between Azure and AWS',
    'Examine split-brain prevention and automated vs. manual failover decision matrices',
    'Formulate an enterprise disaster recovery testing cadence and runbook strategy',
  ],
  analogy:
    'Failing over to a disaster recovery region is like pulling the emergency brake on a speeding passenger train: it prevents a catastrophic collision, but causes immense disruption. Therefore, you need clear protocols, rigorous alarms, and trained engineers to verify that the primary track is genuinely destroyed before pulling the lever.',
  sections: [
    {
      heading: 'Azure vs. AWS Disaster Recovery Comparison',
      blocks: [
        {
          type: 'comparisonTable',
          headers: ['Architecture Component', 'Microsoft Azure', 'Amazon Web Services (AWS)'],
          rows: [
            ['DRaaS Replication Engine', 'Azure Site Recovery (ASR)', 'AWS Elastic Disaster Recovery (AWS DRS)'],
            ['Cross-Region Database Sync', 'Azure SQL Failover Groups / Cosmos DB Multi-Region', 'Amazon RDS Cross-Region Read Replicas (async) / Amazon Aurora Global Database (storage-level <1s typical sync)'],
            ['Object Storage Geo-Replication', 'GRS / GZRS / RA-GRS (Automated paired region replication)', 'Amazon S3 Cross-Region Replication (CRR) with RTC (15-min SLA)'],
            ['Global DNS / Anycast Rerouting', 'Azure Traffic Manager (DNS) / Azure Front Door (Anycast)', 'Amazon Route 53 (DNS Failover) / AWS Global Accelerator (Anycast)'],
            ['Backup Orchestration', 'Azure Backup (Cross-Region Restore enabled)', 'AWS Backup (Cross-Region, Cross-Account Backup Vaults)'],
          ],
        },
      ],
    },
    {
      heading: 'The Split-Brain Dilemma & Failover Governance',
      blocks: [
        {
          type: 'paragraph',
          text: 'A dangerous risk during disaster recovery failover is "split-brain" — where both Region 1 and Region 2 believe they are the active primary, accepting conflicting writes simultaneously and corrupting database integrity.',
        },
        {
          type: 'list',
          items: [
            'Automated vs. Manual Failover: While read-only routing can failover automatically, promoting a database replica to read/write is often gated by a human incident commander to verify that Region 1 is truly unrecoverable.',
            'Fencing the Failed Region: Before promoting the secondary database, revoke network routes or shut down remaining instances in Region 1 to prevent partial zombie writes.',
            'Failing Back (Failback): Returning to the primary region after it recovers requires establishing reverse replication to copy newly accumulated data back before switching traffic.',
          ],
        },
        {
          type: 'callout',
          tone: 'warning',
          text: 'An untested disaster recovery plan is merely a theory. Mature engineering teams conduct scheduled "Game Days" where cross-region failover is executed deliberately under supervised conditions.',
        },
      ],
    },
  ],
  visualization: drStrategiesSpectrumScene,
  knowledgeCheck: [
    {
      id: 'dr-comparison-split-brain',
      type: 'scenario',
      prompt: 'During a major inter-region fiber network partition, the monitoring agent in Region 2 loses communication with Region 1. What severe risk arises if Region 2 immediately and automatically promotes its database to read/write master while Region 1 is still processing user transactions?',
      difficulty: 'advanced',
      learningObjective: 'Examine split-brain prevention and automated vs. manual failover decision matrices',
      options: [
        {
          id: 'a',
          label: 'Split-brain condition, resulting in divergent and conflicting database writes across both regions that are extremely difficult or impossible to reconcile.',
          correct: true,
          explanation: 'Split-brain occurs when both regions act as independent write masters due to a network partition, causing data divergence and corrupted business records.',
        },
        {
          id: 'b',
          label: 'The cloud provider will automatically cancel the company’s enterprise subscription.',
          correct: false,
          explanation: 'Cloud providers do not cancel subscriptions due to application failover events.',
        },
        {
          id: 'c',
          label: 'All virtual machines in both regions instantly double their CPU clock speeds.',
          correct: false,
          explanation: 'CPU speeds are governed by physical hardware, not failover state.',
        },
        {
          id: 'd',
          label: 'Data automatically merges without any conflicts due to standard IP packet headers.',
          correct: false,
          explanation: 'IP packets do not resolve database state or transaction divergence.',
        },
      ],
    },
  ],
};

const drChallengeLab: LabBody = {
  difficulty: 'advanced',
  estimatedTime: '30 minutes',
  description:
    'Design a cross-region disaster recovery architecture balancing RTO, RPO, and infrastructure expenditure. Evaluate compute, database replication, traffic steering, and testing strategies.',
  learningObjectives: [
    'Select a cross-region compute and data strategy that meets strict RTO and RPO requirements',
    'Evaluate trade-offs between asynchronous replication lag and transactional checkout latency',
    'Implement automated global traffic steering and regular non-disruptive DR testing',
  ],
  prerequisites: [
    {
      type: 'concept',
      id: 'rto-rpo-and-disaster-recovery-fundamentals',
      label: 'RTO, RPO, and Disaster Recovery Fundamentals',
      description: 'Understanding recovery targets and downtime costs.',
    },
    {
      type: 'concept',
      id: 'disaster-recovery-strategies',
      label: 'The Four DR Strategies',
      description: 'Backup & Restore to Multi-Site Active-Active.',
    },
  ],
  content: {
    scenario:
      'A global financial payment gateway processes credit card transactions 24/7. Executive leadership and banking regulators mandate a maximum Recovery Time Objective (RTO) of 15 minutes and a Recovery Point Objective (RPO) of under 1 minute for a total regional datacenter loss. The solution must support quarterly non-disruptive compliance audits, protect against split-brain data corruption, and remain cost-effective by avoiding full duplicate server costs 24/7.',
    requirements: [
      'Survive a complete regional cloud outage with RTO <= 15 minutes',
      'Maintain RPO <= 1 minute using continuous asynchronous data replication',
      'Provide non-disruptive disaster recovery testing for regulatory compliance without impacting production',
      'Prevent split-brain database corruption during network partitions',
      'Keep compute infrastructure costs balanced without running 100% idle capacity in the secondary region',
    ],
    constraints: [
      'Regions are separated by 1,500 km; synchronous database writes across regions would add 25ms of latency to checkout transactions, violating SLA',
      'Budget allows at most 1.5x of baseline primary region spend',
      'Must support clear rollback / failback procedures',
    ],
    decisions: [
      {
        id: 'compute',
        question: 'Secondary Region Compute Fleet Architecture',
        type: 'multi-choice',
        options: [
          {
            id: 'c-warm-standby',
            label: 'Warm Standby: Scaled-down minimal compute fleet in Region 2 that rapidly auto-scales upon failover',
            description: 'Runs minimal instances to pass health checks and scales out via automation in 5-10 minutes.',
            feedback: {
              rating: 'effective',
              text: 'Delivers <15 minute RTO while maintaining cost under the 1.5x budget threshold.',
            },
          },
          {
            id: 'c-active-active',
            label: 'Full Multi-Site Active-Active: 100% compute capacity running continuously in both regions',
            description: 'Instant zero-minute failover.',
            feedback: {
              rating: 'partial',
              text: 'Delivers instant failover, but running 100% compute fleets in both regions exceeds the 1.5x budget constraint.',
            },
          },
          {
            id: 'c-pilot-light',
            label: 'Pilot Light: Dormant compute with pre-baked images spun up on demand',
            description: 'Compute remains shut off until disaster.',
            feedback: {
              rating: 'effective',
              text: 'Extremely cost-effective and can meet a 15-minute RTO if infrastructure provisioning is fully automated.',
            },
          },
          {
            id: 'c-rebuild-scratch',
            label: 'Manual Rebuild: Rebuild VMs from scratch after an outage is confirmed',
            description: 'Deploy new instances manually without automation.',
            feedback: {
              rating: 'ineffective',
              text: 'Manual VM installation takes hours and completely misses the 15-minute RTO requirement.',
            },
          },
        ],
      },
      {
        id: 'data',
        question: 'Cross-Region Data Replication Strategy',
        type: 'multi-choice',
        options: [
          {
            id: 'd-async-replica',
            label: 'Continuous asynchronous database replication with automated replication lag monitoring',
            description: 'Zero penalty on primary write latency; typical replication lag of 200ms to 2 seconds.',
            feedback: {
              rating: 'effective',
              text: 'Meets the <1 minute RPO requirement without violating the checkout transaction latency SLA.',
            },
          },
          {
            id: 'd-sync-multiregion',
            label: 'Synchronous cross-region 2-phase commit across 1,500 km',
            description: 'Guarantees zero RPO.',
            feedback: {
              rating: 'ineffective',
              text: 'Speed-of-light network transit across 1,500 km adds 25ms to every write, violating the checkout transaction SLA.',
            },
          },
          {
            id: 'd-nightly-backup',
            label: 'Nightly database backups exported to secondary region object storage',
            description: 'Once-a-day snapshot dumps.',
            feedback: {
              rating: 'ineffective',
              text: 'Nightly backups leave an RPO of up to 24 hours, grossly violating the 1-minute RPO mandate.',
            },
          },
        ],
      },
      {
        id: 'traffic',
        question: 'Global Ingress & Traffic Routing Strategy',
        type: 'multi-choice',
        options: [
          {
            id: 't-dns-failover',
            label: 'Global Anycast / DNS traffic director with fast health probing (60s TTL) and failover routing policies',
            description: 'Continuously monitors primary region health and steers traffic to secondary region upon failure.',
            feedback: {
              rating: 'effective',
              text: 'Enables rapid, automated traffic redirection to the secondary region.',
            },
          },
          {
            id: 't-manual-ip',
            label: 'Manual DNS registrar IP update during an emergency',
            description: 'Manually editing DNS A-records in a domain registrar console.',
            feedback: {
              rating: 'ineffective',
              text: 'Manual DNS updates take hours to propagate across global ISP caches, violating the 15-minute RTO.',
            },
          },
        ],
      },
      {
        id: 'testing',
        question: 'Testing Cadence and Governance Strategy',
        type: 'multi-choice',
        options: [
          {
            id: 'ops-gameday',
            label: 'Automated quarterly DR game days in an isolated test network and supervised failover runbooks',
            description: 'Validates replica integrity and boot scripts without risking production traffic.',
            feedback: {
              rating: 'effective',
              text: 'Satisfies banking compliance mandates and ensures staff are trained when real emergencies occur.',
            },
          },
          {
            id: 'ops-never-test',
            label: 'Never test disaster recovery to avoid accidental disruptions',
            description: 'Rely on cloud provider marketing guarantees.',
            feedback: {
              rating: 'ineffective',
              text: 'Untested disaster recovery failover almost always fails in real crises due to configuration drift.',
            },
          },
        ],
      },
    ],
    solutions: [
      {
        id: 'warm-standby-solution',
        decisionValues: {
          compute: ['c-warm-standby'],
          data: ['d-async-replica'],
          traffic: ['t-dns-failover'],
          testing: ['ops-gameday'],
        },
        assessment: 'optimal',
        explanation:
          'Warm Standby with continuous asynchronous replication achieves an RTO of ~8 minutes and RPO of <2 seconds. It maintains costs below the 1.5x budget limit, satisfies regulatory testing with isolated drills, and prevents transaction latency penalties.',
        tradeoffs: 'Asynchronous replication incurs a minimal loss window (<1s) during catastrophic unannounced primary region destruction, which is accepted by the business.',
      },
      {
        id: 'pilot-light-solution',
        decisionValues: {
          compute: ['c-pilot-light'],
          data: ['d-async-replica'],
          traffic: ['t-dns-failover'],
          testing: ['ops-gameday'],
        },
        assessment: 'acceptable',
        explanation:
          'Pilot Light keeps compute dormant, keeping costs very low (~1.2x). With automated Infrastructure as Code pipelines, compute spins up in 12-14 minutes, barely satisfying the 15-minute RTO.',
        tradeoffs: 'Higher recovery time than Warm Standby and greater sensitivity to cloud capacity constraints during a regional disaster.',
      },
      {
        id: 'problematic-manual-solution',
        decisionValues: {
          compute: ['c-rebuild-scratch'],
          data: ['d-nightly-backup'],
          traffic: ['t-manual-ip'],
          testing: ['ops-never-test'],
        },
        assessment: 'problematic',
        explanation:
          'Manual rebuilding with nightly backups and no testing fails every single requirement. RTO will exceed 24 hours and up to a full day of financial transactions will be permanently lost.',
        tradeoffs: 'Lowest monetary cost, but complete operational failure during an incident.',
      },
    ],
  },
};

export const content: ConceptContentModule = {
  lessons: {
    'rto-rpo-and-disaster-recovery-fundamentals': rtoRpoFundamentals,
    'disaster-recovery-strategies': drStrategiesLesson,
    'azure-disaster-recovery': azureDisasterRecovery,
    'aws-disaster-recovery': awsDisasterRecovery,
    'disaster-recovery-comparison': disasterRecoveryComparison,
  },
  labs: {
    'design-a-disaster-recovery-strategy-lab': drChallengeLab,
  },
  simulations: {},
};

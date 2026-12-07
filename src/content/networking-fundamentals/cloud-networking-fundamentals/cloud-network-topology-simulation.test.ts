import { describe, expect, it } from 'vitest';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import type { SimulationParams } from '../../../engines/simulation/types';
import {
  cloudNetworkTopologySimulation,
  hasScopedDatabaseSecurity,
  hasValidPrivateOutboundTopology,
  hasVerifiedExpectedFlowOutcome,
} from './cloud-network-topology-simulation';
import { cloudNetworkingFundamentals } from './index';
import { content as vnetsContent } from './cloud-vnets-vpcs-subnets-and-routing';
import { content as connectivityContent } from './cloud-connectivity-security-and-reference-architectures';

describe('cloudNetworkTopologySimulation (net-sim-cloud-network-topology)', () => {
  it('exposes exact simulation id, 5 parameters, and 5 deterministic steps (6 history entries)', () => {
    expect(cloudNetworkTopologySimulation.id).toBe('net-sim-cloud-network-topology');
    expect(cloudNetworkTopologySimulation.parameters.map((p) => p.key)).toEqual([
      'providerView',
      'trafficFlow',
      'igwAttached',
      'natGatewayConfigured',
      'dbSecurityGroupScoped',
    ]);

    const defaultParams: SimulationParams = {
      providerView: 'aws-vpc',
      trafficFlow: 'private-app-os-updates',
      igwAttached: true,
      natGatewayConfigured: false,
      dbSecurityGroupScoped: false,
    };

    const runA = computeHistory(cloudNetworkTopologySimulation, defaultParams);
    const runB = computeHistory(cloudNetworkTopologySimulation, defaultParams);

    expect(runA).toHaveLength(6);
    expect(runA).toEqual(runB);
    // Verify non-mutation of earlier history snapshots
    expect(runA[0]!.state.completedStep).toBe(0);
    expect(runA[0]!.state.traceHops).toHaveLength(0);
    expect(runA[5]!.state.completedStep).toBe(5);
    expect(runA[5]!.state.traceHops).toHaveLength(5);
  });

  it('models 5 reserved IPs per /24 subnet (251 usable) and contrasts AWS single-AZ vs Azure regional subnets', () => {
    const awsHistory = computeHistory(cloudNetworkTopologySimulation, {
      providerView: 'aws-vpc',
      trafficFlow: 'user-https-to-web-app-db',
      igwAttached: true,
      natGatewayConfigured: true,
      dbSecurityGroupScoped: true,
    });
    const azureHistory = computeHistory(cloudNetworkTopologySimulation, {
      providerView: 'azure-vnet',
      trafficFlow: 'user-https-to-web-app-db',
      igwAttached: true,
      natGatewayConfigured: true,
      dbSecurityGroupScoped: true,
    });

    const awsStep1 = awsHistory[1]!.state;
    const azureStep1 = azureHistory[1]!.state;

    expect(awsStep1.subnets).toHaveLength(3);
    expect(awsStep1.subnets.every((s) => s.reservedIps === 5 && s.usableHostIps === 251)).toBe(true);
    expect(awsStep1.subnets[0]!.azScope).toContain('Single AZ');

    expect(azureStep1.subnets).toHaveLength(3);
    expect(azureStep1.subnets.every((s) => s.reservedIps === 5 && s.usableHostIps === 251)).toBe(true);
    expect(azureStep1.subnets[0]!.azScope).toContain('Regional');
  });

  it('drops private outbound updates when NAT Gateway is missing and delivers when configured with IGW', () => {
    const missingNat = computeHistory(cloudNetworkTopologySimulation, {
      providerView: 'aws-vpc',
      trafficFlow: 'private-app-os-updates',
      igwAttached: true,
      natGatewayConfigured: false,
      dbSecurityGroupScoped: true,
    });
    expect(missingNat[5]!.state.finalOutcome).toBe('dropped-routing');
    expect(missingNat[5]!.state.natUsed).toBe(false);
    expect(hasValidPrivateOutboundTopology(missingNat[5]!.state)).toBe(false);

    const workingNat = computeHistory(cloudNetworkTopologySimulation, {
      providerView: 'aws-vpc',
      trafficFlow: 'private-app-os-updates',
      igwAttached: true,
      natGatewayConfigured: true,
      dbSecurityGroupScoped: true,
    });
    expect(workingNat[5]!.state.finalOutcome).toBe('delivered');
    expect(workingNat[5]!.state.natUsed).toBe(true);
    expect(hasValidPrivateOutboundTopology(workingNat[5]!.state)).toBe(true);
    expect(hasScopedDatabaseSecurity(workingNat[5]!.state)).toBe(true);
    expect(hasVerifiedExpectedFlowOutcome(workingNat[5]!.state)).toBe(true);
  });

  it('captures AWS NAT Gateway upstream IGW dependency vs Azure NAT Gateway standalone outbound path', () => {
    const awsNoIgw = computeHistory(cloudNetworkTopologySimulation, {
      providerView: 'aws-vpc',
      trafficFlow: 'private-app-os-updates',
      igwAttached: false,
      natGatewayConfigured: true,
      dbSecurityGroupScoped: true,
    });
    expect(awsNoIgw[5]!.state.finalOutcome).toBe('dropped-routing');
    expect(awsNoIgw[5]!.state.natUsed).toBe(false);
    expect(hasValidPrivateOutboundTopology(awsNoIgw[5]!.state)).toBe(false);

    const azureNoPublicWeb = computeHistory(cloudNetworkTopologySimulation, {
      providerView: 'azure-vnet',
      trafficFlow: 'private-app-os-updates',
      igwAttached: false,
      natGatewayConfigured: true,
      dbSecurityGroupScoped: true,
    });
    expect(azureNoPublicWeb[5]!.state.finalOutcome).toBe('delivered');
    expect(azureNoPublicWeb[5]!.state.natUsed).toBe(true);
    expect(hasValidPrivateOutboundTopology(azureNoPublicWeb[5]!.state)).toBe(true);
  });

  it('evaluates 3-tier HTTPS delivery, overpermissive DB rules, and direct internet-to-private-DB isolation', () => {
    const threeTierUnscoped = computeHistory(cloudNetworkTopologySimulation, {
      providerView: 'aws-vpc',
      trafficFlow: 'user-https-to-web-app-db',
      igwAttached: true,
      natGatewayConfigured: true,
      dbSecurityGroupScoped: false,
    });
    expect(threeTierUnscoped[5]!.state.finalOutcome).toBe('delivered');
    expect(threeTierUnscoped[5]!.state.securityPosture).toBe('overpermissive-db-rule');
    expect(hasScopedDatabaseSecurity(threeTierUnscoped[5]!.state)).toBe(false);

    const directDbAttack = computeHistory(cloudNetworkTopologySimulation, {
      providerView: 'azure-vnet',
      trafficFlow: 'internet-direct-to-private-db',
      igwAttached: true,
      natGatewayConfigured: true,
      dbSecurityGroupScoped: true,
    });
    expect(directDbAttack[5]!.state.finalOutcome).toBe('blocked-unroutable-private');
    expect(directDbAttack[5]!.state.natUsed).toBe(false);
    expect(hasScopedDatabaseSecurity(directDbAttack[5]!.state)).toBe(true);
    expect(hasVerifiedExpectedFlowOutcome(directDbAttack[5]!.state)).toBe(true);
  });

  it('aligns Category 9 metadata, lessons, practice refs, lab bindings, and ADR-009 scene asset rules', () => {
    expect(cloudNetworkingFundamentals.id).toBe('cloud-networking-fundamentals');
    expect(cloudNetworkingFundamentals.concepts.map((c) => c.id)).toEqual([
      'cloud-vnets-vpcs-subnets-and-routing',
      'cloud-connectivity-security-and-reference-architectures',
    ]);

    const c1Lesson1 = vnetsContent.lessons['net-cloud-vnets-vpcs-subnets-and-routing'];
    expect(c1Lesson1?.activityRefs).toEqual([
      {
        kind: 'practice',
        id: 'net-practice-scenario-cloud-egress',
        title: 'Design Secure Outbound Internet Egress for Private Subnets',
      },
    ]);

    expect(Object.keys(connectivityContent.labs)).toEqual(['net-sim-cloud-network-topology']);
    expect(connectivityContent.simulations['net-sim-cloud-network-topology']?.simulationId).toBe(
      'net-sim-cloud-network-topology',
    );

    // Verify ADR-009: no node.asset set on Category 9 cloud scenes
    const allLessons = [
      ...Object.values(vnetsContent.lessons),
      ...Object.values(connectivityContent.lessons),
    ];
    for (const lesson of allLessons) {
      if (lesson.visualization) {
        expect(lesson.visualization.description?.length).toBeGreaterThan(10);
        for (const node of lesson.visualization.nodes) {
          expect(node.asset).toBeUndefined();
        }
      }
    }
  });

  it('keeps routeEntries unmatched when igwAttached is false on 3-tier ingress and flags unscoped DB rules on direct attack', () => {
    for (const providerView of ['aws-vpc', 'azure-vnet'] as const) {
      const noIgwIngress = computeHistory(cloudNetworkTopologySimulation, {
        providerView,
        trafficFlow: 'user-https-to-web-app-db',
        igwAttached: false,
        natGatewayConfigured: true,
        dbSecurityGroupScoped: true,
      });
      const step2 = noIgwIngress[2]!.state;
      expect(step2.selectedNextHop).toBeNull();
      expect(step2.routeEntries.every((r) => !r.matched)).toBe(true);
      expect(noIgwIngress[5]!.state.finalOutcome).toBe('dropped-routing');
    }

    const unscopedDirectAttack = computeHistory(cloudNetworkTopologySimulation, {
      providerView: 'aws-vpc',
      trafficFlow: 'internet-direct-to-private-db',
      igwAttached: true,
      natGatewayConfigured: true,
      dbSecurityGroupScoped: false,
    })[5]!.state;
    expect(unscopedDirectAttack.finalOutcome).toBe('blocked-unroutable-private');
    expect(unscopedDirectAttack.securityPosture).toBe('overpermissive-db-rule');
    expect(hasScopedDatabaseSecurity(unscopedDirectAttack)).toBe(false);
  });
});

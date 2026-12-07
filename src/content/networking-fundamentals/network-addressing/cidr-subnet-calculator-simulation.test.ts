import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import type { SimulationLab } from '../../types';
import {
  cidrSubnetCalculatorSimulation,
  findRecommendedPrefix,
  hasCompletedValidForwardingCheck,
  hasValidCidrBoundaries,
  meetsRequiredHostCapacity,
} from './cidr-subnet-calculator-simulation';
import { renderCidrSubnetCalculatorState } from './cidr-subnet-calculator-view';
import { content as subnetsContent } from './subnets-cidr-and-gateways';
import { content as addressingContent } from './mac-ipv4-and-ipv6-addressing';
import { macIpv4AndIpv6Addressing, subnetsCidrAndGateways } from './meta';
import { networkAddressing } from './index';

describe('cidrSubnetCalculatorSimulation deterministic history and validation rules', () => {
  it('produces identical 5-entry history (Initial + 4 steps) for identical inputs', () => {
    const params = {
      ip: '192.168.1.10',
      prefixLength: 24,
      mode: 'standard',
      requiredHosts: 50,
      destinationIp: '192.168.1.200',
    };

    const runA = computeHistory(cidrSubnetCalculatorSimulation, params);
    const runB = computeHistory(cidrSubnetCalculatorSimulation, params);

    expect(runA).toHaveLength(5);
    expect(runA).toEqual(runB);

    expect(runA[0]!.state.stage).toBe(0);
    expect(runA[0]!.state.calculation).toBeNull();

    expect(runA[1]!.state.stage).toBe(1);
    expect(runA[1]!.state.calculation?.normalizedCidr).toBe('192.168.1.0/24');
    expect(runA[1]!.state.hostBitsNonZero).toBe(true);

    expect(runA[2]!.state.stage).toBe(2);
    expect(runA[2]!.state.calculation?.usableHostCount).toBe(254);

    expect(runA[3]!.state.stage).toBe(3);
    expect(runA[3]!.state.capacityAudit?.meetsRequirement).toBe(true);
    expect(runA[3]!.state.capacityAudit?.recommendedPrefix).toBe(26);

    expect(runA[4]!.state.stage).toBe(4);
    expect(runA[4]!.state.forwardingCheck?.outcome).toBe('direct-layer2-lan');
    expect(runA[4]!.state.forwardingCheck?.sameSubnet).toBe(true);
  });

  it('evaluates all SimulationLab validationRules across both PASS and FAIL states', () => {
    const simLab = subnetsContent.labs['net-sim-cidr-subnet-calculator']!.content as SimulationLab;
    expect(simLab.simulationId).toBe(cidrSubnetCalculatorSimulation.id);
    expect(simLab.parameters).toEqual([]);
    expect(simLab.validationRules.length).toBeGreaterThanOrEqual(2);

    // Passing run at Step 4
    const passingHistory = computeHistory(cidrSubnetCalculatorSimulation, {
      ip: '10.0.1.20',
      prefixLength: 27, // 32 - 5 = 27 usable in AWS VPC
      mode: 'aws-vpc',
      requiredHosts: 13,
      destinationIp: '8.8.8.8',
    });

    // Fail at Initial State (stage 0) for all rules
    const initialState = passingHistory[0]!.state;
    for (const rule of simLab.validationRules) {
      expect(rule.check(initialState)).toBe(false);
    }

    // Pass at Step 4 for all rules
    const finalPassState = passingHistory[4]!.state;
    expect(finalPassState.forwardingCheck?.outcome).toBe('default-gateway-routed');
    expect(finalPassState.forwardingCheck?.defaultGatewayIp).toBe('10.0.1.1');
    for (const rule of simLab.validationRules) {
      expect(rule.check(finalPassState)).toBe(true);
    }

    // Fail capacity rule when /28 in AWS VPC (11 usable) is asked for 13 hosts, and fail forwarding rule when dest is 0.0.0.0
    const failingHistory = computeHistory(cidrSubnetCalculatorSimulation, {
      ip: '10.0.1.10',
      prefixLength: 28,
      mode: 'aws-vpc',
      requiredHosts: 13,
      destinationIp: '0.0.0.0',
    });
    const finalFailState = failingHistory[4]!.state;
    expect(hasValidCidrBoundaries(finalFailState)).toBe(true);
    expect(meetsRequiredHostCapacity(finalFailState)).toBe(false);
    expect(hasCompletedValidForwardingCheck(finalFailState)).toBe(false);

    // Fail boundary rule on malformed IP
    const malformedHistory = computeHistory(cidrSubnetCalculatorSimulation, {
      ip: '999.168.1.1',
      prefixLength: 24,
      mode: 'standard',
      requiredHosts: 10,
      destinationIp: '192.168.1.2',
    });
    expect(hasValidCidrBoundaries(malformedHistory[4]!.state)).toBe(false);
  });

  it('models /12, /31 RFC 3021, /32 host routes, and 127.0.0.1 loopback destinations accurately', () => {
    const rfc3021History = computeHistory(cidrSubnetCalculatorSimulation, {
      ip: '10.99.0.6',
      prefixLength: 31,
      mode: 'standard',
      requiredHosts: 2,
      destinationIp: '10.99.0.7',
    });
    const step4Rfc3021 = rfc3021History[4]!.state;
    expect(step4Rfc3021.calculation?.usableHostCount).toBe(2);
    expect(step4Rfc3021.calculation?.broadcastAddress).toBeNull();
    expect(step4Rfc3021.forwardingCheck?.sameSubnet).toBe(true);
    expect(step4Rfc3021.forwardingCheck?.defaultGatewayIp).toBe('10.99.0.7');

    const loopbackDestHistory = computeHistory(cidrSubnetCalculatorSimulation, {
      ip: '172.20.5.10',
      prefixLength: 12,
      mode: 'standard',
      requiredHosts: 1000,
      destinationIp: '127.0.0.1',
    });
    expect(loopbackDestHistory[4]!.state.calculation?.normalizedCidr).toBe('172.16.0.0/12');
    expect(loopbackDestHistory[4]!.state.forwardingCheck?.outcome).toBe('loopback-kernel');

    expect(findRecommendedPrefix(2, 'standard')).toBe(31);
    expect(findRecommendedPrefix(1, 'standard')).toBe(32);
    expect(findRecommendedPrefix(3, 'azure-vnet')).toBe(29);
    expect(findRecommendedPrefix(11, 'aws-vpc')).toBe(28);
  });

  it('renders accessible SVG binary boundary diagram and stage sections without errors', () => {
    const history = computeHistory(cidrSubnetCalculatorSimulation, {
      ip: '192.168.1.10',
      prefixLength: 26,
      mode: 'aws-vpc',
      requiredHosts: 40,
      destinationIp: '192.168.1.200',
    });

    render(renderCidrSubnetCalculatorState(history[4]!.state));
    expect(
      screen.getByRole('img', { name: /32-bit IPv4 boundary split at \/26/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/OFF-SUBNET \(Send to Default Gateway\)/i)).toBeInTheDocument();
  });

  it('keeps Category 2 metadata and content keys strictly aligned', () => {
    expect(networkAddressing.id).toBe('network-addressing');
    expect(networkAddressing.concepts.map((c) => c.id)).toEqual([
      'mac-ipv4-and-ipv6-addressing',
      'subnets-cidr-and-gateways',
    ]);

    expect(Object.keys(addressingContent.lessons)).toEqual(
      macIpv4AndIpv6Addressing.lessons!.map((l) => l.id),
    );
    expect(Object.keys(addressingContent.labs)).toEqual(
      macIpv4AndIpv6Addressing.labs!.map((l) => l.id),
    );

    expect(Object.keys(subnetsContent.lessons)).toEqual(
      subnetsCidrAndGateways.lessons!.map((l) => l.id),
    );
    expect(Object.keys(subnetsContent.labs)).toEqual(
      subnetsCidrAndGateways.labs!.map((l) => l.id),
    );
    expect(Object.keys(subnetsContent.simulations)).toEqual(['net-sim-cidr-subnet-calculator']);
  });

  it('enforces cloud prefix bounds, handles 255.255.255.255 limited broadcast, /0 null gateway, and same-host-local', () => {
    expect(findRecommendedPrefix(1, 'aws-vpc')).toBe(28);
    expect(findRecommendedPrefix(3, 'aws-vpc')).toBe(28);
    expect(findRecommendedPrefix(100000, 'aws-vpc')).toBeNull();

    const limitedBroadcast = computeHistory(cidrSubnetCalculatorSimulation, {
      ip: '192.168.1.10',
      prefixLength: 24,
      mode: 'standard',
      requiredHosts: 10,
      destinationIp: '255.255.255.255',
    })[4]!.state;
    expect(limitedBroadcast.forwardingCheck?.outcome).toBe('limited-broadcast-lan');
    expect(limitedBroadcast.forwardingCheck?.validDestination).toBe(true);
    expect(limitedBroadcast.forwardingCheck?.sameSubnet).toBe(true);
    render(renderCidrSubnetCalculatorState(limitedBroadcast));
    expect(screen.getByText(/LIMITED BROADCAST \(Local Link Only\)/i)).toBeInTheDocument();

    const defaultRoute = computeHistory(cidrSubnetCalculatorSimulation, {
      ip: '0.0.0.0',
      prefixLength: 0,
      mode: 'standard',
      requiredHosts: 10,
      destinationIp: '8.8.8.8',
    })[4]!.state;
    expect(defaultRoute.forwardingCheck?.defaultGatewayIp).toBeNull();

    const sameHost = computeHistory(cidrSubnetCalculatorSimulation, {
      ip: '192.168.1.10',
      prefixLength: 24,
      mode: 'standard',
      requiredHosts: 10,
      destinationIp: '192.168.1.10',
    })[4]!.state;
    expect(sameHost.forwardingCheck?.outcome).toBe('same-host-local');
    expect(sameHost.forwardingCheck?.validDestination).toBe(true);
  });
});

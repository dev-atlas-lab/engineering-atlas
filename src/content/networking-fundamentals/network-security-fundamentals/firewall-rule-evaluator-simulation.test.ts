import { describe, expect, it } from 'vitest';
import { computeHistory } from '../../../engines/simulation/use-simulation';
import type { SimulationLab } from '../../types';
import {
  firewallRuleEvaluatorSimulation,
  firewallRuleEvaluatorValidationRules,
  hasAllowedEndToEndSession,
  hasCompletedFullEvaluation,
  hasLeastPrivilegePolicyPosture,
  ipMatchesCidr,
  parseIpv4ToUint32,
} from './firewall-rule-evaluator-simulation';
import { content as firewallsContent } from './firewalls-stateful-filtering-and-nacls';
import { networkSecurityFundamentals } from './index';
import { content as natPatContent } from './nat-pat-and-network-segmentation';

describe('firewallRuleEvaluatorSimulation (net-sim-firewall-rule-evaluator)', () => {
  it('exposes exact id net-sim-firewall-rule-evaluator and expected controllable parameters', () => {
    expect(firewallRuleEvaluatorSimulation.id).toBe('net-sim-firewall-rule-evaluator');
    expect(firewallRuleEvaluatorSimulation.parameters.map((p) => p.key)).toEqual([
      'firewallMode',
      'direction',
      'protocol',
      'sourceIp',
      'destinationIp',
      'sourcePort',
      'destinationPort',
      'allowEphemeralReturnRule',
      'ruleOrderingMode',
    ]);
  });

  it('evaluates stateful HTTPS (:443) deterministically with automatic conntrack return even without ephemeral rules', () => {
    const params = {
      firewallMode: 'stateful-sg',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '198.51.100.42',
      destinationIp: '10.20.2.18',
      sourcePort: 52140,
      destinationPort: 443,
      allowEphemeralReturnRule: false,
      ruleOrderingMode: 'least-privilege',
    };

    const historyA = computeHistory(firewallRuleEvaluatorSimulation, params);
    const historyB = computeHistory(firewallRuleEvaluatorSimulation, params);

    expect(historyA).toEqual(historyB);
    // Initial + 5 deterministic stages = 6 snapshots
    expect(historyA).toHaveLength(6);

    // Immutability check: earlier history snapshots remain unmutated after later steps
    expect(historyA[0]!.state.stage).toBe(0);
    expect(historyA[0]!.state.forwardTuple).toBeNull();
    expect(historyA[1]!.state.stage).toBe(1);
    expect(historyA[1]!.state.forwardVerdict).toBe('PENDING');
    expect(historyA[2]!.state.stage).toBe(2);
    expect(historyA[2]!.state.conntrackEntry).toBeNull();

    // Step 3 inserts stateful conntrack entry
    expect(historyA[3]!.state.conntrackStatus).toBe('inserted');
    expect(historyA[3]!.state.conntrackEntry?.replyTuple).toEqual({
      protocol: 'TCP',
      sourceIp: '10.20.2.18',
      sourcePort: 443,
      destinationIp: '198.51.100.42',
      destinationPort: 52140,
      direction: 'outbound',
    });

    // Step 4 & Step 5 permit return traffic via CONNTRACK-ESTABLISHED despite allowEphemeralReturnRule=false
    const finalState = historyA[5]!.state;
    expect(finalState.forwardVerdict).toBe('ALLOW');
    expect(finalState.forwardMatchedRuleId).toBe('IN-100');
    expect(finalState.returnVerdict).toBe('ALLOW');
    expect(finalState.returnMatchedRuleId).toBe('CONNTRACK-ESTABLISHED');
    expect(finalState.finalVerdict).toBe('ALLOW');
    expect(finalState.effectiveMatchedRuleId).toBe('IN-100 + CONNTRACK-ESTABLISHED');

    // Intermediate state fails stage-5 completion gate; final state passes all 3 ValidationRules
    expect(hasCompletedFullEvaluation(historyA[4]!.state)).toBe(false);
    for (const rule of firewallRuleEvaluatorValidationRules) {
      expect(rule.check(finalState)).toBe(true);
    }
  });

  it('models stateless NACL return-path drop when outbound ephemeral rule is missing and restores flow when enabled', () => {
    const missingEphemeralHistory = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateless-nacl',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '198.51.100.42',
      destinationIp: '10.20.2.18',
      sourcePort: 52140,
      destinationPort: 443,
      allowEphemeralReturnRule: false,
      ruleOrderingMode: 'least-privilege',
    });

    const droppedFinal = missingEphemeralHistory[5]!.state;
    expect(droppedFinal.forwardVerdict).toBe('ALLOW');
    expect(droppedFinal.forwardMatchedRuleId).toBe('IN-100');
    expect(droppedFinal.conntrackStatus).toBe('stateless-bypassed');
    expect(droppedFinal.conntrackEntry).toBeNull();
    expect(droppedFinal.returnVerdict).toBe('DENY');
    expect(droppedFinal.returnMatchedRuleId).toBe('OUT-DEFAULT');
    expect(droppedFinal.finalVerdict).toBe('DENY');
    expect(hasCompletedFullEvaluation(droppedFinal)).toBe(true);
    expect(hasAllowedEndToEndSession(droppedFinal)).toBe(false);
    expect(hasLeastPrivilegePolicyPosture(droppedFinal)).toBe(true);

    const withEphemeralHistory = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateless-nacl',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '198.51.100.42',
      destinationIp: '10.20.2.18',
      sourcePort: 52140,
      destinationPort: 443,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'least-privilege',
    });

    const allowedFinal = withEphemeralHistory[5]!.state;
    expect(allowedFinal.returnVerdict).toBe('ALLOW');
    expect(allowedFinal.returnMatchedRuleId).toBe('OUT-140');
    expect(allowedFinal.finalVerdict).toBe('ALLOW');
    expect(allowedFinal.effectiveMatchedRuleId).toBe('IN-100 + OUT-140');
    expect(hasAllowedEndToEndSession(allowedFinal)).toBe(true);
    expect(hasLeastPrivilegePolicyPosture(allowedFinal)).toBe(true);
    expect(firewallRuleEvaluatorValidationRules.every((r) => r.check(allowedFinal))).toBe(true);
    expect(allowedFinal.securityAudit.exposedSensitiveRuleIds).toEqual([]);
    expect(
      allowedFinal.securityAudit.findings.some((f) =>
        f.includes('pair subnet NACLs with stateful ENI Security Groups'),
      ),
    ).toBe(true);
    expect(hasCompletedFullEvaluation(null)).toBe(false);
    expect(hasAllowedEndToEndSession(undefined)).toBe(false);
    expect(hasLeastPrivilegePolicyPosture(null)).toBe(false);
  });

  it('enforces least-privilege SSH (:22) from Bastion CIDR while failing posture check on overly permissive 0.0.0.0/0:22', () => {
    // Public internet caller denied under least-privilege
    const internetSshDenied = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateful-sg',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '198.51.100.42',
      destinationIp: '10.20.2.18',
      sourcePort: 55100,
      destinationPort: 22,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;

    expect(internetSshDenied.forwardVerdict).toBe('DENY');
    expect(internetSshDenied.forwardMatchedRuleId).toBe('IN-DEFAULT');
    expect(internetSshDenied.returnVerdict).toBe('NOT_REACHED');
    expect(hasAllowedEndToEndSession(internetSshDenied)).toBe(false);
    expect(hasLeastPrivilegePolicyPosture(internetSshDenied)).toBe(true);

    // World-open 0.0.0.0/0:22 permits connection but FAILS least-privilege validation rule!
    const worldOpenSsh = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateful-sg',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '198.51.100.42',
      destinationIp: '10.20.2.18',
      sourcePort: 55100,
      destinationPort: 22,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'overly-permissive-ssh',
    })[5]!.state;

    expect(worldOpenSsh.finalVerdict).toBe('ALLOW');
    expect(hasAllowedEndToEndSession(worldOpenSsh)).toBe(true);
    expect(hasLeastPrivilegePolicyPosture(worldOpenSsh)).toBe(false);
    expect(worldOpenSsh.securityAudit.exposedSensitiveRuleIds).toContain('IN-110');

    // Bastion host (10.20.1.15) under least-privilege passes ALL 3 validation rules
    const bastionSsh = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateful-sg',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '10.20.1.15',
      destinationIp: '10.20.2.18',
      sourcePort: 55100,
      destinationPort: 22,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;

    expect(bastionSsh.finalVerdict).toBe('ALLOW');
    expect(bastionSsh.forwardMatchedRuleId).toBe('IN-110');
    expect(hasAllowedEndToEndSession(bastionSsh)).toBe(true);
    expect(hasLeastPrivilegePolicyPosture(bastionSsh)).toBe(true);
  });

  it('detects shadowed allow rules when higher-priority broad deny rule matches first', () => {
    const shadowedInbound = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateful-sg',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '198.51.100.42',
      destinationIp: '10.20.2.18',
      sourcePort: 52140,
      destinationPort: 443,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'shadowed-deny-before-allow',
    })[5]!.state;

    expect(shadowedInbound.forwardVerdict).toBe('DENY');
    expect(shadowedInbound.forwardMatchedRuleId).toBe('IN-90');
    expect(shadowedInbound.shadowedAllowRuleId).toBe('IN-100');
    expect(shadowedInbound.securityAudit.hasShadowedRules).toBe(true);
    expect(shadowedInbound.securityAudit.shadowedRuleIds).toEqual(['IN-100', 'IN-110', 'OUT-100']);
    expect(hasAllowedEndToEndSession(shadowedInbound)).toBe(false);
    expect(hasLeastPrivilegePolicyPosture(shadowedInbound)).toBe(false);
  });

  it('handles outbound PostgreSQL (:5432), UDP DNS (:53), ICMP port normalization, and malformed header inputs cleanly', () => {
    // Outbound DB connection to isolated DB subnet 10.20.3.30:5432
    const outboundDb = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateless-nacl',
      direction: 'outbound',
      protocol: 'TCP',
      sourceIp: '10.20.2.18',
      destinationIp: '10.20.3.30',
      sourcePort: 49812,
      destinationPort: 5432,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;

    expect(outboundDb.finalVerdict).toBe('ALLOW');
    expect(outboundDb.effectiveMatchedRuleId).toBe('OUT-110 + IN-140');

    // Outbound ICMP normalizes ports to 0 and drops return Echo Reply on external IP when stateless ephemeral/reply rules are off
    const outboundIcmpDropped = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateless-nacl',
      direction: 'outbound',
      protocol: 'ICMP',
      sourceIp: '10.20.2.18',
      destinationIp: '8.8.8.8',
      sourcePort: 12345,
      destinationPort: 80,
      allowEphemeralReturnRule: false,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;

    expect(outboundIcmpDropped.forwardTuple?.sourcePort).toBe(0);
    expect(outboundIcmpDropped.forwardTuple?.destinationPort).toBe(0);
    expect(outboundIcmpDropped.forwardVerdict).toBe('ALLOW');
    expect(outboundIcmpDropped.returnVerdict).toBe('DENY');
    expect(outboundIcmpDropped.returnMatchedRuleId).toBe('IN-DEFAULT');

    // Boundary / malformed IPv4 & port checks
    expect(parseIpv4ToUint32('999.0.0.1')).toBeNull();
    expect(parseIpv4ToUint32('10.20.02.18')).toBeNull();
    expect(ipMatchesCidr('10.20.2.18', '0.0.0.0/0')).toBe(true);
    expect(ipMatchesCidr('10.20.2.18', '10.20.2.0/24')).toBe(true);
    expect(ipMatchesCidr('10.20.3.18', '10.20.2.0/24')).toBe(false);

    const invalidIpState = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateful-sg',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '10.20.2.999',
      destinationIp: '10.20.2.18',
      sourcePort: 52140,
      destinationPort: 443,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;

    expect(invalidIpState.inputError).not.toBeNull();
    expect(invalidIpState.finalVerdict).toBe('DENY');
    expect(hasCompletedFullEvaluation(invalidIpState)).toBe(false);
    expect(hasAllowedEndToEndSession(invalidIpState)).toBe(false);
    expect(hasLeastPrivilegePolicyPosture(invalidIpState)).toBe(false);
  });

  it('verifies Category 7 metadata, practice binding, simulation binding, and SVG scene invariants', () => {
    expect(networkSecurityFundamentals.id).toBe('network-security-fundamentals');
    expect(networkSecurityFundamentals.concepts.map((c) => c.id)).toEqual([
      'firewalls-stateful-filtering-and-nacls',
      'nat-pat-and-network-segmentation',
    ]);

    // Practice activity binding on first lesson of Concept 17
    const firstLesson = firewallsContent.lessons['net-firewalls-stateful-filtering-and-nacls']!;
    expect(firstLesson.activityRefs).toEqual([
      {
        kind: 'practice',
        id: 'net-practice-json-firewall-rules',
        title: 'Harden a Cloud Security Group Policy',
      },
    ]);

    // Simulation lab binding
    const simLab = firewallsContent.labs['net-sim-firewall-rule-evaluator']!.content as SimulationLab;
    expect(simLab.simulationId).toBe('net-sim-firewall-rule-evaluator');
    expect(simLab.parameters).toEqual([]);
    expect(simLab.validationRules.length).toBeGreaterThanOrEqual(2);
    expect(
      firewallsContent.simulations['net-sim-firewall-rule-evaluator']?.simulationId,
    ).toBe('net-sim-firewall-rule-evaluator');

    // Concept 18 empty labs/simulations
    expect(Object.keys(natPatContent.lessons)).toEqual([
      'net-nat-pat-and-network-segmentation',
      'net-vpn-dmz-and-zero-trust-architecture',
    ]);
    expect(natPatContent.labs).toEqual({});
    expect(natPatContent.simulations).toEqual({});

    // SVG invariants across all 4 lessons
    const allScenes = [
      ...Object.values(firewallsContent.lessons).map((l) => l.visualization),
      ...Object.values(natPatContent.lessons).map((l) => l.visualization),
    ];
    for (const scene of allScenes) {
      expect(scene).toBeDefined();
      if (!scene) continue;
      if (scene.type === 'sequence') {
        expect(scene.states).toHaveLength(scene.edges.length + 1);
      }
      for (const node of scene.nodes) {
        expect(node.asset).toBeUndefined();
      }
      // Every scene explicitly visualizes at least one denied or blocked path
      expect(
        scene.edges.some((e) => e.flow === 'deny' || e.flow === 'blocked'),
      ).toBe(true);
    }
  });

  it('rejects port 0 and 65536 for TCP/UDP, rejects stateless privileged return ports, allows outbound UDP DNS, and omits :0 on ICMP', () => {
    const port0Rejected = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateful-sg',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '198.51.100.42',
      destinationIp: '10.20.2.18',
      sourcePort: 0,
      destinationPort: 443,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;
    expect(port0Rejected.inputError).toContain('1–65535');
    expect(port0Rejected.finalVerdict).toBe('DENY');

    const port65536Rejected = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateful-sg',
      direction: 'inbound',
      protocol: 'UDP',
      sourceIp: '10.20.2.18',
      destinationIp: '10.20.0.2',
      sourcePort: 53120,
      destinationPort: 65536,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;
    expect(port65536Rejected.inputError).toContain('1–65535');

    const privilegedSrcDeniedOnReturn = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateless-nacl',
      direction: 'inbound',
      protocol: 'TCP',
      sourceIp: '198.51.100.42',
      destinationIp: '10.20.2.18',
      sourcePort: 80, // < 1024 fails OUT-140 (1024-65535)
      destinationPort: 443,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;
    expect(privilegedSrcDeniedOnReturn.forwardVerdict).toBe('ALLOW');
    expect(privilegedSrcDeniedOnReturn.returnVerdict).toBe('DENY');
    expect(privilegedSrcDeniedOnReturn.returnMatchedRuleId).toBe('OUT-DEFAULT');

    const outboundUdpDnsPass = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateless-nacl',
      direction: 'outbound',
      protocol: 'UDP',
      sourceIp: '10.20.2.18',
      destinationIp: '10.20.0.2',
      sourcePort: 53120,
      destinationPort: 53,
      allowEphemeralReturnRule: true,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;
    expect(outboundUdpDnsPass.finalVerdict).toBe('ALLOW');
    expect(outboundUdpDnsPass.effectiveMatchedRuleId).toBe('OUT-120 + IN-145');

    const outboundUdpDnsDrop = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateless-nacl',
      direction: 'outbound',
      protocol: 'UDP',
      sourceIp: '10.20.2.18',
      destinationIp: '10.20.0.2',
      sourcePort: 53120,
      destinationPort: 53,
      allowEphemeralReturnRule: false,
      ruleOrderingMode: 'least-privilege',
    })[5]!.state;
    expect(outboundUdpDnsDrop.finalVerdict).toBe('DENY');

    const outboundIcmpDropped = computeHistory(firewallRuleEvaluatorSimulation, {
      firewallMode: 'stateless-nacl',
      direction: 'outbound',
      protocol: 'ICMP',
      sourceIp: '10.20.2.18',
      destinationIp: '8.8.8.8',
      sourcePort: 12345,
      destinationPort: 80,
      allowEphemeralReturnRule: false,
      ruleOrderingMode: 'least-privilege',
    })[4]!.state;
    expect(outboundIcmpDropped.diagnosticSummary).not.toContain('port 0');
  });
});

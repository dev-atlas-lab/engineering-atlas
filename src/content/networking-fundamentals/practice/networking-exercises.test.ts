import { describe, expect, it } from 'vitest';
import { validatePracticeSubmission } from '../../../engines/practice/validate';
import type {
  JsonConfigExercise,
  YamlConfigExercise,
  DebuggingExercise,
} from '../../../engines/practice/types';
import { networkingPracticeExercises } from './networking-exercises';

const EXPECTED_EXERCISE_IDS = [
  'net-practice-matching-osi-layers',
  'net-practice-fill-blank-cidr-subnet',
  'net-practice-ordering-packet-journey',
  'net-practice-choice-tcp-vs-udp',
  'net-practice-cli-dns-lookup',
  'net-practice-cli-curl-tls-headers',
  'net-practice-json-firewall-rules',
  'net-practice-debugging-broken-route',
  'net-practice-yaml-k8s-service-selector',
  'net-practice-scenario-cloud-egress',
] as const;

describe('networkingPracticeExercises — catalog & authoring invariants', () => {
  it('exports all 10 required Networking Fundamentals practice exercise IDs', () => {
    expect(Object.keys(networkingPracticeExercises)).toEqual([...EXPECTED_EXERCISE_IDS]);
  });

  it('maintains matching map keys, progressive hints (h1, h2), and explanations across all exercises', () => {
    for (const id of EXPECTED_EXERCISE_IDS) {
      const exercise = networkingPracticeExercises[id];
      expect(exercise).toBeDefined();
      expect(exercise!.id).toBe(id);
      expect(exercise!.title.trim().length).toBeGreaterThan(5);
      expect(exercise!.instructions.trim().length).toBeGreaterThan(15);
      expect(exercise!.learningObjective.trim().length).toBeGreaterThan(10);
      expect(exercise!.explanation.trim().length).toBeGreaterThan(20);
      expect(exercise!.hints.map((h) => h.id)).toEqual(['h1', 'h2']);
    }
  });
});

describe('1. net-practice-matching-osi-layers', () => {
  const exercise = networkingPracticeExercises['net-practice-matching-osi-layers']!;

  it('validates complete correct OSI layer mappings, partial matches, and all-wrong submissions', () => {
    const correct = validatePracticeSubmission(exercise, {
      type: 'matching',
      pairs: {
        'physical-signaling': 'layer-1',
        'ethernet-switching': 'layer-2',
        'ip-routing': 'layer-3',
        'tcp-multiplexing': 'layer-4',
        'tls-presentation': 'layer-6',
        'http-reverse-proxy': 'layer-7',
      },
    });
    expect(correct.status).toBe('correct');
    expect(correct.score).toBe(1);
    expect(correct.mode).toBe('client-deterministic');

    const partial = validatePracticeSubmission(exercise, {
      type: 'matching',
      pairs: {
        'physical-signaling': 'layer-1',
        'ethernet-switching': 'layer-2',
        'ip-routing': 'layer-3',
        'tcp-multiplexing': 'layer-7',
        'tls-presentation': 'layer-4',
        'http-reverse-proxy': 'layer-6',
      },
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBe(0.5);

    const incorrect = validatePracticeSubmission(exercise, {
      type: 'matching',
      pairs: {
        'physical-signaling': 'layer-7',
        'ethernet-switching': 'layer-6',
        'ip-routing': 'layer-4',
        'tcp-multiplexing': 'layer-3',
        'tls-presentation': 'layer-2',
        'http-reverse-proxy': 'layer-1',
      },
    });
    expect(incorrect.status).toBe('incorrect');
    expect(incorrect.score).toBe(0);
  });
});

describe('2. net-practice-fill-blank-cidr-subnet', () => {
  const exercise = networkingPracticeExercises['net-practice-fill-blank-cidr-subnet']!;

  it('validates 192.168.10.0/26 subnet calculations, partial credit, and wrong answers', () => {
    const correct = validatePracticeSubmission(exercise, {
      type: 'fill-blank',
      values: {
        subnetMask: ' 255.255.255.192 ',
        firstUsableHost: '192.168.10.1',
        broadcastAddress: '192.168.10.63',
        usableHostCount: '62',
      },
    });
    expect(correct.status).toBe('correct');
    expect(correct.score).toBe(1);

    const partial = validatePracticeSubmission(exercise, {
      type: 'fill-blank',
      values: {
        subnetMask: '255.255.255.192',
        firstUsableHost: '192.168.10.1',
        broadcastAddress: '192.168.10.64',
        usableHostCount: '64',
      },
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBe(0.5);

    const incorrect = validatePracticeSubmission(exercise, {
      type: 'fill-blank',
      values: {
        subnetMask: '255.255.255.128',
        firstUsableHost: '192.168.10.0',
        broadcastAddress: '192.168.10.127',
        usableHostCount: '126',
      },
    });
    expect(incorrect.status).toBe('incorrect');
    expect(incorrect.score).toBe(0);
  });
});

describe('3. net-practice-ordering-packet-journey', () => {
  const exercise = networkingPracticeExercises['net-practice-ordering-packet-journey']!;

  it('validates cold-cache HTTPS wire sequence, out-of-order partial credit, and zero-match derangement', () => {
    const correct = validatePracticeSubmission(exercise, {
      type: 'ordering',
      orderedIds: ['dns-lookup', 'arp-gateway', 'tcp-handshake', 'tls-handshake', 'http-exchange'],
    });
    expect(correct.status).toBe('correct');
    expect(correct.score).toBe(1);

    const partial = validatePracticeSubmission(exercise, {
      type: 'ordering',
      orderedIds: ['dns-lookup', 'tcp-handshake', 'arp-gateway', 'tls-handshake', 'http-exchange'],
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBeCloseTo(3 / 5);

    // Cyclic shift has zero items in their expected index -> status === 'incorrect'
    const incorrect = validatePracticeSubmission(exercise, {
      type: 'ordering',
      orderedIds: ['http-exchange', 'dns-lookup', 'arp-gateway', 'tcp-handshake', 'tls-handshake'],
    });
    expect(incorrect.status).toBe('incorrect');
    expect(incorrect.score).toBe(0);
  });
});

describe('4. net-practice-choice-tcp-vs-udp', () => {
  const exercise = networkingPracticeExercises['net-practice-choice-tcp-vs-udp']!;

  it('validates exact multi-select, strict-subset partial credit, and zero-credit when wrong options are included', () => {
    const correct = validatePracticeSubmission(exercise, {
      type: 'choice',
      selectedIds: ['tcp-ack-kernel-buffer', 'rst-vs-silent-drop', 'udp-zero-handshake-hol'],
    });
    expect(correct.status).toBe('correct');
    expect(correct.score).toBe(1);

    const partial = validatePracticeSubmission(exercise, {
      type: 'choice',
      selectedIds: ['tcp-ack-kernel-buffer', 'rst-vs-silent-drop'],
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBeCloseTo(2 / 3);

    // Selecting any wrong misconception prevents gaming multi-select partial credit
    const gamed = validatePracticeSubmission(exercise, {
      type: 'choice',
      selectedIds: ['tcp-ack-kernel-buffer', 'rst-vs-silent-drop', 'udp-zero-handshake-hol', 'tcp-ack-means-db-commit'],
    });
    expect(gamed.status).toBe('incorrect');
    expect(gamed.score).toBe(0);

    const wrongOnly = validatePracticeSubmission(exercise, {
      type: 'choice',
      selectedIds: ['udp-omits-ports'],
    });
    expect(wrongOnly.status).toBe('incorrect');
    expect(wrongOnly.score).toBe(0);
  });
});

describe('5. net-practice-cli-dns-lookup', () => {
  const exercise = networkingPracticeExercises['net-practice-cli-dns-lookup']!;

  it('accepts valid dig A +short positional orderings and rejects missing args, forbidden flags, or syntax errors', () => {
    const standardOrder = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'dig api.example.com A +short',
    });
    expect(standardOrder.status).toBe('correct');
    expect(standardOrder.score).toBe(1);

    const plusShortFirst = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'dig +short api.example.com A',
    });
    expect(plusShortFirst.status).toBe('correct');
    expect(plusShortFirst.score).toBe(1);

    const missingPlusShort = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'dig api.example.com A',
    });
    expect(missingPlusShort.status).toBe('partially-correct');

    const forbiddenReverse = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'dig -x api.example.com A +short',
    });
    expect(forbiddenReverse.status).toBe('partially-correct');

    const unclosedQuote = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'dig "api.example.com A +short',
    });
    expect(unclosedQuote.status).toBe('incorrect');
    expect(unclosedQuote.syntaxError).toBeDefined();

    const wrongToolAndArgs = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'nslookup example.org',
    });
    expect(wrongToolAndArgs.status).toBe('incorrect');
    expect(wrongToolAndArgs.score).toBe(0);
  });
});

describe('6. net-practice-cli-curl-tls-headers', () => {
  const exercise = networkingPracticeExercises['net-practice-cli-curl-tls-headers']!;

  it('accepts short and long curl flag aliases in any order, forbids --insecure/-k, and rejects wrong commands', () => {
    const shortFlags = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'curl -I -v https://api.example.com',
    });
    expect(shortFlags.status).toBe('correct');
    expect(shortFlags.score).toBe(1);

    const longFlagsReversed = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'curl https://api.example.com --verbose --head',
    });
    expect(longFlagsReversed.status).toBe('correct');
    expect(longFlagsReversed.score).toBe(1);

    const insecureFlag = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'curl -I -v -k https://api.example.com',
    });
    expect(insecureFlag.status).toBe('partially-correct');

    const incorrect = validatePracticeSubmission(exercise, {
      type: 'cli-command',
      command: 'wget http://api.example.com',
    });
    expect(incorrect.status).toBe('incorrect');
    expect(incorrect.score).toBe(0);
  });
});

describe('7. net-practice-json-firewall-rules', () => {
  const exercise = networkingPracticeExercises['net-practice-json-firewall-rules'] as JsonConfigExercise;

  it('validates hardened Security Group JSON, marks starter JSON partially-correct, and catches syntax/semantic failures', () => {
    const hardened = JSON.stringify(
      {
        securityGroupName: 'prod-app-sg',
        defaultInboundPolicy: 'deny',
        ingress: [
          { name: 'https-public', protocol: 'tcp', port: 443, sourceCidr: '0.0.0.0/0' },
          { name: 'ssh-bastion', protocol: 'tcp', port: 22, sourceCidr: '10.20.0.0/16' },
          { name: 'postgres-app-tier', protocol: 'tcp', port: 5432, sourceCidr: '10.20.2.0/24' },
        ],
      },
      null,
      2,
    );
    const correct = validatePracticeSubmission(exercise, {
      type: 'json-config',
      content: hardened,
    });
    expect(correct.status).toBe('correct');
    expect(correct.score).toBe(1);

    const unmodifiedStarter = validatePracticeSubmission(exercise, {
      type: 'json-config',
      content: exercise.starterJson,
    });
    expect(unmodifiedStarter.status).toBe('partially-correct');

    const malformedJson = validatePracticeSubmission(exercise, {
      type: 'json-config',
      content: '{ "defaultInboundPolicy": "deny", ',
    });
    expect(malformedJson.status).toBe('incorrect');
    expect(malformedJson.score).toBe(0);
    expect(malformedJson.syntaxError).toBeDefined();

    const allWrongJson = validatePracticeSubmission(exercise, {
      type: 'json-config',
      content: JSON.stringify({ defaultInboundPolicy: 'allow', ingress: [] }),
    });
    expect(allWrongJson.status).toBe('incorrect');
    expect(allWrongJson.score).toBe(0);
  });
});

describe('8. net-practice-debugging-broken-route', () => {
  const exercise = networkingPracticeExercises['net-practice-debugging-broken-route'] as DebuggingExercise;

  const validRouteFix = JSON.stringify(
    {
      routeTableId: 'rtb-private-app',
      subnetCidr: '10.20.2.0/24',
      routes: [
        { destinationCidr: '10.20.0.0/16', target: 'local' },
        { destinationCidr: '0.0.0.0/0', target: 'nat-gw-pub-01' },
      ],
    },
    null,
    2,
  );

  it('validates composite root-cause diagnosis + JSON route fix, partial states, and incorrect submissions', () => {
    const correct = validatePracticeSubmission(exercise, {
      type: 'debugging',
      diagnosisId: 'igw-drops-private-only-ip',
      fixInput: validRouteFix,
    });
    expect(correct.status).toBe('correct');
    expect(correct.score).toBe(1);

    const rightDiagUnfixedJson = validatePracticeSubmission(exercise, {
      type: 'debugging',
      diagnosisId: 'igw-drops-private-only-ip',
      fixInput: exercise.fix?.kind === 'json-config' ? exercise.fix.starterCode : '',
    });
    expect(rightDiagUnfixedJson.status).toBe('partially-correct');
    expect(rightDiagUnfixedJson.score).toBeGreaterThan(0.5);

    const wrongDiagFixedJson = validatePracticeSubmission(exercise, {
      type: 'debugging',
      diagnosisId: 'listener-bind-loopback',
      fixInput: validRouteFix,
    });
    expect(wrongDiagFixedJson.status).toBe('partially-correct');
    expect(wrongDiagFixedJson.score).toBe(0.5);

    const wrongDiagBrokenJson = validatePracticeSubmission(exercise, {
      type: 'debugging',
      diagnosisId: 'local-route-shadows-default',
      fixInput: '{ invalid json',
    });
    expect(wrongDiagBrokenJson.status).toBe('incorrect');
    expect(wrongDiagBrokenJson.score).toBe(0);
    expect(wrongDiagBrokenJson.syntaxError).toBeDefined();
  });
});

describe('9. net-practice-yaml-k8s-service-selector', () => {
  const exercise = networkingPracticeExercises['net-practice-yaml-k8s-service-selector'] as YamlConfigExercise;

  it('validates fixed Service selector + targetPort 8080, flags starter YAML as partial, and catches YAML errors', () => {
    const fixedYaml = `apiVersion: v1
kind: Service
metadata:
  name: payments-svc
spec:
  type: ClusterIP
  selector:
    app: payments-api
    tier: backend
  ports:
    - protocol: TCP
      port: 80
      targetPort: 8080
`;
    const correct = validatePracticeSubmission(exercise, {
      type: 'yaml-config',
      content: fixedYaml,
    });
    expect(correct.status).toBe('correct');
    expect(correct.score).toBe(1);

    const unmodifiedStarter = validatePracticeSubmission(exercise, {
      type: 'yaml-config',
      content: exercise.starterYaml,
    });
    expect(unmodifiedStarter.status).toBe('partially-correct');

    const badYamlSyntax = validatePracticeSubmission(exercise, {
      type: 'yaml-config',
      content: 'apiVersion: v1\nkind: [unclosed',
    });
    expect(badYamlSyntax.status).toBe('incorrect');
    expect(badYamlSyntax.score).toBe(0);
    expect(badYamlSyntax.syntaxError).toBeDefined();

    const allWrongYaml = validatePracticeSubmission(exercise, {
      type: 'yaml-config',
      content: 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: wrong\n',
    });
    expect(allWrongYaml.status).toBe('incorrect');
    expect(allWrongYaml.score).toBe(0);
  });
});

describe('10. net-practice-scenario-cloud-egress', () => {
  const exercise = networkingPracticeExercises['net-practice-scenario-cloud-egress']!;

  it('validates the public-subnet NAT Gateway + private route table architecture and rejects flawed designs', () => {
    const correct = validatePracticeSubmission(exercise, {
      type: 'scenario-decision',
      selectedOptionId: 'public-nat-gw-plus-private-route',
    });
    expect(correct.status).toBe('correct');
    expect(correct.score).toBe(1);

    for (const wrongId of [
      'direct-igw-route',
      'public-ip-plus-stateless-nacl',
      'nat-gw-inside-private-subnet',
    ]) {
      const wrong = validatePracticeSubmission(exercise, {
        type: 'scenario-decision',
        selectedOptionId: wrongId,
      });
      expect(wrong.status).toBe('incorrect');
      expect(wrong.score).toBe(0);
    }
  });
});

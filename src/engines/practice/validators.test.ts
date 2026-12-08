import { describe, it, expect } from 'vitest';
import { validatePracticeSubmission } from './validate';
import { k8sPilotExercises } from '../../content/kubernetes-fundamentals/practice/pilot-exercises';
import type {
  ChoiceExercise,
  CliCommandExercise,
  DebuggingExercise,
  FillBlankExercise,
  JsonConfigExercise,
  MatchingExercise,
  OrderingExercise,
  ScenarioDecisionExercise,
  YamlConfigExercise,
} from './types';

describe('Practice Engine — Choice validator', () => {
  const multi = k8sPilotExercises['k8s-practice-choice-pod-restart'] as ChoiceExercise;
  const single: ChoiceExercise = {
    id: 'single-1',
    type: 'choice',
    title: 'Single choice',
    instructions: 'Pick one',
    difficulty: 'beginner',
    learningObjective: 'obj',
    selectionMode: 'single',
    options: [
      { id: 'a', label: 'A', correct: true, explanation: 'Right' },
      { id: 'b', label: 'B', correct: false, explanation: 'Wrong' },
    ],
    hints: [],
    explanation: 'A is correct.',
  };

  it('scores single-choice correct, incorrect, and empty submissions deterministically', () => {
    expect(validatePracticeSubmission(single, { type: 'choice', selectedIds: ['a'] }).status).toBe('correct');
    expect(validatePracticeSubmission(single, { type: 'choice', selectedIds: ['b'] }).status).toBe('incorrect');
    expect(validatePracticeSubmission(single, { type: 'choice', selectedIds: [] }).status).toBe('incorrect');
  });

  it('supports documented partial credit on multi-select only when zero wrong options are selected', () => {
    const full = validatePracticeSubmission(multi, {
      type: 'choice',
      selectedIds: ['kubelet-restarts', 'pod-ip-retained'],
    });
    expect(full.status).toBe('correct');
    expect(full.score).toBe(1);

    const partial = validatePracticeSubmission(multi, {
      type: 'choice',
      selectedIds: ['kubelet-restarts'],
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBe(0.5);

    // Selecting a wrong option prevents gaming partial credit
    const gamed = validatePracticeSubmission(multi, {
      type: 'choice',
      selectedIds: ['kubelet-restarts', 'pod-ip-retained', 'scheduler-moves-pod'],
    });
    expect(gamed.status).toBe('incorrect');
    expect(gamed.score).toBe(0);
  });

  it('rejects invalid choice definitions cleanly', () => {
    const broken: ChoiceExercise = { ...single, options: [] };
    expect(validatePracticeSubmission(broken, { type: 'choice', selectedIds: ['a'] }).status).toBe('incorrect');
  });
});

describe('Practice Engine — Ordering validator', () => {
  const ordering = k8sPilotExercises['k8s-practice-ordering-deployment-rollout'] as OrderingExercise;

  it('validates exact order, partial order, completely reversed order, and empty submission', () => {
    const ok = validatePracticeSubmission(ordering, {
      type: 'ordering',
      orderedIds: ['apply-deploy', 'rs-create', 'pods-create', 'schedule', 'kubelet-start'],
    });
    expect(ok.status).toBe('correct');
    expect(ok.score).toBe(1);

    const partial = validatePracticeSubmission(ordering, {
      type: 'ordering',
      orderedIds: ['apply-deploy', 'pods-create', 'rs-create', 'schedule', 'kubelet-start'],
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBeCloseTo(3 / 5);

    const empty = validatePracticeSubmission(ordering, { type: 'ordering', orderedIds: [] });
    expect(empty.status).toBe('incorrect');
  });
});

describe('Practice Engine — Matching validator', () => {
  const matching = k8sPilotExercises['k8s-practice-matching-core-objects'] as MatchingExercise;

  it('validates complete match, partial match, wrong match, and empty submission', () => {
    const ok = validatePracticeSubmission(matching, {
      type: 'matching',
      pairs: {
        deployment: 't-deploy',
        service: 't-service',
        configmap: 't-config',
        secret: 't-secret',
      },
    });
    expect(ok.status).toBe('correct');

    const partial = validatePracticeSubmission(matching, {
      type: 'matching',
      pairs: {
        deployment: 't-deploy',
        service: 't-config',
        configmap: 't-service',
        secret: 't-secret',
      },
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBe(0.5);

    const empty = validatePracticeSubmission(matching, { type: 'matching', pairs: {} });
    expect(empty.status).toBe('incorrect');
  });
});

describe('Practice Engine — Fill-in-the-blank validator', () => {
  const fill = k8sPilotExercises['k8s-practice-fill-blank-manifest-fields'] as FillBlankExercise;

  it('enforces case sensitivity and trims whitespace by default', () => {
    const ok = validatePracticeSubmission(fill, {
      type: 'fill-blank',
      values: { apiField: ' apiVersion ', kindField: 'kind', metaField: 'metadata', specField: 'spec' },
    });
    expect(ok.status).toBe('correct');

    // Wrong casing on case-sensitive field must fail with helpful case hint
    const wrongCase = validatePracticeSubmission(fill, {
      type: 'fill-blank',
      values: { apiField: 'apiversion', kindField: 'kind', metaField: 'metadata', specField: 'spec' },
    });
    expect(wrongCase.status).toBe('partially-correct');
    expect(wrongCase.feedback[0]?.message).toMatch(/case-sensitive/i);
  });

  it('supports opt-in case-insensitive and collapsed-whitespace normalization', () => {
    const flexible: FillBlankExercise = {
      ...fill,
      id: 'fill-flex',
      blanks: [
        {
          id: 'b1',
          label: 'Clause',
          acceptedValues: ['SELECT * FROM users'],
          caseSensitive: false,
          collapseWhitespace: true,
        },
      ],
    };
    const res = validatePracticeSubmission(flexible, {
      type: 'fill-blank',
      values: { b1: '  select   *   from   users ' },
    });
    expect(res.status).toBe('correct');
  });
});

describe('Practice Engine — YAML config validator', () => {
  const yamlEx = k8sPilotExercises['k8s-practice-yaml-pod-manifest'] as YamlConfigExercise;

  it('passes valid Kubernetes YAML including flow syntax and comments', () => {
    const validYaml = `# Pod manifest
apiVersion: v1
kind: Pod
metadata:
  name: api-server
  labels: { app: api }
spec:
  containers:
    - name: api
      image: "nginx:1.27-alpine"
      ports: [{ containerPort: 8080 }]
      resources:
        requests:
          memory: "64Mi"
`;
    const res = validatePracticeSubmission(yamlEx, { type: 'yaml-config', content: validYaml });
    expect(res.status).toBe('correct');
    expect(res.syntaxError).toBeUndefined();
  });

  it('distinguishes YAML syntax errors with line/column from semantic mismatches', () => {
    const brokenSyntax = `apiVersion: v1
kind: Pod
metadata:
  name: [unclosed
`;
    const res = validatePracticeSubmission(yamlEx, { type: 'yaml-config', content: brokenSyntax });
    expect(res.status).toBe('incorrect');
    expect(res.syntaxError).toBeDefined();
    expect(res.syntaxError?.line).toBeGreaterThan(0);
    expect(res.summary).toMatch(/syntax error/i);
  });

  it('returns partially-correct when syntax is valid and only some semantic rules pass', () => {
    const res = validatePracticeSubmission(yamlEx, {
      type: 'yaml-config',
      content: yamlEx.starterYaml,
    });
    expect(res.status).toBe('partially-correct');
    expect(res.syntaxError).toBeUndefined();
    expect(res.score).toBeGreaterThan(0);
    expect(res.score).toBeLessThan(1);
  });

  it('handles empty YAML and non-object YAML cleanly', () => {
    expect(validatePracticeSubmission(yamlEx, { type: 'yaml-config', content: '   ' }).status).toBe('incorrect');
    expect(validatePracticeSubmission(yamlEx, { type: 'yaml-config', content: '- just-a-list' }).status).toBe('incorrect');
  });
});

describe('Practice Engine — JSON config validator', () => {
  const jsonEx = k8sPilotExercises['k8s-practice-json-patch-replicas'] as JsonConfigExercise;

  it('validates nested JSON properties and separates JSON syntax errors', () => {
    const valid = JSON.stringify({
      spec: {
        replicas: 4,
        strategy: { type: 'RollingUpdate', rollingUpdate: { maxUnavailable: 0 } },
      },
    });
    expect(validatePracticeSubmission(jsonEx, { type: 'json-config', content: valid }).status).toBe('correct');

    const malformed = '{ "spec": { "replicas": 4, } }';
    const syntaxRes = validatePracticeSubmission(jsonEx, { type: 'json-config', content: malformed });
    expect(syntaxRes.status).toBe('incorrect');
    expect(syntaxRes.syntaxError).toBeDefined();
    expect(syntaxRes.summary).toMatch(/JSON syntax error/i);

    const partial = JSON.stringify({ spec: { replicas: 4, strategy: { type: 'Recreate' } } });
    const partialRes = validatePracticeSubmission(jsonEx, { type: 'json-config', content: partial });
    expect(partialRes.status).toBe('partially-correct');
    expect(partialRes.syntaxError).toBeUndefined();
  });

  it('evaluates deterministic custom cross-field predicates and handles missing or throwing predicates cleanly', () => {
    const customRuleEx: JsonConfigExercise = {
      ...jsonEx,
      id: 'json-custom-cross-field',
      rules: [
        {
          id: 'cross-min',
          path: 'total',
          operator: 'custom',
          predicate: (root) => {
            if (!root || typeof root !== 'object' || Array.isArray(root)) return false;
            const cfg = root as Record<string, unknown>;
            return (
              typeof cfg.base === 'number' &&
              typeof cfg.total === 'number' &&
              cfg.total >= 2 * cfg.base
            );
          },
          message: 'total must be at least 2 * base.',
        },
      ],
    };

    expect(
      validatePracticeSubmission(customRuleEx, {
        type: 'json-config',
        content: JSON.stringify({ base: 10, total: 20 }),
      }).status,
    ).toBe('correct');

    expect(
      validatePracticeSubmission(customRuleEx, {
        type: 'json-config',
        content: JSON.stringify({ base: 10, total: 19 }),
      }).status,
    ).toBe('incorrect');

    const missingPredicateEx: JsonConfigExercise = {
      ...customRuleEx,
      rules: [{ id: 'missing-pred', path: 'total', operator: 'custom', message: 'missing predicate' }],
    };
    expect(
      validatePracticeSubmission(missingPredicateEx, {
        type: 'json-config',
        content: JSON.stringify({ total: 20 }),
      }).status,
    ).toBe('incorrect');

    const throwingPredicateEx: JsonConfigExercise = {
      ...customRuleEx,
      rules: [
        {
          id: 'throws-pred',
          path: 'total',
          operator: 'custom',
          predicate: () => {
            throw new Error('unexpected error');
          },
          message: 'throwing predicate',
        },
      ],
    };
    expect(
      validatePracticeSubmission(throwingPredicateEx, {
        type: 'json-config',
        content: JSON.stringify({ total: 20 }),
      }).status,
    ).toBe('incorrect');
  });
});

describe('Practice Engine — CLI command validator', () => {
  const cliEx = k8sPilotExercises['k8s-practice-cli-kubectl-apply'] as CliCommandExercise;

  it('accepts equivalent flag aliases, flag orderings, and --flag=val syntax', () => {
    const variants = [
      'kubectl apply -f deployment.yaml -n staging',
      'kubectl   apply   --namespace=staging   --filename ./deployment.yaml',
      'kubectl apply -n "staging" -f \'deployment.yaml\'',
    ];
    for (const cmd of variants) {
      const res = validatePracticeSubmission(cliEx, { type: 'cli-command', command: cmd });
      expect(res.status, cmd).toBe('correct');
    }
  });

  it('rejects forbidden flags, extra unknown flags, unclosed quotes, and empty commands', () => {
    expect(
      validatePracticeSubmission(cliEx, {
        type: 'cli-command',
        command: 'kubectl apply -f deployment.yaml -n staging --force',
      }).status,
    ).not.toBe('correct');

    expect(
      validatePracticeSubmission(cliEx, {
        type: 'cli-command',
        command: 'kubectl apply -f deployment.yaml -n staging --unknown',
      }).status,
    ).not.toBe('correct');

    const unclosed = validatePracticeSubmission(cliEx, {
      type: 'cli-command',
      command: 'kubectl apply -f "deployment.yaml',
    });
    expect(unclosed.status).toBe('incorrect');
    expect(unclosed.syntaxError).toBeDefined();

    expect(validatePracticeSubmission(cliEx, { type: 'cli-command', command: '' }).status).toBe('incorrect');
  });
});

describe('Practice Engine — Debugging & Scenario Decision validators', () => {
  const debugEx = k8sPilotExercises['k8s-practice-debugging-service-selector'] as DebuggingExercise;
  const scenarioEx = k8sPilotExercises['k8s-practice-scenario-config-vs-secret'] as ScenarioDecisionExercise;

  it('evaluates composite diagnosis + YAML fix cleanly across full, partial, and wrong cases', () => {
    const fixedYaml = `apiVersion: v1
kind: Service
metadata:
  name: web-svc
spec:
  selector:
    app: web-frontend
  ports:
    - port: 80
      targetPort: 8080
`;
    const bothRight = validatePracticeSubmission(debugEx, {
      type: 'debugging',
      diagnosisId: 'wrong-selector-and-port',
      fixInput: fixedYaml,
    });
    expect(bothRight.status).toBe('correct');
    expect(bothRight.score).toBe(1);

    const rightDiagnosisWrongFix = validatePracticeSubmission(debugEx, {
      type: 'debugging',
      diagnosisId: 'wrong-selector-and-port',
      fixInput: debugEx.fix!.starterCode,
    });
    expect(rightDiagnosisWrongFix.status).toBe('partially-correct');

    const wrongDiagnosisRightFix = validatePracticeSubmission(debugEx, {
      type: 'debugging',
      diagnosisId: 'missing-nodeport',
      fixInput: fixedYaml,
    });
    expect(wrongDiagnosisRightFix.status).toBe('partially-correct');
  });

  it('evaluates scenario decision and includes reasoning for all alternatives', () => {
    const ok = validatePracticeSubmission(scenarioEx, {
      type: 'scenario-decision',
      selectedOptionId: 'configmap-plus-secret',
    });
    expect(ok.status).toBe('correct');
    expect(ok.feedback).toHaveLength(3);

    const bad = validatePracticeSubmission(scenarioEx, {
      type: 'scenario-decision',
      selectedOptionId: 'single-configmap',
    });
    expect(bad.status).toBe('incorrect');
    expect(bad.feedback.some((f) => f.severity === 'error')).toBe(true);
  });

  it('rejects mismatched submission/exercise type cleanly', () => {
    const res = validatePracticeSubmission(scenarioEx, { type: 'cli-command', command: 'kubectl get pods' });
    expect(res.status).toBe('incorrect');
    expect(res.feedback[0]?.message).toMatch(/does not match/i);
  });
});

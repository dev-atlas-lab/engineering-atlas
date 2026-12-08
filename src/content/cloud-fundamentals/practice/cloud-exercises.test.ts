import { describe, it, expect } from 'vitest';
import { cloudPracticeExercises } from './cloud-exercises';
import { validatePracticeSubmission } from '../../../engines/practice/validate';
import { practiceRegistry } from '../../practice-loaders';

const EXPECTED_IDS = [
  'cloud-practice-matching-service-models',
  'cloud-practice-scenario-deployment-model',
  'cloud-practice-choice-edge-vs-az',
  'cloud-practice-debugging-serverless-timeout',
  'cloud-practice-fill-blank-block-iops',
  'cloud-practice-json-alb-routing-rules',
  'cloud-practice-scenario-l4-load-balancing',
  'cloud-practice-json-iam-least-privilege',
  'cloud-practice-json-storage-lifecycle-policy',
  'cloud-practice-ordering-dr-failover',
] as const;

describe('Cloud Fundamentals Practice Engine Pilot (10 exercises)', () => {
  it('registers all 10 expected exercise IDs with complete pedagogical metadata and loads lazily', async () => {
    expect(Object.keys(cloudPracticeExercises).sort()).toEqual([...EXPECTED_IDS].sort());

    for (const id of EXPECTED_IDS) {
      expect(practiceRegistry.has(id)).toBe(true);
      const ex = cloudPracticeExercises[id]!;
      expect(ex.id).toBe(id);
      expect(ex.title.length).toBeGreaterThan(0);
      expect(ex.instructions.length).toBeGreaterThan(0);
      expect(ex.learningObjective.length).toBeGreaterThan(0);
      expect(ex.explanation.length).toBeGreaterThan(0);
      expect(ex.hints.length).toBeGreaterThanOrEqual(2);

      const loaded = await practiceRegistry.load(id);
      expect(loaded).toBe(ex);
    }
  });

  it('rejects mismatched submission types cleanly across all 10 exercises', () => {
    for (const id of EXPECTED_IDS) {
      const ex = cloudPracticeExercises[id]!;
      const wrongType = ex.type === 'choice' ? 'ordering' : 'choice';
      const result = validatePracticeSubmission(
        ex,
        wrongType === 'choice'
          ? { type: 'choice', selectedIds: ['x'] }
          : { type: 'ordering', orderedIds: ['x'] },
      );
      expect(result.status).toBe('incorrect');
      expect(result.score).toBe(0);
      expect(result.mode).toBe('client-deterministic');
    }
  });

  it('1. validates cloud-practice-matching-service-models (full, partial, and empty)', () => {
    const ex = cloudPracticeExercises['cloud-practice-matching-service-models']!;

    const ok = validatePracticeSubmission(ex, {
      type: 'matching',
      pairs: {
        'iaas-vm': 'model-iaas',
        'paas-managed-db': 'model-paas-db',
        'serverless-faas': 'model-faas',
        'serverless-containers': 'model-serverless-containers',
        'saas-turnkey': 'model-saas',
      },
    });
    expect(ok.status).toBe('correct');
    expect(ok.score).toBe(1);

    const partial = validatePracticeSubmission(ex, {
      type: 'matching',
      pairs: {
        'iaas-vm': 'model-iaas',
        'paas-managed-db': 'model-saas',
        'serverless-faas': 'model-faas',
        'serverless-containers': 'model-serverless-containers',
        'saas-turnkey': 'model-paas-db',
      },
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBeCloseTo(3 / 5);

    const empty = validatePracticeSubmission(ex, { type: 'matching', pairs: {} });
    expect(empty.status).toBe('incorrect');
  });

  it('2. validates cloud-practice-scenario-deployment-model', () => {
    const ex = cloudPracticeExercises['cloud-practice-scenario-deployment-model']!;

    expect(
      validatePracticeSubmission(ex, {
        type: 'scenario-decision',
        selectedOptionId: 'azure-arc-and-azure-local',
      }).status,
    ).toBe('correct');

    expect(
      validatePracticeSubmission(ex, {
        type: 'scenario-decision',
        selectedOptionId: 'aws-snowcone-fleet',
      }).status,
    ).toBe('incorrect');
  });

  it('3. validates cloud-practice-choice-edge-vs-az (full, partial, wrong-selection guard)', () => {
    const ex = cloudPracticeExercises['cloud-practice-choice-edge-vs-az']!;

    const full = validatePracticeSubmission(ex, {
      type: 'choice',
      selectedIds: ['edge-caches-tls', 'az-independent-fault-domains', 'private-cache-control-isolation'],
    });
    expect(full.status).toBe('correct');
    expect(full.score).toBe(1);

    const partial = validatePracticeSubmission(ex, {
      type: 'choice',
      selectedIds: ['edge-caches-tls', 'az-independent-fault-domains'],
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBeCloseTo(2 / 3);

    const wrongIncluded = validatePracticeSubmission(ex, {
      type: 'choice',
      selectedIds: ['edge-caches-tls', 'primary-oltp-at-edge'],
    });
    expect(wrongIncluded.status).toBe('incorrect');
    expect(wrongIncluded.score).toBe(0);
  });

  it('4. validates cloud-practice-debugging-serverless-timeout (AWS Lambda + SQS boundaries, redrivePolicy, concurrency, memory profile)', () => {
    const ex = cloudPracticeExercises['cloud-practice-debugging-serverless-timeout']!;
    const validDiag = 'timeout-too-short-plus-no-idempotency-dlq';
    const validDlqArn = 'arn:aws:sqs:us-east-1:123456789012:order-processor-dlq';

    const makeFixJson = (overrides: Record<string, unknown> = {}) => {
      const baseConfig = {
        functionName: 'order-processor',
        memoryMb: 256,
        timeoutSeconds: 15,
        batchingWindowSeconds: 5,
        visibilityTimeoutSeconds: 95, // exact floor: 6 * 15 + 5
        maximumConcurrency: 25,
        redrivePolicy: {
          deadLetterTargetArn: validDlqArn,
          maxReceiveCount: 5,
        },
        idempotencyKeyRequired: true,
      };
      const merged = {
        ...baseConfig,
        ...overrides,
        redrivePolicy:
          overrides.redrivePolicy !== undefined
            ? overrides.redrivePolicy
            : baseConfig.redrivePolicy,
      };
      return JSON.stringify(merged);
    };

    // Valid: exact lower boundaries (memoryMb: 256 clears scenario peak without mandating 512 MB; exact 6*15+5=95; maxConcurrency: 2; maxReceiveCount: 5)
    const exactLowerBoundary = validatePracticeSubmission(ex, {
      type: 'debugging',
      diagnosisId: validDiag,
      fixInput: makeFixJson({ maximumConcurrency: 2 }),
    });
    expect(exactLowerBoundary.status).toBe('correct');
    expect(exactLowerBoundary.score).toBe(1);

    // Valid: zero batching window exact boundary (6 * 20 + 0 = 120) and non-512 scenario memory (384 MB)
    expect(
      validatePracticeSubmission(ex, {
        type: 'debugging',
        diagnosisId: validDiag,
        fixInput: makeFixJson({
          memoryMb: 384,
          timeoutSeconds: 20,
          batchingWindowSeconds: 0,
          visibilityTimeoutSeconds: 120,
          redrivePolicy: { deadLetterTargetArn: validDlqArn, maxReceiveCount: 10 },
        }),
      }).status,
    ).toBe('correct');

    // Valid: higher Lambda timeout (60s) with matching 6 * 60 + 10 = 370s SQS visibility timeout (not artificially capped at 30s)
    expect(
      validatePracticeSubmission(ex, {
        type: 'debugging',
        diagnosisId: validDiag,
        fixInput: makeFixJson({
          memoryMb: 1024,
          timeoutSeconds: 60,
          batchingWindowSeconds: 10,
          visibilityTimeoutSeconds: 370,
        }),
      }).status,
    ).toBe('correct');

    // Valid: upper boundaries (10240 MB, 900s timeout, 300s batching window, 43200s SQS visibility max, 50 gateway cap, 20 maxReceiveCount)
    expect(
      validatePracticeSubmission(ex, {
        type: 'debugging',
        diagnosisId: validDiag,
        fixInput: makeFixJson({
          memoryMb: 10240,
          timeoutSeconds: 900,
          batchingWindowSeconds: 300,
          visibilityTimeoutSeconds: 43200,
          maximumConcurrency: 50,
          redrivePolicy: { deadLetterTargetArn: validDlqArn, maxReceiveCount: 20 },
        }),
      }).status,
    ).toBe('correct');

    // Invalid visibility cases (each isolates one boundary failure)
    const assertFailsPath = (overrides: Record<string, unknown>, failingPath: string) => {
      const res = validatePracticeSubmission(ex, {
        type: 'debugging',
        diagnosisId: validDiag,
        fixInput: makeFixJson(overrides),
      });
      expect(res.status).toBe('partially-correct');
      expect(res.score).toBeLessThan(1);
      expect(res.feedback.some((f) => f.severity === 'error' && f.path === failingPath)).toBe(true);
    };

    // Legacy timeout <= 30s visibility anti-pattern must fail
    assertFailsPath(
      { timeoutSeconds: 20, batchingWindowSeconds: 0, visibilityTimeoutSeconds: 30 },
      'visibilityTimeoutSeconds',
    );
    // Off-by-one below 6 * timeout + batchingWindow (6 * 15 + 5 = 95; 94 fails)
    assertFailsPath(
      { timeoutSeconds: 15, batchingWindowSeconds: 5, visibilityTimeoutSeconds: 94 },
      'visibilityTimeoutSeconds',
    );
    // Neglecting + batchingWindowSeconds (6 * 15 + 10 = 100; 90 fails)
    assertFailsPath(
      { timeoutSeconds: 15, batchingWindowSeconds: 10, visibilityTimeoutSeconds: 90 },
      'visibilityTimeoutSeconds',
    );
    // Above SQS 12h max (43201) & non-integer visibility/timeout/batchingWindow or omitted batchingWindowSeconds
    assertFailsPath({ visibilityTimeoutSeconds: 43201 }, 'visibilityTimeoutSeconds');
    assertFailsPath({ visibilityTimeoutSeconds: 95.5 }, 'visibilityTimeoutSeconds');
    assertFailsPath({ timeoutSeconds: 15.5, visibilityTimeoutSeconds: 120 }, 'visibilityTimeoutSeconds');
    assertFailsPath({ batchingWindowSeconds: 5.5, visibilityTimeoutSeconds: 120 }, 'visibilityTimeoutSeconds');
    const missingBatchWindow = validatePracticeSubmission(ex, {
      type: 'debugging',
      diagnosisId: validDiag,
      fixInput: JSON.stringify({
        functionName: 'order-processor',
        memoryMb: 256,
        timeoutSeconds: 15,
        visibilityTimeoutSeconds: 120,
        maximumConcurrency: 25,
        redrivePolicy: { deadLetterTargetArn: validDlqArn, maxReceiveCount: 5 },
        idempotencyKeyRequired: true,
      }),
    });
    expect(missingBatchWindow.status).toBe('partially-correct');
    expect(
      missingBatchWindow.feedback.some(
        (f) => f.severity === 'error' && f.path === 'visibilityTimeoutSeconds',
      ),
    ).toBe(true);

    // Invalid memory bounds
    assertFailsPath({ memoryMb: 128 }, 'memoryMb');
    assertFailsPath({ memoryMb: 10241 }, 'memoryMb');

    // Invalid DLQ redrivePolicy cases
    assertFailsPath(
      { redrivePolicy: { deadLetterTargetArn: validDlqArn, maxReceiveCount: 4 } },
      'redrivePolicy.maxReceiveCount',
    );
    assertFailsPath(
      { redrivePolicy: { deadLetterTargetArn: validDlqArn, maxReceiveCount: 21 } },
      'redrivePolicy.maxReceiveCount',
    );
    assertFailsPath(
      { redrivePolicy: { deadLetterTargetArn: validDlqArn, maxReceiveCount: null } },
      'redrivePolicy.maxReceiveCount',
    );
    assertFailsPath(
      { redrivePolicy: { deadLetterTargetArn: '', maxReceiveCount: 5 } },
      'redrivePolicy.deadLetterTargetArn',
    );
    assertFailsPath(
      { redrivePolicy: { deadLetterTargetArn: 'order-processor-dlq', maxReceiveCount: 5 } },
      'redrivePolicy.deadLetterTargetArn',
    );
    assertFailsPath(
      { redrivePolicy: { deadLetterTargetArn: 'arn:aws:sns:us-east-1:123456789012:topic', maxReceiveCount: 5 } },
      'redrivePolicy.deadLetterTargetArn',
    );
    assertFailsPath(
      {
        redrivePolicy: {
          deadLetterTargetArn: 'arn:aws:sqs:us-east-1:123456789012:order-processor-dlq.fifo',
          maxReceiveCount: 5,
        },
      },
      'redrivePolicy.deadLetterTargetArn',
    );

    // Invalid ESM maximumConcurrency cases
    assertFailsPath({ maximumConcurrency: 1 }, 'maximumConcurrency');
    assertFailsPath({ maximumConcurrency: 51 }, 'maximumConcurrency');
    assertFailsPath({ maximumConcurrency: null }, 'maximumConcurrency');

    // Missing idempotency guard
    assertFailsPath({ idempotencyKeyRequired: false }, 'idempotencyKeyRequired');

    // Unmodified starter code, wrong diagnosis, malformed JSON, and determinism
    if (ex.type === 'debugging' && ex.fix?.kind === 'json-config') {
      const unmodifiedStarter = validatePracticeSubmission(ex, {
        type: 'debugging',
        diagnosisId: validDiag,
        fixInput: ex.fix.starterCode,
      });
      expect(unmodifiedStarter.status).toBe('partially-correct');
      expect(unmodifiedStarter.score).toBeCloseTo(0.5 + 0.5 * (7 / 15));
      for (const expectedErrorPath of [
        'memoryMb',
        'timeoutSeconds',
        'maximumConcurrency',
        'redrivePolicy.deadLetterTargetArn',
        'redrivePolicy.maxReceiveCount',
        'idempotencyKeyRequired',
      ]) {
        expect(
          unmodifiedStarter.feedback.some((f) => f.severity === 'error' && f.path === expectedErrorPath),
          expectedErrorPath,
        ).toBe(true);
      }
    }

    const wrongDiagRightFix = validatePracticeSubmission(ex, {
      type: 'debugging',
      diagnosisId: 'serverless-never-scales-past-one',
      fixInput: makeFixJson(),
    });
    expect(wrongDiagRightFix.status).toBe('partially-correct');
    expect(wrongDiagRightFix.score).toBeCloseTo(0.5);

    const badJson = validatePracticeSubmission(ex, {
      type: 'debugging',
      diagnosisId: validDiag,
      fixInput: '{ bad json',
    });
    expect(badJson.status).toBe('partially-correct');
    expect(badJson.syntaxError).toBeDefined();

    const first = validatePracticeSubmission(ex, {
      type: 'debugging',
      diagnosisId: validDiag,
      fixInput: makeFixJson(),
    });
    const second = validatePracticeSubmission(ex, {
      type: 'debugging',
      diagnosisId: validDiag,
      fixInput: makeFixJson(),
    });
    expect(first).toEqual(second);
  });

  it('5. validates cloud-practice-fill-blank-block-iops', () => {
    const ex = cloudPracticeExercises['cloud-practice-fill-blank-block-iops']!;

    const ok = validatePracticeSubmission(ex, {
      type: 'fill-blank',
      values: {
        throughputMbs: '48',
        gp3BaselineIops: '3000',
        snapshotBehavior: 'INCREMENTAL',
        attachmentScope: 'availability zone',
      },
    });
    expect(ok.status).toBe('correct');
    expect(ok.score).toBe(1);

    const partial = validatePracticeSubmission(ex, {
      type: 'fill-blank',
      values: {
        throughputMbs: '48',
        gp3BaselineIops: '3000',
        snapshotBehavior: 'full',
        attachmentScope: 'Region',
      },
    });
    expect(partial.status).toBe('partially-correct');
    expect(partial.score).toBe(0.5);
  });

  it('6. validates cloud-practice-json-alb-routing-rules', () => {
    const ex = cloudPracticeExercises['cloud-practice-json-alb-routing-rules']!;

    const valid = validatePracticeSubmission(ex, {
      type: 'json-config',
      content: JSON.stringify({
        listener: {
          protocol: 'HTTPS',
          port: 443,
          tlsTermination: true,
          forwardClientIpHeader: 'X-Forwarded-For',
        },
        rules: [
          {
            name: 'api-routes',
            priority: 10,
            pathPattern: '/api/*',
            backendPool: 'api-backend-pool',
          },
          {
            name: 'catch-all-web',
            priority: 20,
            pathPattern: '/*',
            backendPool: 'web-backend-pool',
          },
        ],
        healthProbe: {
          protocol: 'HTTP',
          path: '/healthz',
        },
      }),
    });
    expect(valid.status).toBe('correct');
    expect(valid.score).toBe(1);

    const malformed = validatePracticeSubmission(ex, {
      type: 'json-config',
      content: '{"listener":',
    });
    expect(malformed.status).toBe('incorrect');
    expect(malformed.syntaxError).toBeDefined();
  });

  it('7. validates cloud-practice-scenario-l4-load-balancing', () => {
    const ex = cloudPracticeExercises['cloud-practice-scenario-l4-load-balancing']!;

    expect(
      validatePracticeSubmission(ex, {
        type: 'scenario-decision',
        selectedOptionId: 'regional-l4-standard',
      }).status,
    ).toBe('correct');

    expect(
      validatePracticeSubmission(ex, {
        type: 'scenario-decision',
        selectedOptionId: 'azure-basic-lb',
      }).status,
    ).toBe('incorrect');
  });

  it('8. validates cloud-practice-json-iam-least-privilege including aws:SecureTransport path', () => {
    const ex = cloudPracticeExercises['cloud-practice-json-iam-least-privilege']!;

    const valid = validatePracticeSubmission(ex, {
      type: 'json-config',
      content: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'ReadExports',
            Effect: 'Allow',
            Action: 's3:GetObject',
            Resource: 'arn:aws:s3:::prod-reports-bucket/exports/*',
          },
          {
            Sid: 'DenyInsecureTransport',
            Effect: 'Deny',
            Action: 's3:*',
            Resource: 'arn:aws:s3:::prod-reports-bucket/*',
            Condition: {
              Bool: {
                'aws:SecureTransport': 'false',
              },
            },
          },
        ],
      }),
    });
    expect(valid.status).toBe('correct');
    expect(valid.score).toBe(1);

    const wrongCondition = validatePracticeSubmission(ex, {
      type: 'json-config',
      content: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'ReadExports',
            Effect: 'Allow',
            Action: 's3:*',
            Resource: '*',
          },
          {
            Sid: 'DenyInsecureTransport',
            Effect: 'Allow',
            Action: 's3:*',
            Resource: 'arn:aws:s3:::prod-reports-bucket/*',
            Condition: {
              Bool: {
                'aws:SecureTransport': 'true',
              },
            },
          },
        ],
      }),
    });
    expect(wrongCondition.status).toBe('partially-correct');
    expect(wrongCondition.score).toBeLessThan(1);
  });

  it('9. validates cloud-practice-json-storage-lifecycle-policy', () => {
    const ex = cloudPracticeExercises['cloud-practice-json-storage-lifecycle-policy']!;

    const valid = validatePracticeSubmission(ex, {
      type: 'json-config',
      content: JSON.stringify({
        bucketName: 'prod-audit-archives',
        blockPublicAccess: true,
        enforceHttpsOnly: true,
        versioningEnabled: true,
        lifecycleRules: [
          {
            id: 'archive-old-logs',
            transitionToCoolDays: 30,
            transitionToArchiveDays: 90,
            expireDays: 365,
          },
        ],
      }),
    });
    expect(valid.status).toBe('correct');
    expect(valid.score).toBe(1);

    const partial = validatePracticeSubmission(ex, {
      type: 'json-config',
      content: JSON.stringify({
        bucketName: 'prod-audit-archives',
        blockPublicAccess: true,
        enforceHttpsOnly: false,
        versioningEnabled: false,
        lifecycleRules: [
          {
            id: 'archive-old-logs',
            transitionToCoolDays: 0,
            transitionToArchiveDays: 0,
            expireDays: 0,
          },
        ],
      }),
    });
    expect(partial.status).toBe('partially-correct');
  });

  it('10. validates cloud-practice-ordering-dr-failover and determinism', () => {
    const ex = cloudPracticeExercises['cloud-practice-ordering-dr-failover']!;
    const expectedOrder = [
      'confirm-primary-outage',
      'fence-primary-writes',
      'promote-secondary-db',
      'scale-secondary-compute',
      'shift-global-traffic',
      'establish-reverse-replication',
    ];

    const first = validatePracticeSubmission(ex, { type: 'ordering', orderedIds: expectedOrder });
    const second = validatePracticeSubmission(ex, { type: 'ordering', orderedIds: expectedOrder });
    expect(first.status).toBe('correct');
    expect(first.score).toBe(1);
    expect(first).toEqual(second);

    const reversed = validatePracticeSubmission(ex, {
      type: 'ordering',
      orderedIds: [...expectedOrder].reverse(),
    });
    expect(reversed.status).toBe('incorrect');
    expect(reversed.score).toBe(0);
  });
});

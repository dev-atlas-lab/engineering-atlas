import { parseDocument } from 'yaml';
import type { PracticeFieldRule, PracticeValidationResult, YamlConfigExercise } from '../types';
import { evaluateFieldRules } from '../utils/normalization';
import {
  makeEmptySubmissionResult,
  makeInvalidExerciseResult,
  makeValidationResult,
} from '../utils/validation-errors';

/** Validates raw YAML text against syntax and declarative semantic field rules.
 *  Static client-side check only — does not validate against a live cluster API. */
export function validateYamlAgainstRules(
  exerciseId: string,
  content: string,
  rules: readonly PracticeFieldRule[],
): PracticeValidationResult {
  if (rules.length === 0) {
    return makeInvalidExerciseResult(exerciseId, 'YAML exercise defines no validation rules.');
  }

  if (content.trim().length === 0) {
    return makeEmptySubmissionResult(exerciseId, 'Enter YAML configuration before checking your answer.');
  }

  const doc = parseDocument(content, { prettyErrors: true });
  if (doc.errors.length > 0) {
    const firstError = doc.errors[0]!;
    const pos = firstError.linePos?.[0];
    const location = pos ? ` (line ${pos.line}, column ${pos.col})` : '';
    const cleanMessage = firstError.message.split('\n')[0] ?? 'Malformed YAML syntax.';
    return makeValidationResult({
      exerciseId,
      status: 'incorrect',
      score: 0,
      summary: `YAML syntax error${location}: fix the syntax issue before semantic checks can run.`,
      feedback: [
        {
          severity: 'error',
          path: pos ? `line ${pos.line}:${pos.col}` : 'syntax',
          message: cleanMessage,
        },
      ],
      syntaxError: {
        message: cleanMessage,
        line: pos?.line,
        column: pos?.col,
      },
    });
  }

  let parsed: unknown;
  try {
    parsed = doc.toJS();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to evaluate parsed YAML document.';
    return makeValidationResult({
      exerciseId,
      status: 'incorrect',
      score: 0,
      summary: 'YAML syntax error: document could not be converted to structured data.',
      feedback: [{ severity: 'error', path: 'syntax', message: msg }],
      syntaxError: { message: msg },
    });
  }

  if (parsed === null || parsed === undefined || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return makeValidationResult({
      exerciseId,
      status: 'incorrect',
      score: 0,
      summary: 'YAML parsed cleanly, but the root document must be a key-value mapping (object).',
      feedback: [
        {
          severity: 'error',
          path: 'root',
          message: 'Expected a YAML mapping at the root of the manifest.',
        },
      ],
    });
  }

  const { passedCount, totalCount, feedback } = evaluateFieldRules(parsed, rules);

  if (passedCount === totalCount) {
    return makeValidationResult({
      exerciseId,
      status: 'correct',
      score: 1,
      summary: `Correct — YAML syntax is valid and all ${totalCount} configuration checks passed (static client-side check).`,
      feedback,
    });
  }

  if (passedCount > 0) {
    return makeValidationResult({
      exerciseId,
      status: 'partially-correct',
      score: passedCount / totalCount,
      summary: `YAML syntax is valid, and ${passedCount} of ${totalCount} configuration checks passed.`,
      feedback,
    });
  }

  return makeValidationResult({
    exerciseId,
    status: 'incorrect',
    score: 0,
    summary: `YAML syntax is valid, but none of the ${totalCount} configuration checks passed yet.`,
    feedback,
  });
}

export function validateYamlConfigExercise(
  exercise: YamlConfigExercise,
  content: string,
): PracticeValidationResult {
  return validateYamlAgainstRules(exercise.id, content, exercise.rules);
}

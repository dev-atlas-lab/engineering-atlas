import type { JsonConfigExercise, PracticeFieldRule, PracticeValidationResult } from '../types';
import { evaluateFieldRules } from '../utils/normalization';
import {
  makeEmptySubmissionResult,
  makeInvalidExerciseResult,
  makeValidationResult,
} from '../utils/validation-errors';

function extractJsonLineColumn(input: string, message: string): { line?: number; column?: number } {
  // Handle V8 "at position N" or "line L column C" syntax error messages safely.
  const lineColMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(message);
  if (lineColMatch) {
    return { line: Number(lineColMatch[1]), column: Number(lineColMatch[2]) };
  }
  const posMatch = /position\s+(\d+)/i.exec(message);
  if (posMatch) {
    const pos = Number(posMatch[1]);
    if (Number.isFinite(pos) && pos >= 0 && pos <= input.length) {
      const before = input.slice(0, pos);
      const lines = before.split('\n');
      return { line: lines.length, column: lines[lines.length - 1]!.length + 1 };
    }
  }
  return {};
}

export function validateJsonAgainstRules(
  exerciseId: string,
  content: string,
  rules: readonly PracticeFieldRule[],
): PracticeValidationResult {
  if (rules.length === 0) {
    return makeInvalidExerciseResult(exerciseId, 'JSON exercise defines no validation rules.');
  }

  if (content.trim().length === 0) {
    return makeEmptySubmissionResult(exerciseId, 'Enter JSON configuration before checking your answer.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Malformed JSON syntax.';
    const { line, column } = extractJsonLineColumn(content, rawMsg);
    const location = line !== undefined && column !== undefined ? ` (line ${line}, column ${column})` : '';
    return makeValidationResult({
      exerciseId,
      status: 'incorrect',
      score: 0,
      summary: `JSON syntax error${location}: fix the syntax issue before configuration checks can run.`,
      feedback: [
        {
          severity: 'error',
          path: line !== undefined && column !== undefined ? `line ${line}:${column}` : 'syntax',
          message: rawMsg,
        },
      ],
      syntaxError: { message: rawMsg, line, column },
    });
  }

  if (parsed === null || typeof parsed !== 'object') {
    return makeValidationResult({
      exerciseId,
      status: 'incorrect',
      score: 0,
      summary: 'JSON parsed cleanly, but the root value must be an object or array.',
      feedback: [{ severity: 'error', path: 'root', message: 'Expected a JSON object or array at the root.' }],
    });
  }

  const { passedCount, totalCount, feedback } = evaluateFieldRules(parsed, rules);

  if (passedCount === totalCount) {
    return makeValidationResult({
      exerciseId,
      status: 'correct',
      score: 1,
      summary: `Correct — JSON syntax is valid and all ${totalCount} configuration checks passed.`,
      feedback,
    });
  }

  if (passedCount > 0) {
    return makeValidationResult({
      exerciseId,
      status: 'partially-correct',
      score: passedCount / totalCount,
      summary: `JSON syntax is valid, and ${passedCount} of ${totalCount} configuration checks passed.`,
      feedback,
    });
  }

  return makeValidationResult({
    exerciseId,
    status: 'incorrect',
    score: 0,
    summary: `JSON syntax is valid, but none of the ${totalCount} configuration checks passed yet.`,
    feedback,
  });
}

export function validateJsonConfigExercise(
  exercise: JsonConfigExercise,
  content: string,
): PracticeValidationResult {
  return validateJsonAgainstRules(exercise.id, content, exercise.rules);
}

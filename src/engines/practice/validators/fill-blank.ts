import type { FillBlankExercise, PracticeFeedback, PracticeValidationResult } from '../types';
import { normalizeText } from '../utils/normalization';
import {
  makeEmptySubmissionResult,
  makeInvalidExerciseResult,
  makeValidationResult,
} from '../utils/validation-errors';

export function validateFillBlankExercise(
  exercise: FillBlankExercise,
  values: Readonly<Record<string, string>>,
): PracticeValidationResult {
  if (exercise.blanks.length === 0) {
    return makeInvalidExerciseResult(exercise.id, 'Fill-in-the-blank exercise defines no blanks.');
  }
  for (const blank of exercise.blanks) {
    if (blank.acceptedValues.length === 0) {
      return makeInvalidExerciseResult(
        exercise.id,
        `Blank "${blank.id}" defines no accepted values.`,
      );
    }
  }

  const nonEmptyCount = exercise.blanks.filter((b) => (values[b.id] ?? '').trim().length > 0).length;
  if (nonEmptyCount === 0) {
    return makeEmptySubmissionResult(exercise.id, 'Fill in at least one blank before checking your answer.');
  }

  let passedCount = 0;
  const feedback: PracticeFeedback[] = [];

  for (const blank of exercise.blanks) {
    const raw = values[blank.id] ?? '';
    if (raw.trim().length === 0) {
      feedback.push({
        severity: 'error',
        path: blank.id,
        message: `${blank.label}: blank is empty.`,
      });
      continue;
    }

    const normOpts = {
      caseSensitive: blank.caseSensitive ?? true,
      trimWhitespace: blank.trimWhitespace ?? true,
      collapseWhitespace: blank.collapseWhitespace ?? false,
    };
    const submittedNorm = normalizeText(raw, normOpts);
    const matched = blank.acceptedValues.some((expected) => normalizeText(expected, normOpts) === submittedNorm);

    if (matched) {
      passedCount += 1;
      feedback.push({
        severity: 'pass',
        path: blank.id,
        message: `${blank.label}: correct.`,
      });
    } else {
      const caseHint =
        normOpts.caseSensitive &&
        blank.acceptedValues.some(
          (expected) =>
            normalizeText(expected, { ...normOpts, caseSensitive: false }) ===
            normalizeText(raw, { ...normOpts, caseSensitive: false }),
        )
          ? ' Check letter casing — this field is case-sensitive.'
          : '';
      feedback.push({
        severity: 'error',
        path: blank.id,
        message: `${blank.label}: “${raw.trim()}” is not expected here.${caseHint}`,
      });
    }
  }

  const total = exercise.blanks.length;
  if (passedCount === total) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'correct',
      score: 1,
      summary: 'Correct — every blank matches the expected syntax.',
      feedback,
    });
  }

  if (passedCount > 0) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'partially-correct',
      score: passedCount / total,
      summary: `Partially correct — ${passedCount} of ${total} blanks are right.`,
      feedback,
    });
  }

  return makeValidationResult({
    exerciseId: exercise.id,
    status: 'incorrect',
    score: 0,
    summary: 'Incorrect — check the feedback for each blank and retry.',
    feedback,
  });
}

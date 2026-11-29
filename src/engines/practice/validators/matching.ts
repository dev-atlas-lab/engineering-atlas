import type { MatchingExercise, PracticeFeedback, PracticeValidationResult } from '../types';
import {
  makeEmptySubmissionResult,
  makeInvalidExerciseResult,
  makeValidationResult,
} from '../utils/validation-errors';

export function validateMatchingExercise(
  exercise: MatchingExercise,
  pairs: Readonly<Record<string, string>>,
): PracticeValidationResult {
  if (exercise.prompts.length === 0 || exercise.targets.length === 0) {
    return makeInvalidExerciseResult(exercise.id, 'Matching exercise must define prompts and target options.');
  }

  const targetById = new Map(exercise.targets.map((t) => [t.id, t]));
  for (const prompt of exercise.prompts) {
    const expectedTargetId = exercise.expectedPairs[prompt.id];
    if (!expectedTargetId || !targetById.has(expectedTargetId)) {
      return makeInvalidExerciseResult(
        exercise.id,
        `Matching exercise is missing a valid expected target for prompt "${prompt.id}".`,
      );
    }
  }

  const answeredCount = exercise.prompts.filter((p) => Boolean(pairs[p.id]?.trim())).length;
  if (answeredCount === 0) {
    return makeEmptySubmissionResult(exercise.id, 'Match each item before checking your answer.');
  }

  let matchedCount = 0;
  const feedback: PracticeFeedback[] = [];

  for (const prompt of exercise.prompts) {
    const submittedTargetId = pairs[prompt.id];
    const expectedTargetId = exercise.expectedPairs[prompt.id]!;
    if (!submittedTargetId) {
      feedback.push({
        severity: 'error',
        path: prompt.id,
        message: `“${prompt.label}” has not been matched yet.`,
      });
      continue;
    }

    const chosenTarget = targetById.get(submittedTargetId);
    if (!chosenTarget) {
      feedback.push({
        severity: 'error',
        path: prompt.id,
        message: `“${prompt.label}” was matched to an unrecognized option.`,
      });
      continue;
    }

    if (submittedTargetId === expectedTargetId) {
      matchedCount += 1;
      feedback.push({
        severity: 'pass',
        path: prompt.id,
        message: `“${prompt.label}” → “${chosenTarget.label}” is correct.`,
      });
    } else {
      feedback.push({
        severity: 'error',
        path: prompt.id,
        message: `“${prompt.label}” does not match “${chosenTarget.label}”.`,
      });
    }
  }

  const total = exercise.prompts.length;
  if (matchedCount === total) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'correct',
      score: 1,
      summary: 'Correct — every pair matches accurately.',
      feedback,
    });
  }

  if (matchedCount > 0) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'partially-correct',
      score: matchedCount / total,
      summary: `Partially correct — ${matchedCount} of ${total} pairs are right.`,
      feedback,
    });
  }

  return makeValidationResult({
    exerciseId: exercise.id,
    status: 'incorrect',
    score: 0,
    summary: 'None of the pairs match yet. Review the definitions and retry.',
    feedback,
  });
}

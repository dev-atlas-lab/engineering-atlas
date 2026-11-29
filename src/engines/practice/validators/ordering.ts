import type { OrderingExercise, PracticeFeedback, PracticeValidationResult } from '../types';
import {
  makeEmptySubmissionResult,
  makeInvalidExerciseResult,
  makeValidationResult,
} from '../utils/validation-errors';

export function validateOrderingExercise(
  exercise: OrderingExercise,
  orderedIds: readonly string[],
): PracticeValidationResult {
  if (exercise.items.length < 2 || exercise.acceptedOrders.length === 0) {
    return makeInvalidExerciseResult(
      exercise.id,
      'Ordering exercise must define at least two items and one accepted order.',
    );
  }

  const itemById = new Map(exercise.items.map((item) => [item.id, item]));
  for (const order of exercise.acceptedOrders) {
    if (order.length !== exercise.items.length || order.some((id) => !itemById.has(id))) {
      return makeInvalidExerciseResult(
        exercise.id,
        'Ordering exercise acceptedOrders must contain every item ID exactly once.',
      );
    }
  }

  if (orderedIds.length === 0) {
    return makeEmptySubmissionResult(exercise.id, 'Arrange the steps in order before submitting.');
  }

  if (
    orderedIds.length !== exercise.items.length ||
    new Set(orderedIds).size !== exercise.items.length ||
    orderedIds.some((id) => !itemById.has(id))
  ) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'incorrect',
      score: 0,
      summary: 'Submission must include every step exactly once.',
      feedback: [{ severity: 'error', message: 'Every step must appear once in the submitted sequence.' }],
    });
  }

  // Pick the accepted ordering with the highest exact-position match count.
  let bestOrder = exercise.acceptedOrders[0]!;
  let bestMatches = -1;
  for (const candidate of exercise.acceptedOrders) {
    let matches = 0;
    for (let i = 0; i < candidate.length; i += 1) {
      if (orderedIds[i] === candidate[i]) matches += 1;
    }
    if (matches > bestMatches) {
      bestMatches = matches;
      bestOrder = candidate;
    }
  }

  const total = exercise.items.length;
  const feedback: PracticeFeedback[] = orderedIds.map((id, index) => {
    const label = itemById.get(id)!.label;
    const isRightSpot = bestOrder[index] === id;
    return {
      severity: isRightSpot ? 'pass' : 'error',
      path: `step-${index + 1}`,
      message: isRightSpot
        ? `Step ${index + 1} (“${label}”) is in the right position.`
        : `Step ${index + 1} (“${label}”) is out of order.`,
    };
  });

  if (bestMatches === total) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'correct',
      score: 1,
      summary: 'Correct — all steps are in the right order.',
      feedback,
    });
  }

  if (bestMatches > 0) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'partially-correct',
      score: bestMatches / total,
      summary: `Partially correct — ${bestMatches} of ${total} steps are in their right positions.`,
      feedback,
    });
  }

  return makeValidationResult({
    exerciseId: exercise.id,
    status: 'incorrect',
    score: 0,
    summary: 'None of the steps are in their expected positions yet. Review the sequence and retry.',
    feedback,
  });
}

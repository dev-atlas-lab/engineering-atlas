import type { PracticeFeedback, PracticeValidationResult, ScenarioDecisionExercise } from '../types';
import {
  makeEmptySubmissionResult,
  makeInvalidExerciseResult,
  makeValidationResult,
} from '../utils/validation-errors';

export function validateScenarioDecisionExercise(
  exercise: ScenarioDecisionExercise,
  selectedOptionId: string,
): PracticeValidationResult {
  if (exercise.options.length < 2) {
    return makeInvalidExerciseResult(
      exercise.id,
      'Scenario decision exercise must define at least two decision options.',
    );
  }
  const correctOptions = exercise.options.filter((o) => o.correct);
  if (correctOptions.length === 0) {
    return makeInvalidExerciseResult(
      exercise.id,
      'Scenario decision exercise must define at least one correct option.',
    );
  }

  const chosen = exercise.options.find((o) => o.id === selectedOptionId);
  if (!chosen) {
    return makeEmptySubmissionResult(exercise.id, 'Choose an engineering decision before checking your answer.');
  }

  const feedback: PracticeFeedback[] = exercise.options.map((option) => {
    const isChosen = option.id === chosen.id;
    if (isChosen && option.correct) {
      return { severity: 'pass', path: option.id, message: `${option.label}: ${option.reasoning}` };
    }
    if (isChosen && !option.correct) {
      return { severity: 'error', path: option.id, message: `${option.label}: ${option.reasoning}` };
    }
    return { severity: 'info', path: option.id, message: `${option.label}: ${option.reasoning}` };
  });

  if (chosen.correct) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'correct',
      score: 1,
      summary: `Strong engineering choice — “${chosen.label}” satisfies the scenario constraints.`,
      feedback,
    });
  }

  return makeValidationResult({
    exerciseId: exercise.id,
    status: 'incorrect',
    score: 0,
    summary: `“${chosen.label}” misses key constraints — review the trade-offs below and retry.`,
    feedback,
  });
}

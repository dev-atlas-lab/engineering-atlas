import type { PracticeExercise, PracticeSubmission, PracticeValidationResult } from './types';
import { makeInvalidExerciseResult } from './utils/validation-errors';
import { validateChoiceExercise } from './validators/choice';
import { validateOrderingExercise } from './validators/ordering';
import { validateMatchingExercise } from './validators/matching';
import { validateFillBlankExercise } from './validators/fill-blank';
import { validateYamlConfigExercise } from './validators/yaml-config';
import { validateJsonConfigExercise } from './validators/json-config';
import { validateCliCommandExercise } from './validators/cli-command';
import { validateDebuggingExercise } from './validators/debugging';
import { validateScenarioDecisionExercise } from './validators/scenario-decision';

/** Dispatches a learner submission to the matching deterministic validator.
 *  Rejects mismatched exercise/submission type pairs cleanly without throwing. */
export function validatePracticeSubmission(
  exercise: PracticeExercise,
  submission: PracticeSubmission,
): PracticeValidationResult {
  if (exercise.type !== submission.type) {
    return makeInvalidExerciseResult(
      exercise.id,
      `Submission type "${submission.type}" does not match exercise type "${exercise.type}".`,
    );
  }

  switch (exercise.type) {
    case 'choice':
      return validateChoiceExercise(exercise, (submission as Extract<PracticeSubmission, { type: 'choice' }>).selectedIds);
    case 'ordering':
      return validateOrderingExercise(exercise, (submission as Extract<PracticeSubmission, { type: 'ordering' }>).orderedIds);
    case 'matching':
      return validateMatchingExercise(exercise, (submission as Extract<PracticeSubmission, { type: 'matching' }>).pairs);
    case 'fill-blank':
      return validateFillBlankExercise(exercise, (submission as Extract<PracticeSubmission, { type: 'fill-blank' }>).values);
    case 'yaml-config':
      return validateYamlConfigExercise(exercise, (submission as Extract<PracticeSubmission, { type: 'yaml-config' }>).content);
    case 'json-config':
      return validateJsonConfigExercise(exercise, (submission as Extract<PracticeSubmission, { type: 'json-config' }>).content);
    case 'cli-command':
      return validateCliCommandExercise(exercise, (submission as Extract<PracticeSubmission, { type: 'cli-command' }>).command);
    case 'debugging': {
      const sub = submission as Extract<PracticeSubmission, { type: 'debugging' }>;
      return validateDebuggingExercise(exercise, sub.diagnosisId, sub.fixInput);
    }
    case 'scenario-decision':
      return validateScenarioDecisionExercise(
        exercise,
        (submission as Extract<PracticeSubmission, { type: 'scenario-decision' }>).selectedOptionId,
      );
  }
}

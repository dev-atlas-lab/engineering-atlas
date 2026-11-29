import type { ChoiceExercise, PracticeFeedback, PracticeValidationResult } from '../types';
import {
  makeEmptySubmissionResult,
  makeInvalidExerciseResult,
  makeValidationResult,
} from '../utils/validation-errors';

/**
 * Validates single-choice and multi-select practice exercises.
 *
 * Scoring model:
 * - Single selection: exact match = `correct` (score 1), otherwise `incorrect` (score 0).
 * - Multiple selection:
 *   - Exact set equality = `correct` (score 1).
 *   - When `allowPartialCredit !== false`, selecting a non-empty strict subset
 *     of the correct options with ZERO incorrect options yields `partially-correct`
 *     with `score = matchedCorrect / totalCorrect`. Selecting any wrong option
 *     prevents partial credit so learners cannot game multi-select by checking
 *     every option.
 */
export function validateChoiceExercise(
  exercise: ChoiceExercise,
  selectedIds: readonly string[],
): PracticeValidationResult {
  if (exercise.options.length === 0) {
    return makeInvalidExerciseResult(exercise.id, 'Choice exercise defines no options.');
  }
  const correctOptions = exercise.options.filter((opt) => opt.correct);
  if (correctOptions.length === 0) {
    return makeInvalidExerciseResult(exercise.id, 'Choice exercise defines no correct option.');
  }
  if (exercise.selectionMode === 'single' && correctOptions.length !== 1) {
    return makeInvalidExerciseResult(
      exercise.id,
      'Single-choice exercise must define exactly one correct option.',
    );
  }

  const validOptionIds = new Set(exercise.options.map((opt) => opt.id));
  const uniqueSelected = [...new Set(selectedIds)].filter((id) => validOptionIds.has(id));

  if (uniqueSelected.length === 0) {
    return makeEmptySubmissionResult(exercise.id, 'Select at least one option before checking your answer.');
  }
  if (exercise.selectionMode === 'single' && uniqueSelected.length > 1) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'incorrect',
      score: 0,
      summary: 'Select only one option for this question.',
      feedback: [{ severity: 'error', message: 'Multiple options were submitted for a single-choice exercise.' }],
    });
  }

  const correctIds = new Set(correctOptions.map((opt) => opt.id));
  const selectedSet = new Set(uniqueSelected);

  let matchedCorrect = 0;
  let wrongSelections = 0;

  for (const id of selectedSet) {
    if (correctIds.has(id)) matchedCorrect += 1;
    else wrongSelections += 1;
  }

  const missedCorrect = correctIds.size - matchedCorrect;
  const feedback: PracticeFeedback[] = exercise.options.map((opt) => {
    const isSelected = selectedSet.has(opt.id);
    if (opt.correct && isSelected) {
      return { severity: 'pass', path: opt.id, message: `${opt.label}: ${opt.explanation}` };
    }
    if (!opt.correct && isSelected) {
      return { severity: 'error', path: opt.id, message: `${opt.label}: ${opt.explanation}` };
    }
    return { severity: 'info', path: opt.id, message: `${opt.label}: ${opt.explanation}` };
  });

  if (matchedCorrect === correctIds.size && wrongSelections === 0) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'correct',
      score: 1,
      summary: 'Correct — every required option matches.',
      feedback,
    });
  }

  const allowPartial = exercise.selectionMode === 'multiple' && exercise.allowPartialCredit !== false;
  if (allowPartial && matchedCorrect > 0 && wrongSelections === 0) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'partially-correct',
      score: matchedCorrect / correctIds.size,
      summary: `Partially correct — ${matchedCorrect} of ${correctIds.size} correct options selected (${missedCorrect} still missing).`,
      feedback,
    });
  }

  const detail =
    wrongSelections > 0 && matchedCorrect > 0
      ? `Incorrect — ${wrongSelections} selected option(s) do not apply${missedCorrect > 0 ? ` and ${missedCorrect} correct option(s) were missed` : ''}.`
      : 'Incorrect — review the explanations below and try again.';

  return makeValidationResult({
    exerciseId: exercise.id,
    status: 'incorrect',
    score: 0,
    summary: detail,
    feedback,
  });
}

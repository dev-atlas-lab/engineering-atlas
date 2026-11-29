import type { DebuggingExercise, PracticeFeedback, PracticeValidationResult } from '../types';
import {
  makeEmptySubmissionResult,
  makeInvalidExerciseResult,
  makeValidationResult,
} from '../utils/validation-errors';
import { validateYamlAgainstRules } from './yaml-config';
import { validateJsonAgainstRules } from './json-config';
import { validateCliAgainstSpec } from './cli-command';

export function validateDebuggingExercise(
  exercise: DebuggingExercise,
  diagnosisId: string,
  fixInput?: string,
): PracticeValidationResult {
  if (exercise.diagnosisOptions.length === 0) {
    return makeInvalidExerciseResult(exercise.id, 'Debugging exercise defines no diagnosis options.');
  }
  const correctOptions = exercise.diagnosisOptions.filter((o) => o.correct);
  if (correctOptions.length !== 1) {
    return makeInvalidExerciseResult(
      exercise.id,
      'Debugging exercise must define exactly one correct root-cause diagnosis option.',
    );
  }

  const chosenDiagnosis = exercise.diagnosisOptions.find((o) => o.id === diagnosisId);
  if (!chosenDiagnosis) {
    return makeEmptySubmissionResult(exercise.id, 'Select the root cause before checking your answer.');
  }

  const diagnosisCorrect = chosenDiagnosis.correct;
  const feedback: PracticeFeedback[] = [
    {
      severity: diagnosisCorrect ? 'pass' : 'error',
      path: 'diagnosis',
      message: `Diagnosis (“${chosenDiagnosis.label}”): ${chosenDiagnosis.explanation}`,
    },
  ];

  // Diagnosis-only debugging exercise
  if (!exercise.fix) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: diagnosisCorrect ? 'correct' : 'incorrect',
      score: diagnosisCorrect ? 1 : 0,
      summary: diagnosisCorrect
        ? 'Correct — you accurately identified the root cause.'
        : 'Incorrect root cause — review the diagnostic explanation and retry.',
      feedback,
    });
  }

  // Composite diagnosis + fix exercise
  let fixResult: PracticeValidationResult;
  if (exercise.fix.kind === 'yaml-config') {
    fixResult = validateYamlAgainstRules(exercise.id, fixInput ?? '', exercise.fix.rules);
  } else if (exercise.fix.kind === 'json-config') {
    fixResult = validateJsonAgainstRules(exercise.id, fixInput ?? '', exercise.fix.rules);
  } else {
    fixResult = validateCliAgainstSpec(exercise.id, fixInput ?? '', exercise.fix.spec);
  }

  const combinedFeedback: PracticeFeedback[] = [...feedback, ...fixResult.feedback];
  const fixCorrect = fixResult.status === 'correct';
  const combinedScore = (diagnosisCorrect ? 0.5 : 0) + fixResult.score * 0.5;

  if (diagnosisCorrect && fixCorrect) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'correct',
      score: 1,
      summary: 'Correct — you identified the root cause and applied a valid fix.',
      feedback: combinedFeedback,
    });
  }

  if (diagnosisCorrect && !fixCorrect) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'partially-correct',
      score: combinedScore,
      summary: `Root cause is right, but the fix needs work: ${fixResult.summary}`,
      feedback: combinedFeedback,
      syntaxError: fixResult.syntaxError,
    });
  }

  if (!diagnosisCorrect && fixCorrect) {
    return makeValidationResult({
      exerciseId: exercise.id,
      status: 'partially-correct',
      score: combinedScore,
      summary: 'Your fix passes all checks, but revisit the root-cause diagnosis to verify why it failed.',
      feedback: combinedFeedback,
    });
  }

  return makeValidationResult({
    exerciseId: exercise.id,
    status: combinedScore > 0 ? 'partially-correct' : 'incorrect',
    score: combinedScore,
    summary: fixResult.syntaxError
      ? `Incorrect diagnosis and syntax error in fix: ${fixResult.summary}`
      : 'Both the root-cause diagnosis and the fix need revision.',
    feedback: combinedFeedback,
    syntaxError: fixResult.syntaxError,
  });
}

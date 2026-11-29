import type {
  PracticeFeedback,
  PracticeSyntaxError,
  PracticeValidationResult,
  PracticeValidationStatus,
} from '../types';

export function makeValidationResult(params: {
  exerciseId: string;
  status: PracticeValidationStatus;
  score: number;
  summary: string;
  feedback: readonly PracticeFeedback[];
  syntaxError?: PracticeSyntaxError;
}): PracticeValidationResult {
  const clampedScore = Math.max(0, Math.min(1, Number.isFinite(params.score) ? params.score : 0));
  return {
    exerciseId: params.exerciseId,
    status: params.status,
    score: clampedScore,
    mode: 'client-deterministic',
    summary: params.summary,
    feedback: params.feedback,
    syntaxError: params.syntaxError,
  };
}

export function makeEmptySubmissionResult(exerciseId: string, prompt: string): PracticeValidationResult {
  return makeValidationResult({
    exerciseId,
    status: 'incorrect',
    score: 0,
    summary: prompt,
    feedback: [{ severity: 'error', message: prompt }],
  });
}

export function makeInvalidExerciseResult(exerciseId: string, reason: string): PracticeValidationResult {
  return makeValidationResult({
    exerciseId,
    status: 'incorrect',
    score: 0,
    summary: 'Exercise definition is invalid and cannot be evaluated.',
    feedback: [{ severity: 'error', message: reason }],
  });
}

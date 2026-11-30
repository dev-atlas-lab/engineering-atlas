import { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  RefreshCw,
  Terminal,
  XCircle,
} from 'lucide-react';
import type {
  PracticeExercise,
  PracticeExerciseType,
  PracticeLifecycleState,
  PracticeSubmission,
  PracticeValidationResult,
  PracticeValidationStatus,
} from '../../engines/practice/types';
import { validatePracticeSubmission } from '../../engines/practice/validate';
import { useProgressStore, type PracticeProgressStatus } from '../../stores/progress-store';
import { CodeBlock } from '../code-block';

const typeLabel: Record<PracticeExerciseType, string> = {
  choice: 'Choice',
  ordering: 'Ordering',
  matching: 'Matching',
  'fill-blank': 'Fill in the Blank',
  'yaml-config': 'YAML Config',
  'json-config': 'JSON Config',
  'cli-command': 'CLI Command',
  debugging: 'Debugging',
  'scenario-decision': 'Scenario Decision',
};

const statusConfig: Record<
  PracticeValidationStatus,
  { label: string; borderClass: string; icon: typeof CheckCircle2; iconClass: string }
> = {
  correct: {
    label: 'Correct',
    borderClass: 'border-success/50 bg-success/5',
    icon: CheckCircle2,
    iconClass: 'text-success',
  },
  'partially-correct': {
    label: 'Partially Correct',
    borderClass: 'border-warning/50 bg-warning/5',
    icon: AlertCircle,
    iconClass: 'text-warning',
  },
  incorrect: {
    label: 'Incorrect',
    borderClass: 'border-error/50 bg-error/5',
    icon: XCircle,
    iconClass: 'text-error',
  },
};

function createInitialSubmission(exercise: PracticeExercise): PracticeSubmission {
  switch (exercise.type) {
    case 'choice':
      return { type: 'choice', selectedIds: [] };
    case 'ordering':
      return { type: 'ordering', orderedIds: exercise.items.map((i) => i.id) };
    case 'matching':
      return { type: 'matching', pairs: {} };
    case 'fill-blank':
      return {
        type: 'fill-blank',
        values: Object.fromEntries(exercise.blanks.map((b) => [b.id, ''])),
      };
    case 'yaml-config':
      return { type: 'yaml-config', content: exercise.starterYaml };
    case 'json-config':
      return { type: 'json-config', content: exercise.starterJson };
    case 'cli-command':
      return { type: 'cli-command', command: exercise.starterCommand ?? '' };
    case 'debugging':
      return {
        type: 'debugging',
        diagnosisId: '',
        fixInput: exercise.fix?.starterCode ?? '',
      };
    case 'scenario-decision':
      return { type: 'scenario-decision', selectedOptionId: '' };
  }
}

export interface PracticeExerciseViewProps {
  exercise: PracticeExercise;
  onEvaluated?: (result: PracticeValidationResult) => void;
}

/** Reusable interactive Practice Exercise renderer supporting all 9 MVP types.
 *  Lifecycle: UNANSWERED -> IN_PROGRESS -> SUBMITTED -> (Retry -> IN_PROGRESS | Reset -> UNANSWERED). */
export function PracticeExerciseView({ exercise, onEvaluated }: PracticeExerciseViewProps) {
  const savedPractice = useProgressStore((s) => s.practiceResults[exercise.id]);

  const [submission, setSubmission] = useState<PracticeSubmission>(() => createInitialSubmission(exercise));
  const [lifecycle, setLifecycle] = useState<PracticeLifecycleState>('UNANSWERED');
  const [result, setResult] = useState<PracticeValidationResult | null>(null);
  const [userRevealedHints, setUserRevealedHints] = useState<number | null>(null);

  const status: PracticeProgressStatus = savedPractice?.status ?? 'not-started';
  const attempts: number = savedPractice?.attempts ?? 0;
  const revealedHints =
    userRevealedHints !== null
      ? userRevealedHints
      : Math.min(exercise.hints.length, savedPractice?.hintsUsed ?? 0);

  const isLocked = lifecycle === 'SUBMITTED';

  function updateSubmission(next: PracticeSubmission) {
    if (isLocked) return;
    setSubmission(next);
    if (lifecycle === 'UNANSWERED') setLifecycle('IN_PROGRESS');
  }

  function handleSubmit() {
    const evaluated = validatePracticeSubmission(exercise, submission);
    setResult(evaluated);
    setLifecycle('SUBMITTED');
    onEvaluated?.(evaluated);

    const submissionStatus: PracticeProgressStatus =
      evaluated.status === 'correct' ? 'passed' : 'attempted';
    const hintsCount =
      typeof (revealedHints as unknown as { size?: number })?.size === 'number'
        ? (revealedHints as unknown as { size: number }).size
        : Number(revealedHints);

    useProgressStore
      .getState()
      .recordPracticeResult(
        exercise.id,
        submissionStatus,
        hintsCount,
        exercise.learningObjective,
      );
  }

  /** Retry clears the previous submission result and unlocks inputs so the
   *  learner can refine their answer while keeping revealed hints intact. */
  function handleRetry() {
    setResult(null);
    setLifecycle('IN_PROGRESS');
  }

  /** Reset returns the entire exercise to its clean UNANSWERED starter state,
   *  clearing draft input, feedback, and revealed hints. */
  function handleReset() {
    setSubmission(createInitialSubmission(exercise));
    setResult(null);
    setUserRevealedHints(0);
    setLifecycle('UNANSWERED');
  }

  function handleShowNextHint() {
    setUserRevealedHints(Math.min(exercise.hints.length, revealedHints + 1));
  }

  const canReset = lifecycle !== 'UNANSWERED' || revealedHints > 0;
  const activeStatus = result ? statusConfig[result.status] : null;
  const StatusIcon = activeStatus?.icon;

  return (
    <article
      data-practice-id={exercise.id}
      data-lifecycle={lifecycle}
      data-practice-status={status}
      data-attempts={attempts}
      className="space-y-4 rounded-lg border border-border bg-surface p-5"
    >
      <header className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
          <span className="rounded-full border border-border bg-bg-subtle px-2 py-0.5 font-medium text-text-secondary">
            Practice · {typeLabel[exercise.type]}
          </span>
          <span className="capitalize">{exercise.difficulty}</span>
          <span>· Static browser check</span>
          {status !== 'not-started' && (
            <span
              data-testid="practice-status-badge"
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                status === 'passed'
                  ? 'border-success/30 bg-success/10 text-success'
                  : 'border-warning/30 bg-warning/10 text-warning'
              }`}
            >
              <span className="capitalize">{status}</span>
              {attempts > 0 && ` · ${attempts} ${attempts === 1 ? 'attempt' : 'attempts'}`}
            </span>
          )}
        </div>
        <h4 className="text-[15px] font-semibold text-text">{exercise.title}</h4>
        <p className="text-[13.5px] leading-relaxed text-text-secondary">{exercise.instructions}</p>
      </header>

      {/* --- Exercise-specific input surface --- */}
      <div className="space-y-3">
        {exercise.type === 'choice' && submission.type === 'choice' && (
          <fieldset disabled={isLocked} className="space-y-1.5">
            <legend className="sr-only">{exercise.title}</legend>
            {exercise.options.map((option) => {
              const checked = submission.selectedIds.includes(option.id);
              return (
                <label
                  key={option.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border-subtle px-3 py-2 text-[13px] transition-colors hover:bg-bg-subtle has-[:disabled]:cursor-default"
                >
                  <input
                    type={exercise.selectionMode === 'multiple' ? 'checkbox' : 'radio'}
                    name={`practice-${exercise.id}`}
                    checked={checked}
                    disabled={isLocked}
                    onChange={() => {
                      if (exercise.selectionMode === 'single') {
                        updateSubmission({ type: 'choice', selectedIds: [option.id] });
                      } else {
                        const next = checked
                          ? submission.selectedIds.filter((id) => id !== option.id)
                          : [...submission.selectedIds, option.id];
                        updateSubmission({ type: 'choice', selectedIds: next });
                      }
                    }}
                    className="mt-0.5"
                  />
                  <span className="text-text">{option.label}</span>
                </label>
              );
            })}
          </fieldset>
        )}

        {exercise.type === 'ordering' && submission.type === 'ordering' && (
          <ol className="space-y-2" aria-label="Ordered steps">
            {submission.orderedIds.map((itemId, index) => {
              const item = exercise.items.find((i) => i.id === itemId);
              if (!item) return null;
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-border-subtle bg-bg-subtle/40 px-3 py-2 text-[13px]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[11px] font-medium text-text-muted">
                      {index + 1}
                    </span>
                    <span className="text-text">{item.label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={isLocked || index === 0}
                      aria-label={`Move "${item.label}" up`}
                      onClick={() => {
                        const next = [...submission.orderedIds];
                        [next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
                        updateSubmission({ type: 'ordering', orderedIds: next });
                      }}
                      className="rounded border border-border p-1 text-text-secondary hover:bg-bg-subtle hover:text-text disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <ArrowUp aria-hidden className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isLocked || index === submission.orderedIds.length - 1}
                      aria-label={`Move "${item.label}" down`}
                      onClick={() => {
                        const next = [...submission.orderedIds];
                        [next[index], next[index + 1]] = [next[index + 1]!, next[index]!];
                        updateSubmission({ type: 'ordering', orderedIds: next });
                      }}
                      className="rounded border border-border p-1 text-text-secondary hover:bg-bg-subtle hover:text-text disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <ArrowDown aria-hidden className="size-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {exercise.type === 'matching' && submission.type === 'matching' && (
          <div className="space-y-2.5">
            {exercise.prompts.map((prompt) => {
              const selectId = `match-${exercise.id}-${prompt.id}`;
              return (
                <div
                  key={prompt.id}
                  className="flex flex-col gap-1.5 rounded-md border border-border-subtle p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <label htmlFor={selectId} className="text-[13px] font-medium text-text">
                    {prompt.label}
                  </label>
                  <select
                    id={selectId}
                    disabled={isLocked}
                    value={submission.pairs[prompt.id] ?? ''}
                    onChange={(e) =>
                      updateSubmission({
                        type: 'matching',
                        pairs: { ...submission.pairs, [prompt.id]: e.target.value },
                      })
                    }
                    className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-[13px] text-text focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60 sm:max-w-xs"
                  >
                    <option value="">Select match…</option>
                    {exercise.targets.map((target) => (
                      <option key={target.id} value={target.id}>
                        {target.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        )}

        {exercise.type === 'fill-blank' && submission.type === 'fill-blank' && (
          <div className="space-y-3">
            <CodeBlock code={exercise.template} language={exercise.language ?? 'text'} />
            <div className="grid gap-2.5 sm:grid-cols-2">
              {exercise.blanks.map((blank) => {
                const inputId = `blank-${exercise.id}-${blank.id}`;
                return (
                  <div key={blank.id} className="space-y-1">
                    <label htmlFor={inputId} className="block text-[12px] font-medium text-text-secondary">
                      {blank.label}
                    </label>
                    <input
                      id={inputId}
                      type="text"
                      disabled={isLocked}
                      value={submission.values[blank.id] ?? ''}
                      placeholder={blank.placeholder ?? `Enter ${blank.label}`}
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                      onChange={(e) =>
                        updateSubmission({
                          type: 'fill-blank',
                          values: { ...submission.values, [blank.id]: e.target.value },
                        })
                      }
                      className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-[13px] text-text placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {exercise.type === 'yaml-config' && submission.type === 'yaml-config' && (
          <CodeBlock
            code={submission.content}
            language="yaml"
            editable
            showLineNumbers
            disabled={isLocked}
            ariaLabel={`${exercise.title} YAML editor`}
            onChange={(nextCode) => updateSubmission({ type: 'yaml-config', content: nextCode })}
          />
        )}

        {exercise.type === 'json-config' && submission.type === 'json-config' && (
          <CodeBlock
            code={submission.content}
            language="json"
            editable
            showLineNumbers
            disabled={isLocked}
            ariaLabel={`${exercise.title} JSON editor`}
            onChange={(nextCode) => updateSubmission({ type: 'json-config', content: nextCode })}
          />
        )}

        {exercise.type === 'cli-command' && submission.type === 'cli-command' && (
          <div className="space-y-1.5">
            <label
              htmlFor={`cli-${exercise.id}`}
              className="flex items-center gap-1.5 text-[12px] font-medium text-text-secondary"
            >
              <Terminal aria-hidden className="size-3.5" />
              Command (static syntax check — never executed)
            </label>
            <div className="flex items-center rounded-md border border-border bg-bg-subtle/40 px-3 py-2 focus-within:border-accent">
              <span aria-hidden className="mr-2 select-none font-mono text-[13px] text-text-muted">
                $
              </span>
              <input
                id={`cli-${exercise.id}`}
                type="text"
                disabled={isLocked}
                value={submission.command}
                placeholder={exercise.placeholder ?? 'Type the command…'}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                onChange={(e) => updateSubmission({ type: 'cli-command', command: e.target.value })}
                className="w-full min-w-0 bg-transparent font-mono text-[13px] text-text placeholder:text-text-muted focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>
        )}

        {exercise.type === 'debugging' && submission.type === 'debugging' && (
          <div className="space-y-4">
            <CodeBlock
              code={exercise.artifact.code}
              language={exercise.artifact.language}
              caption={exercise.artifact.caption}
              showLineNumbers
            />

            <fieldset disabled={isLocked} className="space-y-1.5">
              <legend className="mb-1 text-[13px] font-medium text-text">{exercise.diagnosisPrompt}</legend>
              {exercise.diagnosisOptions.map((option) => (
                <label
                  key={option.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border-subtle px-3 py-2 text-[13px] hover:bg-bg-subtle has-[:disabled]:cursor-default"
                >
                  <input
                    type="radio"
                    name={`debug-${exercise.id}`}
                    checked={submission.diagnosisId === option.id}
                    disabled={isLocked}
                    onChange={() =>
                      updateSubmission({
                        ...submission,
                        diagnosisId: option.id,
                      })
                    }
                    className="mt-0.5"
                  />
                  <span className="text-text">{option.label}</span>
                </label>
              ))}
            </fieldset>

            {exercise.fix && (
              <div className="space-y-1.5">
                <p className="text-[12.5px] font-medium text-text">Apply your fix:</p>
                {exercise.fix.kind === 'cli-command' ? (
                  <input
                    type="text"
                    disabled={isLocked}
                    aria-label={`${exercise.title} command fix`}
                    value={submission.fixInput ?? ''}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    onChange={(e) => updateSubmission({ ...submission, fixInput: e.target.value })}
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 font-mono text-[13px] text-text focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
                  />
                ) : (
                  <CodeBlock
                    code={submission.fixInput ?? ''}
                    language={exercise.fix.kind === 'yaml-config' ? 'yaml' : 'json'}
                    editable
                    showLineNumbers
                    disabled={isLocked}
                    ariaLabel={`${exercise.title} fix editor`}
                    onChange={(nextCode) => updateSubmission({ ...submission, fixInput: nextCode })}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {exercise.type === 'scenario-decision' && submission.type === 'scenario-decision' && (
          <div className="space-y-3">
            <div className="rounded-md border border-border-subtle bg-bg-subtle/50 p-3 text-[13px] leading-relaxed text-text-secondary">
              <p>{exercise.scenario}</p>
              {exercise.constraints.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[12.5px]">
                  {exercise.constraints.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              )}
            </div>

            <fieldset disabled={isLocked} className="space-y-2">
              <legend className="sr-only">Choose an engineering decision</legend>
              {exercise.options.map((option) => (
                <label
                  key={option.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border-subtle px-3 py-2.5 text-[13px] hover:bg-bg-subtle has-[:disabled]:cursor-default"
                >
                  <input
                    type="radio"
                    name={`scenario-${exercise.id}`}
                    checked={submission.selectedOptionId === option.id}
                    disabled={isLocked}
                    onChange={() =>
                      updateSubmission({ type: 'scenario-decision', selectedOptionId: option.id })
                    }
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block font-medium text-text">{option.label}</span>
                    <span className="block text-[12.5px] text-text-secondary">{option.summary}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          </div>
        )}
      </div>

      {/* --- Progressive hints (never auto-reveal answer) --- */}
      {revealedHints > 0 && (
        <div className="space-y-1.5 rounded-md border border-info/30 bg-info/5 p-3">
          {exercise.hints.slice(0, revealedHints).map((hint) => (
            <div key={hint.id} className="flex items-start gap-2 text-[12.5px] text-text-secondary">
              <Lightbulb aria-hidden className="mt-0.5 size-3.5 shrink-0 text-info" />
              <div>
                <span className="font-medium text-text">{hint.label}: </span>
                <span>{hint.text}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* --- Actions bar --- */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {!isLocked ? (
          <button
            type="button"
            onClick={handleSubmit}
            className="rounded-md bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-text transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Check Answer
          </button>
        ) : (
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-[12.5px] font-medium text-accent-text transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RefreshCw aria-hidden className="size-3.5" />
            Retry
          </button>
        )}

        {canReset && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-[12.5px] font-medium text-text-secondary transition-colors hover:border-accent hover:bg-bg-subtle hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RotateCcw aria-hidden className="size-3.5" />
            Reset
          </button>
        )}

        {exercise.hints.length > 0 && revealedHints < exercise.hints.length && (
          <button
            type="button"
            onClick={handleShowNextHint}
            className="ml-auto inline-flex items-center gap-1 rounded-md border border-border-subtle px-2.5 py-1.5 text-[12px] font-medium text-text-secondary transition-colors hover:border-border hover:bg-bg-subtle hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <HelpCircle aria-hidden className="size-3.5" />
            Show hint ({revealedHints + 1}/{exercise.hints.length})
          </button>
        )}
      </div>

      {/* --- Feedback & Explanation (shown ONLY after submission) --- */}
      {result && activeStatus && StatusIcon && (
        <div
          role="status"
          aria-live="polite"
          data-validation-status={result.status}
          className={`space-y-3 rounded-md border p-3.5 ${activeStatus.borderClass}`}
        >
          <div className="flex items-start gap-2">
            <StatusIcon aria-hidden className={`mt-0.5 size-4 shrink-0 ${activeStatus.iconClass}`} />
            <div className="min-w-0 space-y-0.5">
              <div className="text-[13px] font-semibold text-text">{activeStatus.label}</div>
              <p className="text-[13px] text-text-secondary">{result.summary}</p>
            </div>
          </div>

          {result.syntaxError && (
            <div className="rounded border border-error/30 bg-surface px-2.5 py-1.5 font-mono text-[12px] text-error">
              {result.syntaxError.line !== undefined && result.syntaxError.column !== undefined
                ? `Line ${result.syntaxError.line}, Col ${result.syntaxError.column}: `
                : ''}
              {result.syntaxError.message}
            </div>
          )}

          {result.feedback.length > 0 && (
            <ul className="space-y-1 text-[12.5px] text-text-secondary">
              {result.feedback.map((item, idx) => (
                <li key={`${item.path ?? 'fb'}-${idx}`} className="flex items-start gap-1.5">
                  <span
                    aria-hidden
                    className={
                      item.severity === 'pass'
                        ? 'text-success'
                        : item.severity === 'error'
                          ? 'text-error'
                          : 'text-text-muted'
                    }
                  >
                    {item.severity === 'pass' ? '✓' : item.severity === 'error' ? '✕' : '•'}
                  </span>
                  <span>
                    {item.path && (
                      <code className="mr-1 rounded bg-bg-subtle px-1 py-0.5 font-mono text-[11.5px] text-text">
                        {item.path}
                      </code>
                    )}
                    {item.message}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="border-t border-border-subtle pt-2.5 text-[12.5px] leading-relaxed text-text-secondary">
            <span className="font-medium text-text">Explanation: </span>
            {exercise.explanation}
          </div>
        </div>
      )}
    </article>
  );
}

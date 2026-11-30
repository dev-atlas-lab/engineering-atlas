import { useState } from 'react';
import { useProgressStore } from '../../stores/progress-store';
import type { KnowledgeCheckQuestion } from '../../content/types';

interface KnowledgeCheckProps {
  lessonId: string;
  questions: KnowledgeCheckQuestion[];
}

export function KnowledgeCheck({ lessonId, questions }: KnowledgeCheckProps) {
  return (
    <div className="space-y-4">
      <h3 className="text-[14px] font-medium text-text">Knowledge Check</h3>
      {questions.map((question) => (
        <KnowledgeCheckQuestionView key={question.id} lessonId={lessonId} question={question} />
      ))}
    </div>
  );
}

function KnowledgeCheckQuestionView({
  lessonId,
  question,
}: {
  lessonId: string;
  question: KnowledgeCheckQuestion;
}) {
  const savedResult = useProgressStore((s) => s.knowledgeCheckResults[lessonId]?.[question.id]);

  const [localSelected, setLocalSelected] = useState<Set<string>>(() => new Set());
  const [localSubmitted, setLocalSubmitted] = useState(false);
  const [retried, setRetried] = useState(false);

  const submitted = retried ? localSubmitted : Boolean(savedResult) || localSubmitted;
  const selected = retried
    ? localSelected
    : localSelected.size > 0
      ? localSelected
      : new Set(savedResult?.selectedOptionIds ?? []);

  const isMulti = question.type === 'multi-select';

  function toggle(optionId: string) {
    if (submitted) return;
    setLocalSelected((prev) => {
      const base = retried || localSelected.size > 0 ? prev : new Set(savedResult?.selectedOptionIds ?? []);
      const next = new Set(isMulti ? base : []);
      if (next.has(optionId)) next.delete(optionId);
      else next.add(optionId);
      return next;
    });
  }

  function submit() {
    setLocalSubmitted(true);
    setRetried(false);
    const activeSelected = selected;
    const correctIds = new Set(question.options.filter((o) => o.correct).map((o) => o.id));
    const isCorrect =
      activeSelected.size === correctIds.size && [...activeSelected].every((id) => correctIds.has(id));
    useProgressStore.getState().recordKnowledgeCheckAnswer(
      lessonId,
      question.id,
      isCorrect,
      Array.from(activeSelected),
      question.learningObjective,
    );
  }

  function retry() {
    setRetried(true);
    setLocalSubmitted(false);
    setLocalSelected(new Set());
  }

  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-[13px] font-medium text-text">{question.prompt}</p>
      <div className="mt-2 space-y-1.5">
        {question.options.map((option) => {
          const isSelected = selected.has(option.id);
          return (
            <label
              key={option.id}
              className={`flex items-start gap-2 rounded-md px-2 py-1 text-[13px] ${
                submitted && option.correct ? 'bg-success/10' : ''
              } ${submitted && isSelected && !option.correct ? 'bg-error/10' : ''}`}
            >
              <input
                type={isMulti ? 'checkbox' : 'radio'}
                name={question.id}
                checked={isSelected}
                disabled={submitted}
                onChange={() => toggle(option.id)}
                className="mt-0.5"
              />
              <span className="text-text-secondary">
                <span className="font-medium text-text">{option.label}</span>
                {submitted && <span className="mt-0.5 block text-[12px] text-text-muted">{option.explanation}</span>}
              </span>
            </label>
          );
        })}
      </div>

      {!submitted ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={submit}
            disabled={selected.size === 0}
            className="rounded-md bg-accent px-3 py-1.5 text-[12px] font-medium text-accent-text hover:bg-accent-hover disabled:opacity-40"
          >
            Check answer
          </button>
          {savedResult && savedResult.attempts > 0 && (
            <span className="text-[12px] text-text-muted">
              Previous: {savedResult.attempts} {savedResult.attempts === 1 ? 'attempt' : 'attempts'} ({savedResult.correct ? 'Correct' : 'Incorrect'})
            </span>
          )}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5 text-[12px] text-text-muted">
            <p>
              Difficulty: {question.difficulty} · assesses: {question.learningObjective}
            </p>
            {savedResult && (
              <p
                data-testid={`kc-attempt-status-${question.id}`}
                className="font-medium text-text-secondary"
              >
                <span>
                  {savedResult.attempts} {savedResult.attempts === 1 ? 'attempt' : 'attempts'} ·{' '}
                </span>
                <span className={savedResult.correct ? 'text-success' : 'text-error'}>
                  {savedResult.correct ? 'Correct' : 'Incorrect'}
                </span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={retry}
            className="rounded-md border border-border px-2.5 py-1 text-[12px] font-medium text-text-secondary transition-colors hover:border-accent hover:bg-bg-subtle hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

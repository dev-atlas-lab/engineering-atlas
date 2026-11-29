import { useEffect, useState } from 'react';
import type { PracticeActivityRef } from '../../content/types';
import type { PracticeExercise } from '../../engines/practice/types';
import type { PracticeRegistry } from '../../engines/practice/registry';
import { practiceRegistry } from '../../content/practice-loaders';
import { PracticeExerciseView } from './practice-exercise-view';

interface LessonPracticeSectionProps {
  refs: readonly PracticeActivityRef[];
  registry?: PracticeRegistry;
}

type ItemState =
  | { status: 'loading' }
  | { status: 'ready'; exercise: PracticeExercise }
  | { status: 'missing' }
  | { status: 'error' };

type SettledState = {
  exerciseId: string;
  outcome:
    | { status: 'ready'; exercise: PracticeExercise }
    | { status: 'missing' }
    | { status: 'error' };
};

function ResolvedPracticeItem({
  activityRef,
  registry,
}: {
  activityRef: PracticeActivityRef;
  registry: PracticeRegistry;
}) {
  const [settled, setSettled] = useState<SettledState | null>(null);
  const cached = registry.peek(activityRef.id);

  useEffect(() => {
    if (registry.peek(activityRef.id)) return;

    let active = true;
    registry.load(activityRef.id).then(
      (exercise) => {
        if (!active) return;
        setSettled({
          exerciseId: activityRef.id,
          outcome: exercise ? { status: 'ready', exercise } : { status: 'missing' },
        });
      },
      () => {
        if (active) {
          setSettled({ exerciseId: activityRef.id, outcome: { status: 'error' } });
        }
      },
    );

    return () => {
      active = false;
    };
  }, [activityRef.id, registry]);

  const state: ItemState = cached
    ? { status: 'ready', exercise: cached }
    : settled?.exerciseId === activityRef.id
      ? settled.outcome
      : { status: 'loading' };

  if (state.status === 'loading') {
    return (
      <div
        role="status"
        className="rounded-lg border border-border-subtle bg-bg-subtle/40 p-4 text-[13px] text-text-muted"
      >
        Loading practice: {activityRef.title}…
      </div>
    );
  }

  if (state.status === 'missing') {
    return (
      <div className="rounded-lg border border-border-subtle bg-bg-subtle/40 p-4 text-[13px] text-text-muted">
        Practice activity “{activityRef.title}” is not available yet.
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div
        role="alert"
        className="rounded-lg border border-error/40 bg-error/5 p-4 text-[13px] text-text-secondary"
      >
        Could not load practice activity “{activityRef.title}”. Reload the page to try again.
      </div>
    );
  }

  return <PracticeExerciseView key={state.exercise.id} exercise={state.exercise} />;
}

/** Lazily loaded section rendered inside LessonPage only when a lesson declares
 *  practice `activityRefs`. Default-exported for React.lazy code-splitting so
 *  the Practice Engine and `yaml` parser never enter the initial bundle. */
export default function LessonPracticeSection({
  refs,
  registry = practiceRegistry,
}: LessonPracticeSectionProps) {
  if (refs.length === 0) return null;

  return (
    <section aria-label="Interactive practice" className="space-y-4">
      <h3 className="text-[14px] font-medium text-text">Practice</h3>
      {refs.map((ref) => (
        <ResolvedPracticeItem key={ref.id} activityRef={ref} registry={registry} />
      ))}
    </section>
  );
}

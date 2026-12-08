import { useMemo } from 'react';
import { Link } from 'react-router';
import { AlertCircle, ArrowUpRight, CheckCircle2, FlaskConical, HelpCircle, Sparkles } from 'lucide-react';
import { cn } from '../../lib/utils';
import { defaultRegistry, findLabLocation } from '../../content/registry';
import { learningPaths } from '../../content/paths';
import { useProgressStore } from '../../stores/progress-store';

export interface WeakAreaItem {
  id: string;
  kind: 'Knowledge Check' | 'Practice' | 'Lab';
  title: string;
  issueSummary: string;
  path: string;
}

function ItemKindIcon({ kind, className }: { kind: WeakAreaItem['kind']; className?: string }) {
  switch (kind) {
    case 'Lab':
      return <FlaskConical className={className} />;
    case 'Practice':
      return <Sparkles className={className} />;
    case 'Knowledge Check':
    default:
      return <HelpCircle className={className} />;
  }
}

function findLessonLocation(lessonId: string) {
  for (const domain of defaultRegistry.domains) {
    for (const category of domain.categories) {
      for (const concept of category.concepts) {
        const lesson = concept.lessons?.find((l) => l.id === lessonId);
        if (lesson) {
          return {
            domain,
            category,
            concept,
            lesson,
            path: `/${domain.id}/${category.id}/${concept.id}/${lesson.id}`,
          };
        }
      }
    }
  }
  return undefined;
}

function formatPracticeTitle(exerciseId: string): string {
  const cleaned = exerciseId.replace(/^(?:(?:k8s|net|cloud)-)?practice-/, '');
  return cleaned
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function resolvePracticePath(exerciseId: string): string {
  for (const path of learningPaths) {
    for (const mod of path.modules) {
      for (const step of mod.steps) {
        if (step.activityRefs?.some((a) => a.id === exerciseId)) {
          if (step.conceptId) {
            const loc = defaultRegistry.findConceptLocation(step.conceptId);
            if (loc) return loc.path;
          }
          return `/paths/${path.id}`;
        }
      }
    }
  }

  // Keyword-based fallback for standard concepts
  if (exerciseId.includes('yaml') || exerciseId.includes('manifest')) {
    return '/kubernetes-fundamentals/configuration/yaml-manifests';
  }
  if (exerciseId.includes('pod')) {
    return '/kubernetes-fundamentals/workloads/pod';
  }
  if (exerciseId.includes('deployment') || exerciseId.includes('replicas')) {
    return '/kubernetes-fundamentals/workloads/deployment';
  }
  if (exerciseId.includes('service')) {
    return '/kubernetes-fundamentals/networking/service';
  }
  if (exerciseId.includes('config') || exerciseId.includes('secret')) {
    return '/kubernetes-fundamentals/configuration/configmaps-and-secrets';
  }

  return '/kubernetes-fundamentals';
}

interface WeakAreaReviewProps {
  className?: string;
}

export function WeakAreaReview({ className }: WeakAreaReviewProps) {
  const knowledgeCheckResults = useProgressStore((state) => state.knowledgeCheckResults);
  const practiceResults = useProgressStore((state) => state.practiceResults);
  const labs = useProgressStore((state) => state.labs);

  const items = useMemo<WeakAreaItem[]>(() => {
    const result: WeakAreaItem[] = [];

    // 1. Knowledge checks with correct === false
    for (const [lessonId, questions] of Object.entries(knowledgeCheckResults)) {
      for (const [questionId, rec] of Object.entries(questions)) {
        if (!rec.correct) {
          const loc = findLessonLocation(lessonId);
          const title = loc ? `${loc.lesson.title} (Q: ${questionId})` : `Question ${questionId}`;
          const attemptsText = rec.attempts > 1 ? `${rec.attempts} attempts` : '1 attempt';
          result.push({
            id: `kc-${lessonId}-${questionId}`,
            kind: 'Knowledge Check',
            title,
            issueSummary: `Incorrect on last attempt (${attemptsText})`,
            path: loc?.path ?? '#',
          });
        }
      }
    }

    // 2. Practice exercises with status === 'attempted'
    for (const [exerciseId, rec] of Object.entries(practiceResults)) {
      if (rec.status === 'attempted') {
        const title = formatPracticeTitle(exerciseId);
        const hintsText = rec.hintsUsed > 0 ? `, ${rec.hintsUsed} hint${rec.hintsUsed === 1 ? '' : 's'} used` : '';
        result.push({
          id: `practice-${exerciseId}`,
          kind: 'Practice',
          title,
          issueSummary: `Attempted (${rec.attempts} attempt${rec.attempts === 1 ? '' : 's'}${hintsText}) — not yet passed`,
          path: resolvePracticePath(exerciseId),
        });
      }
    }

    // 3. Labs with status === 'blocked'
    for (const [labId, rec] of Object.entries(labs)) {
      if (rec.status === 'blocked') {
        const loc = findLabLocation(labId);
        const title = loc?.lab.title ?? labId;
        result.push({
          id: `lab-${labId}`,
          kind: 'Lab',
          title,
          issueSummary: 'Lab is blocked — review prerequisites and verification checklist',
          path: loc?.labPath ?? '#',
        });
      }
    }

    return result;
  }, [knowledgeCheckResults, practiceResults, labs]);

  if (items.length === 0) {
    return (
      <div
        data-testid="weak-area-empty"
        className={cn(
          'flex items-center gap-3 rounded-xl border border-border bg-surface p-4 text-[13px]',
          className,
        )}
      >
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
          <CheckCircle2 className="size-4" />
        </div>
        <div>
          <h3 className="font-medium text-text">All caught up! No items need review.</h3>
          <p className="mt-0.5 text-text-secondary">
            Your knowledge checks, practice drills, and local labs are all in good standing.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="weak-area-review"
      className={cn(
        'rounded-xl border border-warning/40 bg-surface p-5 shadow-xs',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
            <AlertCircle className="size-4" />
          </div>
          <div>
            <h3 className="text-[15px] font-semibold text-text">Weak-Area Review</h3>
            <p className="text-[12px] text-text-secondary">
              Items flagged for review based on incorrect answers, incomplete practice, or blocked labs.
            </p>
          </div>
        </div>
        <span
          data-testid="weak-area-count"
          className="inline-flex shrink-0 items-center rounded-full bg-warning/10 px-2.5 py-0.5 text-xs font-medium text-warning"
        >
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      <ul role="list" className="mt-4 divide-y divide-border-subtle">
        {items.map((item) => (
          <li
            key={item.id}
            data-testid="weak-area-item"
            className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                  <ItemKindIcon kind={item.kind} className="size-3 text-text-muted" />
                  {item.kind}
                </span>
                <span className="truncate text-[13px] font-medium text-text">
                  {item.title}
                </span>
              </div>
              <p className="mt-1 text-[12px] text-text-secondary">
                {item.issueSummary}
              </p>
            </div>

            <Link
              to={item.path}
              className="inline-flex shrink-0 items-center gap-1 self-start rounded-md border border-border px-2.5 py-1 text-[12px] font-medium text-text transition-colors hover:border-accent hover:bg-bg-subtle hover:text-accent sm:self-center"
            >
              <span>Re-attempt</span>
              <ArrowUpRight className="size-3.5" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

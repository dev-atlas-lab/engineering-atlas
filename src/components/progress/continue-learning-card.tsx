import { Link } from 'react-router';
import { ArrowRight, BookOpen, Compass, FlaskConical, Play, Route, Sparkles } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useProgressStore, type LastVisitedRecord } from '../../stores/progress-store';
import { learningPaths } from '../../content/paths';
import { computePathProgress } from '../../content/path-progress';

export function formatTimeAgo(timestamp: string): string {
  try {
    const date = new Date(timestamp);
    const time = date.getTime();
    if (Number.isNaN(time)) return '';

    const diffSec = Math.floor((Date.now() - time) / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    });
  } catch {
    return '';
  }
}

function KindIcon({ kind, className }: { kind: LastVisitedRecord['kind'] | 'path'; className?: string }) {
  switch (kind) {
    case 'lab':
      return <FlaskConical className={className} />;
    case 'practice':
      return <Sparkles className={className} />;
    case 'concept':
      return <Compass className={className} />;
    case 'path':
      return <Route className={className} />;
    case 'lesson':
    default:
      return <BookOpen className={className} />;
  }
}

const kindLabels: Record<LastVisitedRecord['kind'] | 'path', string> = {
  lesson: 'Lesson',
  lab: 'Lab',
  practice: 'Practice',
  concept: 'Concept',
  path: 'Learning Path',
};

interface ContinueLearningCardProps {
  className?: string;
}

export function ContinueLearningCard({ className }: ContinueLearningCardProps) {
  const storeState = useProgressStore((state) => state);
  const lastVisited = storeState.lastVisited;

  // Check if any learning path has active progress
  const activePathSummary = learningPaths
    .map((path) => ({ path, summary: computePathProgress(path, storeState) }))
    .find(({ summary }) => (summary.inProgressSteps > 0 || summary.completedSteps > 0) && !summary.isCompleted);

  // If no lastVisited and no active path, show Get Started fallback
  if (!lastVisited && !activePathSummary) {
    return (
      <div
        data-testid="start-learning-card"
        className={cn(
          'rounded-xl border border-border bg-surface p-5 shadow-xs transition-colors hover:border-accent/40',
          className,
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-text-muted">
              <Sparkles className="size-3.5 text-accent" />
              <span>Get Started</span>
            </div>
            <h3 className="mt-1 text-[16px] font-semibold text-text">Start Learning</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">
              Master cloud and container systems with structured lessons, SVG diagrams, and hands-on labs.
            </p>
          </div>
          <Link
            to="/cloud-fundamentals"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-[13px] font-medium text-accent-text transition-colors hover:bg-accent-hover"
          >
            <span>Explore Curriculum</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    );
  }

  // If lastVisited is not set but an active learning path exists, derive from next recommended step
  if (!lastVisited && activePathSummary) {
    const { path, summary } = activePathSummary;
    const nextStep = summary.nextRecommendedStep;
    const title = nextStep ? nextStep.stepState.step.title : path.title;
    const targetUrl = nextStep ? nextStep.stepState.targetUrl : `/paths/${path.id}`;
    const kind = nextStep?.stepState.step.labId ? 'lab' : 'lesson';

    return (
      <div
        data-testid="continue-learning-card"
        className={cn(
          'rounded-xl border border-border bg-surface p-5 shadow-xs transition-colors hover:border-accent/40',
          className,
        )}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-text-muted">
                <Play className="size-3 fill-accent text-accent" />
                <span>Jump Back In</span>
              </span>
              <span
                data-testid="track-badge"
                className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent"
              >
                <Route className="size-3" />
                {path.title}
              </span>
              <span
                data-testid="kind-badge"
                className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-text-secondary"
              >
                <KindIcon kind={kind} className="size-3 text-text-muted" />
                {kindLabels[kind]}
              </span>
            </div>
            <h3 className="mt-1.5 truncate text-[16px] font-semibold text-text">
              {title}
            </h3>
            <p className="mt-1 truncate text-[13px] text-text-secondary">
              {summary.completedSteps} of {summary.executableSteps} steps completed ({summary.percentComplete}%)
            </p>
          </div>

          <Link
            to={targetUrl}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-[13px] font-medium text-accent-text shadow-xs transition-colors hover:bg-accent-hover"
          >
            <span>Resume</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </div>
    );
  }

  // LastVisited is present
  const timeAgo = formatTimeAgo(lastVisited!.timestamp);

  return (
    <div
      data-testid="continue-learning-card"
      className={cn(
        'rounded-xl border border-border bg-surface p-5 shadow-xs transition-colors hover:border-accent/40',
        className,
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-text-muted">
              <Play className="size-3 fill-accent text-accent" />
              <span>Jump Back In</span>
            </span>
            {activePathSummary && (
              <span
                data-testid="track-badge"
                className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent"
              >
                <Route className="size-3" />
                {activePathSummary.path.title}
              </span>
            )}
            <span
              data-testid="kind-badge"
              className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-text-secondary"
            >
              <KindIcon kind={lastVisited!.kind} className="size-3 text-text-muted" />
              {kindLabels[lastVisited!.kind] ?? 'Lesson'}
            </span>
            {timeAgo && (
              <span data-testid="timestamp-text" className="text-[12px] text-text-muted">
                &middot; {timeAgo}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 truncate text-[16px] font-semibold text-text">
            {lastVisited!.title}
          </h3>
          <p className="mt-1 truncate text-[13px] text-text-secondary">
            {lastVisited!.path}
          </p>
        </div>

        <Link
          to={lastVisited!.path}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-[13px] font-medium text-accent-text shadow-xs transition-colors hover:bg-accent-hover"
        >
          <span>Resume</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}

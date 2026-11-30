import { Link } from 'react-router';
import { BookOpen, CheckCircle2, Route } from 'lucide-react';
import { domains } from '../content/registry';
import { learningPaths } from '../content/paths';
import { countConceptsByStatus, formatStatusSummary } from '../content/status';
import { computePathProgress } from '../content/path-progress';
import { useProgressStore } from '../stores/progress-store';
import { ContinueLearningCard } from '../components/progress/continue-learning-card';
import { WeakAreaReview } from '../components/progress/weak-area-review';
import { ProgressPortability } from '../components/progress/progress-portability';

export default function HomePage() {
  const progressState = useProgressStore((state) => state);

  return (
    <div className="mx-auto max-w-2xl py-16 px-4">
      <h1 className="text-2xl font-semibold text-text">Engineering Atlas</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-text-secondary">
        Understand systems. Explore architecture. Master engineering.
      </p>
      <p className="mt-2 text-[15px] leading-relaxed text-text-secondary">
        Interactive visualizations, step-by-step walkthroughs, and hands-on labs
        for core engineering concepts across cloud providers.
      </p>

      <section aria-label="Learning progress and review" className="mt-8 space-y-4">
        <ContinueLearningCard />
        <WeakAreaReview />
        <ProgressPortability />
      </section>

      <div className="mt-10">
        <h2 className="text-xs font-medium uppercase tracking-wider text-text-muted">
          Learning Domains
        </h2>
        <div className="mt-4 space-y-3">
          {domains.map((domain) => (
            <Link
              key={domain.id}
              to={`/${domain.id}`}
              className="group block rounded-lg border border-border p-5 transition-colors hover:border-accent hover:bg-bg-subtle"
            >
              <div className="flex items-start gap-3">
                <BookOpen className="mt-0.5 size-5 shrink-0 text-text-muted transition-colors group-hover:text-accent" />
                <div>
                  <h3 className="text-[15px] font-medium text-text">
                    {domain.title}
                  </h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">
                    {domain.description}
                  </p>
                  <p className="mt-2 text-[13px] text-text-muted">
                    {domain.categories.length} categories &middot;{' '}
                    {domain.categories.reduce((sum, c) => sum + c.concepts.length, 0)} concepts
                  </p>
                  <p className="mt-1 text-[13px] text-text-muted">
                    {formatStatusSummary(countConceptsByStatus(domain.categories.flatMap((c) => c.concepts)))}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {learningPaths.length > 0 && (
        <div className="mt-10">
          <h2 className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Learning Paths
          </h2>
          <div className="mt-4 space-y-3">
            {learningPaths.map((path) => {
              const summary = computePathProgress(path, progressState);

              return (
                <Link
                  key={path.id}
                  to={`/paths/${path.id}`}
                  data-testid={`path-card-${path.id}`}
                  className="group block rounded-lg border border-border p-5 transition-colors hover:border-accent hover:bg-bg-subtle"
                >
                  <div className="flex items-start gap-3">
                    <Route className="mt-0.5 size-5 shrink-0 text-text-muted transition-colors group-hover:text-accent" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[15px] font-medium text-text">{path.title}</h3>
                        {summary.isCompleted ? (
                          <span
                            data-testid="path-badge-completed"
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                          >
                            <CheckCircle2 aria-hidden className="size-3" />
                            Completed
                          </span>
                        ) : summary.completedSteps > 0 || summary.inProgressSteps > 0 ? (
                          <span
                            data-testid="path-badge-progress"
                            className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[11px] font-medium text-accent"
                          >
                            {summary.completedSteps}/{summary.executableSteps} steps ({summary.percentComplete}%)
                          </span>
                        ) : null}
                      </div>

                      <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">
                        {path.description}
                      </p>

                      <p className="mt-2 text-[13px] text-text-muted">
                        {path.modules.length} modules &middot;{' '}
                        {summary.executableSteps} executable labs &middot;{' '}
                        {summary.plannedSteps} planned
                      </p>

                      {(summary.completedSteps > 0 || summary.inProgressSteps > 0) && (
                        <div
                          role="progressbar"
                          aria-valuenow={summary.percentComplete}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuetext={`${summary.percentComplete}% complete`}
                          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-bg-subtle"
                        >
                          <div
                            className="h-full bg-accent transition-all duration-300"
                            style={{ width: `${summary.percentComplete}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

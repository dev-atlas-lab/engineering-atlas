import { Link, useParams } from 'react-router';
import { Route } from 'lucide-react';
import { findDomain } from '../content/registry';
import { findLearningPathsForDomain } from '../content/paths';
import { countConceptsByStatus, formatStatusSummary } from '../content/status';
import { NotFound } from './not-found';

export default function DomainPage() {
  const { domainId } = useParams();
  const domain = domainId ? findDomain(domainId) : undefined;

  if (!domain) return <NotFound />;

  const domainPaths = findLearningPathsForDomain(domain.id);

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold text-text">{domain.title}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-text-secondary">{domain.description}</p>

      {domainPaths.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xs font-medium uppercase tracking-wider text-text-muted">
            Learning Paths
          </h2>
          <ul className="mt-2.5 space-y-2.5">
            {domainPaths.map((path) => (
              <li key={path.id}>
                <Link
                  to={`/paths/${path.id}`}
                  className="group flex items-start gap-3 rounded-lg border border-border p-4 transition-colors hover:border-accent hover:bg-bg-subtle"
                >
                  <Route className="mt-0.5 size-4 shrink-0 text-text-muted transition-colors group-hover:text-accent" />
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium text-text group-hover:text-accent">
                      {path.title}
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">
                      {path.description}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ul className="mt-8 space-y-4">
        {domain.categories.map((category) => (
          <li key={category.id}>
            <Link
              to={`/${domain.id}/${category.id}`}
              className="group block rounded-lg border border-border p-4 transition-colors hover:border-accent hover:bg-bg-subtle"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-[15px] font-medium text-text">{category.title}</h2>
                <span className="text-[13px] text-text-muted">
                  {formatStatusSummary(countConceptsByStatus(category.concepts))}
                </span>
              </div>
              <p className="mt-1 text-[13px] leading-relaxed text-text-secondary">{category.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

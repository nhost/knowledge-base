import { SearchX } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import {
  ScopeBadge,
  StatusBadge,
  VisibilityBadge,
} from '@/components/AccessBadges';
import { SearchBox } from '@/components/SearchBox';
import { Alert } from '@/components/ui/alert';
import { SearchPages } from '@/graphql/operations';
import { useOperation } from '@/lib/kb';
import { pagePath, useSite } from '@/lib/site';

export function SearchPage() {
  const [params] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const { scopeNames } = useSite();
  const { data, error, loading } = useOperation(
    SearchPages,
    { q },
    { skip: !q },
  );
  const hits = (data?.search_pages ?? []).filter((hit) => hit.category);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-3xl font-bold tracking-tight">Search</h1>
      <SearchBox size="lg" className="mt-6" autoFocus={!q} />

      <div className="mt-8" aria-live="polite">
        {error ? (
          <Alert tone="error" title="Search failed">
            {error}
          </Alert>
        ) : null}
        {q && loading ? (
          <p className="text-sm text-muted-foreground">Searching…</p>
        ) : null}
        {q && data && !loading ? (
          <p className="mb-4 text-sm text-muted-foreground">
            {hits.length === 0
              ? null
              : `${hits.length} ${hits.length === 1 ? 'result' : 'results'} for “${q}”`}
          </p>
        ) : null}
        {q && data && !loading && hits.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center">
            <SearchX className="size-8 text-muted-foreground" aria-hidden />
            <p className="mt-3 font-medium">No pages match “{q}”</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try other words, or fewer of them.
            </p>
          </div>
        ) : null}
        <ul className="grid gap-3">
          {hits.map((hit) =>
            hit.category ? (
              <li key={hit.id}>
                <Link
                  to={pagePath(hit.category.slug, hit.slug)}
                  className="group block rounded-xl border bg-card px-5 py-4 transition-colors hover:border-primary/40 hover:bg-accent/40"
                >
                  <p className="text-xs text-muted-foreground">
                    {hit.category.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="font-medium group-hover:text-primary">
                      {hit.title}
                    </span>
                    {hit.status === 'draft' ? (
                      <StatusBadge status="draft" />
                    ) : null}
                    {hit.visibility !== 'public' ? (
                      <VisibilityBadge visibility={hit.visibility} />
                    ) : null}
                    {hit.scope_id ? (
                      <ScopeBadge
                        name={scopeNames.get(hit.scope_id) ?? hit.scope_id}
                      />
                    ) : null}
                  </div>
                  {hit.summary ? (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {hit.summary}
                    </p>
                  ) : null}
                </Link>
              </li>
            ) : null,
          )}
        </ul>
      </div>
    </div>
  );
}

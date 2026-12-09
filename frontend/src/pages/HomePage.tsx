import { ArrowRight, Clock } from 'lucide-react';
import { Link } from 'react-router';
import { ScopeBadge, VisibilityBadge } from '@/components/AccessBadges';
import { SearchBox } from '@/components/SearchBox';
import { Alert } from '@/components/ui/alert';
import { useKb } from '@/lib/kb';
import { categoryPath, orderedPages, pagePath, useSite } from '@/lib/site';

export function HomePage() {
  const { config, viewer } = useKb();
  const { categories, loading, error, scopeNames } = useSite();
  const recent = orderedPages(categories)
    .filter(({ page }) => page.status === 'published')
    .sort((a, b) => b.page.updated_at.localeCompare(a.page.updated_at))
    .slice(0, 5);

  return (
    <div className="mx-auto max-w-4xl">
      <section className="mb-12">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {config.siteTitle}
        </h1>
        <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
          Guides, references and runbooks, in one place.
        </p>
        <SearchBox size="lg" className="mt-6 max-w-2xl" />
        {!viewer.signedIn ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Some pages are only for signed-in readers.{' '}
            <Link
              to="/signin"
              className="font-medium text-primary hover:underline"
            >
              Sign in
            </Link>{' '}
            to see everything you have access to.
          </p>
        ) : null}
      </section>

      {error ? (
        <Alert tone="error" title="Could not load the knowledge base">
          {error}
        </Alert>
      ) : null}

      {loading && categories.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
          {['a', 'b', 'c', 'd'].map((key) => (
            <div key={key} className="h-32 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : null}

      {categories.length > 0 ? (
        <section aria-labelledby="categories-heading">
          <h2
            id="categories-heading"
            className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Browse
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  to={categoryPath(category.slug)}
                  className="group flex h-full flex-col rounded-xl border bg-card p-5 transition-colors hover:border-primary/40 hover:bg-accent/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold group-hover:text-primary">
                      {category.title}
                    </h3>
                    <ArrowRight
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                      aria-hidden
                    />
                  </div>
                  {category.description ? (
                    <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                      {category.description}
                    </p>
                  ) : null}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs text-muted-foreground">
                    <span>
                      {category.pages.length}{' '}
                      {category.pages.length === 1 ? 'page' : 'pages'}
                    </span>
                    {category.visibility !== 'public' ? (
                      <VisibilityBadge visibility={category.visibility} />
                    ) : null}
                    {category.scope_id ? (
                      <ScopeBadge
                        name={
                          scopeNames.get(category.scope_id) ?? category.scope_id
                        }
                      />
                    ) : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {recent.length > 0 ? (
        <section aria-labelledby="recent-heading" className="mt-12">
          <h2
            id="recent-heading"
            className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Recently updated
          </h2>
          <ul className="divide-y rounded-xl border bg-card">
            {recent.map(({ category, page }) => (
              <li key={page.id}>
                <Link
                  to={pagePath(category.slug, page.slug)}
                  className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-accent/40"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{page.title}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {category.title}
                      {page.summary ? ` · ${page.summary}` : ''}
                    </p>
                  </div>
                  <span className="hidden shrink-0 items-center gap-1 text-xs text-muted-foreground sm:flex">
                    <Clock className="size-3.5" aria-hidden />
                    {new Date(page.updated_at).toLocaleDateString()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

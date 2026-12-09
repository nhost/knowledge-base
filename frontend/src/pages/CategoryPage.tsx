import { ChevronRight, Plus } from 'lucide-react';
import { Link, useParams } from 'react-router';
import {
  ScopeBadge,
  StatusBadge,
  VisibilityBadge,
} from '@/components/AccessBadges';
import { ButtonLink } from '@/components/ui/button';
import { useKb } from '@/lib/kb';
import { pagePath, useSite } from '@/lib/site';
import { NotFoundPage } from './NotFoundPage';

export function CategoryPage() {
  const { category: slug } = useParams();
  const { viewer } = useKb();
  const { categories, loading, scopeNames } = useSite();
  const category = categories.find((item) => item.slug === slug);

  if (!category) {
    return loading ? null : <NotFoundPage />;
  }

  const isEditor = viewer.access?.appRole === 'editor';

  return (
    <div className="mx-auto max-w-3xl">
      <nav
        aria-label="Breadcrumb"
        className="mb-4 flex items-center gap-1 text-sm text-muted-foreground"
      >
        <Link to="/" className="hover:text-foreground">
          Home
        </Link>
        <ChevronRight className="size-3.5" aria-hidden />
        <span className="text-foreground">{category.title}</span>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {category.title}
          </h1>
          {category.description ? (
            <p className="mt-2 text-lg text-muted-foreground">
              {category.description}
            </p>
          ) : null}
        </div>
        {isEditor ? (
          <ButtonLink
            to={`/editor/new?category=${category.id}`}
            variant="outline"
            size="sm"
          >
            <Plus aria-hidden />
            New page
          </ButtonLink>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <VisibilityBadge visibility={category.visibility} />
        {category.scope_id ? (
          <ScopeBadge
            name={scopeNames.get(category.scope_id) ?? category.scope_id}
          />
        ) : null}
      </div>

      <ul className="mt-8 grid gap-3">
        {category.pages.map((page) => (
          <li key={page.id}>
            <Link
              to={pagePath(category.slug, page.slug)}
              className="group block rounded-xl border bg-card px-5 py-4 transition-colors hover:border-primary/40 hover:bg-accent/40"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium group-hover:text-primary">
                  {page.title}
                </span>
                {page.status === 'draft' ? (
                  <StatusBadge status="draft" />
                ) : null}
                {page.visibility !== 'public' ? (
                  <VisibilityBadge visibility={page.visibility} />
                ) : null}
                {page.scope_id ? (
                  <ScopeBadge
                    name={scopeNames.get(page.scope_id) ?? page.scope_id}
                  />
                ) : null}
              </div>
              {page.summary ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {page.summary}
                </p>
              ) : null}
            </Link>
          </li>
        ))}
        {category.pages.length === 0 ? (
          <li className="rounded-xl border border-dashed px-5 py-8 text-center text-sm text-muted-foreground">
            This category has no pages you can see yet.
          </li>
        ) : null}
      </ul>
    </div>
  );
}

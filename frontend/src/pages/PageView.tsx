import { ChevronLeft, ChevronRight, Clock, PenSquare } from 'lucide-react';
import { useRef } from 'react';
import { Link, useParams } from 'react-router';
import {
  ScopeBadge,
  StatusBadge,
  VisibilityBadge,
} from '@/components/AccessBadges';
import { Feedback } from '@/components/Feedback';
import { FeedbackSummaryPanel } from '@/components/FeedbackSummaryPanel';
import { Markdown } from '@/components/Markdown';
import { Provenance } from '@/components/Provenance';
import { TableOfContents } from '@/components/TableOfContents';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button';
import { PageBySlug } from '@/graphql/operations';
import { useKb, useOperation } from '@/lib/kb';
import { categoryPath, orderedPages, pagePath, useSite } from '@/lib/site';
import { NotFoundPage } from './NotFoundPage';

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4" aria-busy="true">
      <div className="h-4 w-40 animate-pulse rounded bg-muted" />
      <div className="h-9 w-3/4 animate-pulse rounded bg-muted" />
      <div className="h-4 w-full animate-pulse rounded bg-muted" />
      <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
      <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
    </div>
  );
}

export function PageView() {
  const { category = '', page: slug = '' } = useParams();
  const { viewer } = useKb();
  const { categories, scopeNames } = useSite();
  const articleRef = useRef<HTMLElement>(null);
  const { data, error, loading } = useOperation(PageBySlug, {
    category,
    slug,
  });
  const page = data?.pages[0];

  if (error) {
    return (
      <div className="mx-auto max-w-3xl">
        <Alert tone="error" title="Could not load this page">
          {error}
        </Alert>
      </div>
    );
  }
  if (!page) {
    return loading || !data ? <PageSkeleton /> : <NotFoundPage />;
  }

  const isEditor = viewer.access?.appRole === 'editor';
  const sequence = orderedPages(categories);
  const index = sequence.findIndex((item) => item.page.id === page.id);
  const previous = index > 0 ? sequence[index - 1] : undefined;
  const next = index >= 0 ? sequence[index + 1] : undefined;

  return (
    <div className="mx-auto flex max-w-6xl gap-12">
      <article ref={articleRef} className="min-w-0 max-w-3xl flex-1">
        <nav
          aria-label="Breadcrumb"
          className="mb-4 flex items-center gap-1 text-sm text-muted-foreground"
        >
          <Link to="/" className="hover:text-foreground">
            Home
          </Link>
          {page.category ? (
            <>
              <ChevronRight className="size-3.5" aria-hidden />
              <Link
                to={categoryPath(page.category.slug)}
                className="hover:text-foreground"
              >
                {page.category.title}
              </Link>
            </>
          ) : null}
        </nav>

        <header className="mb-8 border-b pb-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {page.title}
            </h1>
            {isEditor ? (
              <ButtonLink
                to={`/editor/pages/${page.id}`}
                variant="outline"
                size="sm"
              >
                <PenSquare aria-hidden />
                Edit
              </ButtonLink>
            ) : null}
          </div>
          {page.summary ? (
            <p className="mt-3 text-lg text-muted-foreground">{page.summary}</p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {page.status === 'draft' ? <StatusBadge status="draft" /> : null}
            <VisibilityBadge visibility={page.visibility} />
            {page.scope_id ? (
              <ScopeBadge
                name={scopeNames.get(page.scope_id) ?? page.scope_id}
              />
            ) : null}
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden />
              Updated {new Date(page.updated_at).toLocaleDateString()}
            </span>
          </div>
        </header>

        <Markdown>{page.body_md}</Markdown>

        <Provenance sources={page.sources} />

        {page.status === 'published' ? (
          <Feedback key={page.id} pageId={page.id} />
        ) : null}
        {isEditor ? <FeedbackSummaryPanel pageId={page.id} /> : null}

        {previous || next ? (
          <nav
            aria-label="Pages"
            className="mt-12 grid gap-4 border-t pt-6 sm:grid-cols-2"
          >
            {previous ? (
              <Link
                to={pagePath(previous.category.slug, previous.page.slug)}
                className="group rounded-xl border px-4 py-3 transition-colors hover:border-primary/40"
              >
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <ChevronLeft className="size-3.5" aria-hidden />
                  Previous
                </span>
                <span className="mt-1 block font-medium group-hover:text-primary">
                  {previous.page.title}
                </span>
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link
                to={pagePath(next.category.slug, next.page.slug)}
                className="group rounded-xl border px-4 py-3 text-right transition-colors hover:border-primary/40"
              >
                <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                  Next
                  <ChevronRight className="size-3.5" aria-hidden />
                </span>
                <span className="mt-1 block font-medium group-hover:text-primary">
                  {next.page.title}
                </span>
              </Link>
            ) : null}
          </nav>
        ) : null}
      </article>

      <aside className="sticky top-[calc(var(--kb-header)+2.5rem)] hidden max-h-[calc(100vh-var(--kb-header)-4.5rem)] w-56 shrink-0 self-start overflow-y-auto xl:block">
        <TableOfContents
          articleRef={articleRef}
          contentKey={page.id + page.updated_at}
        />
      </aside>
    </div>
  );
}

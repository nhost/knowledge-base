import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import {
  ScopeBadge,
  StatusBadge,
  VisibilityBadge,
} from '@/components/AccessBadges';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button';
import { useSite } from '@/lib/site';
import { EditorTabs } from './EditorTabs';

export function EditorHome() {
  const { categories, error, scopeNames } = useSite();
  const pageCount = categories.reduce((n, c) => n + c.pages.length, 0);
  const drafts = categories.reduce(
    (n, c) => n + c.pages.filter((page) => page.status === 'draft').length,
    0,
  );

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Editor</h1>
          <p className="mt-2 text-muted-foreground">
            {pageCount} pages, {drafts} {drafts === 1 ? 'draft' : 'drafts'}
          </p>
        </div>
        <ButtonLink to="/editor/new">
          <Plus aria-hidden />
          New page
        </ButtonLink>
      </div>
      <EditorTabs />
      {error ? <Alert tone="error">{error}</Alert> : null}

      <div className="space-y-8">
        {categories.map((category) => (
          <section key={category.id} aria-labelledby={`cat-${category.id}`}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id={`cat-${category.id}`} className="font-semibold">
                {category.title}
              </h2>
              <Link
                to={`/editor/new?category=${category.id}`}
                className="text-sm text-primary hover:underline"
              >
                Add page
              </Link>
            </div>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Title</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium">Audience</th>
                    <th className="px-4 py-2 font-medium">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {category.pages.map((page) => (
                    <tr key={page.id} className="border-t hover:bg-accent/30">
                      <td className="px-4 py-2.5">
                        <Link
                          to={`/editor/pages/${page.id}`}
                          className="font-medium hover:text-primary"
                        >
                          {page.title}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          /{category.slug}/{page.slug}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={page.status} />
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <VisibilityBadge visibility={page.visibility} />
                          {page.scope_id ? (
                            <ScopeBadge
                              name={
                                scopeNames.get(page.scope_id) ?? page.scope_id
                              }
                            />
                          ) : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
                        {new Date(page.updated_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                  {category.pages.length === 0 ? (
                    <tr className="border-t">
                      <td
                        colSpan={4}
                        className="px-4 py-4 text-center text-muted-foreground"
                      >
                        No pages yet
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

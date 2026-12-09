import { KeyRound, Lock, Plus } from 'lucide-react';
import { NavLink } from 'react-router';
import type { NavCategory } from '@/graphql/types';
import { useKb } from '@/lib/kb';
import { categoryPath, pagePath, useSite } from '@/lib/site';
import { cn } from '@/lib/utils';

function RestrictionIcon({
  visibility,
  scopeId,
}: Pick<NavCategory, 'visibility'> & { scopeId: string | null }) {
  if (scopeId) {
    return (
      <KeyRound
        className="size-3 shrink-0 text-violet-500"
        aria-label="Limited access"
      />
    );
  }
  if (visibility === 'internal') {
    return (
      <Lock className="size-3 shrink-0 text-amber-500" aria-label="Internal" />
    );
  }
  return null;
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { categories, loading, error } = useSite();
  const { viewer } = useKb();
  const isEditor = viewer.access?.appRole === 'editor';

  if (loading && categories.length === 0) {
    return (
      <div className="space-y-3 p-6" aria-busy="true">
        {['a', 'b', 'c', 'd', 'e'].map((key) => (
          <div key={key} className="h-4 animate-pulse rounded bg-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <p role="alert" className="p-6 text-sm text-destructive">
        Could not load the contents: {error}
      </p>
    );
  }

  return (
    <nav aria-label="Contents" className="space-y-6 px-4 py-6 text-sm">
      {categories.length === 0 ? (
        <p className="px-2 text-muted-foreground">Nothing to show yet.</p>
      ) : null}
      {categories.map((category) => (
        <div key={category.id}>
          <NavLink
            to={categoryPath(category.slug)}
            end
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-1.5 px-2 pb-1.5 text-xs font-semibold uppercase tracking-wider',
                isActive
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )
            }
          >
            <span className="truncate">{category.title}</span>
            <RestrictionIcon
              visibility={category.visibility}
              scopeId={category.scope_id}
            />
          </NavLink>
          <ul className="space-y-0.5 border-l border-border ml-2">
            {category.pages.map((page) => (
              <li key={page.id}>
                <NavLink
                  to={pagePath(category.slug, page.slug)}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      '-ml-px flex items-center gap-2 border-l py-1.5 pl-3 pr-2 transition-colors',
                      isActive
                        ? 'border-primary font-medium text-primary'
                        : 'border-transparent text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                    )
                  }
                >
                  <span className="min-w-0 flex-1 truncate">{page.title}</span>
                  {page.status === 'draft' ? (
                    <span className="rounded bg-amber-500/15 px-1.5 text-[0.65rem] font-medium uppercase text-amber-700 dark:text-amber-300">
                      Draft
                    </span>
                  ) : null}
                  <RestrictionIcon
                    visibility={page.visibility}
                    scopeId={page.scope_id}
                  />
                </NavLink>
              </li>
            ))}
            {category.pages.length === 0 ? (
              <li className="py-1.5 pl-3 text-xs text-muted-foreground">
                No pages yet
              </li>
            ) : null}
          </ul>
        </div>
      ))}
      {isEditor ? (
        <NavLink
          to="/editor/new"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          <Plus className="size-4" aria-hidden />
          New page
        </NavLink>
      ) : null}
    </nav>
  );
}

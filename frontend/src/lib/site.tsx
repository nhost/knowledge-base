import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { MyScopes, Scopes, SiteNav } from '@/graphql/operations';
import type { NavCategory, NavPage, Scope } from '@/graphql/types';
import { useKb, useOperation } from './kb';

export interface Site {
  categories: NavCategory[];
  loading: boolean;
  error: string | null;
  reload: () => void;
  scopes: readonly Scope[];
  scopeNames: ReadonlyMap<string, string>;
  myScopeIds: readonly string[];
}

export const SiteContext = createContext<Site | null>(null);

export function useSite(): Site {
  const site = useContext(SiteContext);
  if (!site) {
    throw new Error('useSite must be used inside a SiteProvider.');
  }
  return site;
}

export function SiteProvider({ children }: { children: ReactNode }) {
  const { viewer } = useKb();
  const access = viewer.access;
  const nav = useOperation(SiteNav);
  const scopes = useOperation(Scopes, undefined, { skip: !access });
  const mine = useOperation(
    MyScopes,
    { userId: access?.userId ?? '' },
    { skip: !access },
  );

  const site = useMemo<Site>(
    () => ({
      categories: nav.data?.categories ?? [],
      loading: nav.loading,
      error: nav.error,
      reload: nav.reload,
      scopes: scopes.data?.scopes ?? [],
      scopeNames: new Map(
        (scopes.data?.scopes ?? []).map((scope) => [scope.id, scope.name]),
      ),
      myScopeIds: (mine.data?.userScopes ?? []).map((row) => row.scope_id),
    }),
    [nav.data, nav.loading, nav.error, nav.reload, scopes.data, mine.data],
  );

  return <SiteContext.Provider value={site}>{children}</SiteContext.Provider>;
}

export function pagePath(categorySlug: string, pageSlug: string): string {
  return `/docs/${categorySlug}/${pageSlug}`;
}

export function categoryPath(categorySlug: string): string {
  return `/docs/${categorySlug}`;
}

export interface OrderedPage {
  category: NavCategory;
  page: NavPage;
}

export function orderedPages(categories: NavCategory[]): OrderedPage[] {
  return categories.flatMap((category) =>
    category.pages.map((page) => ({ category, page })),
  );
}

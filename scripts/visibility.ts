import type { KbAppRole } from '@knowledge-base/shared/kb-runtime';

// The read rules the metadata's permissions implement, used as the oracle that
// check-permissions compares Hasura's answers with.

export type Persona = 'public' | KbAppRole;

export interface Restricted {
  visibility: string;
  scope_id: string | null;
}

export interface PageRow extends Restricted {
  status: string;
}

const READER_VISIBILITY = new Set(['public', 'external']);

function scopeAllows(row: Restricted, scopes: ReadonlySet<string>): boolean {
  return row.scope_id === null || scopes.has(row.scope_id);
}

export function canReadCategory(
  persona: Persona,
  category: Restricted,
  scopes: ReadonlySet<string>,
): boolean {
  switch (persona) {
    case 'editor':
    case 'staff':
      return true;
    case 'reader':
      return (
        READER_VISIBILITY.has(category.visibility) &&
        scopeAllows(category, scopes)
      );
    case 'public':
      return category.visibility === 'public' && category.scope_id === null;
  }
}

export function canReadPage(
  persona: Persona,
  page: PageRow,
  scopes: ReadonlySet<string>,
): boolean {
  if (persona === 'editor') {
    return true;
  }
  return page.status === 'published' && canReadCategory(persona, page, scopes);
}

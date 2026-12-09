import { describe, expect, it } from 'vitest';
import { canReadCategory, canReadPage, type Persona } from './visibility.ts';

const NONE = new Set<string>();
const PRO = new Set(['pro']);

const page = (
  visibility: string,
  status = 'published',
  scope_id: string | null = null,
) => ({ visibility, status, scope_id });

function readers(
  row: ReturnType<typeof page>,
  scopes: ReadonlySet<string>,
): Persona[] {
  return (['public', 'reader', 'staff', 'editor'] as const).filter((p) =>
    canReadPage(p, row, scopes),
  );
}

describe('canReadPage', () => {
  it('follows the visibility levels for published pages', () => {
    expect(readers(page('public'), NONE)).toEqual([
      'public',
      'reader',
      'staff',
      'editor',
    ]);
    expect(readers(page('external'), NONE)).toEqual([
      'reader',
      'staff',
      'editor',
    ]);
    expect(readers(page('internal'), NONE)).toEqual(['staff', 'editor']);
  });

  it('shows drafts to editors only', () => {
    expect(readers(page('public', 'draft'), PRO)).toEqual(['editor']);
  });

  it('limits scoped pages to readers granted the scope', () => {
    const scoped = page('external', 'published', 'pro');

    expect(readers(scoped, NONE)).toEqual(['staff', 'editor']);
    expect(readers(scoped, PRO)).toEqual(['reader', 'staff', 'editor']);
    expect(readers(page('public', 'published', 'pro'), PRO)).not.toContain(
      'public',
    );
  });
});

describe('canReadCategory', () => {
  it('applies visibility and scope without a status', () => {
    const scoped = { visibility: 'external', scope_id: 'pro' };

    expect(canReadCategory('reader', scoped, NONE)).toBe(false);
    expect(canReadCategory('reader', scoped, PRO)).toBe(true);
    expect(
      canReadCategory(
        'staff',
        { visibility: 'internal', scope_id: null },
        NONE,
      ),
    ).toBe(true);
    expect(
      canReadCategory('public', { visibility: 'public', scope_id: null }, NONE),
    ).toBe(true);
    expect(
      canReadCategory(
        'public',
        { visibility: 'external', scope_id: null },
        NONE,
      ),
    ).toBe(false);
  });
});

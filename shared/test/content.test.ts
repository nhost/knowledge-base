import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  type ContentBundle,
  ContentBundleSchema,
  contentToSql,
  parseContentBundle,
} from '../src/content.ts';
import { ContentKindSchema } from '../src/schemas.ts';

const bundle: ContentBundle = {
  contractVersion: 1,
  id: 'tiny',
  title: 'Tiny',
  categories: [
    {
      slug: 'guides',
      title: "Owner's guides",
      visibility: 'external',
      pages: [
        {
          slug: 'start',
          title: 'Start',
          kind: 'overview',
          visibility: 'internal',
          scopeId: 'pro',
          bodyMd: "It's here.",
          sources: [
            {
              kind: 'host_table',
              ref: 'public.things',
              detail: { z: 1, a: { y: 2, b: 3 } },
              fingerprint: 'sha256:abc',
              generatedAt: '2026-12-08T10:00:00.000Z',
              generatorVersion: '0.1.0',
            },
            { kind: 'manual', ref: 'notes' },
          ],
        },
      ],
    },
  ],
};

describe('contentToSql', () => {
  it('renders upserts and source replacement deterministically', () => {
    expect(contentToSql(bundle)).toMatchInlineSnapshot(`
      "-- Content bundle tiny, contract version 1

      INSERT INTO kb.categories (slug, title, description, position, visibility, scope_id)
      VALUES ('guides', 'Owner''s guides', NULL, 0, 'external', NULL)
      ON CONFLICT (slug) DO UPDATE SET
        title = EXCLUDED.title,
        description = EXCLUDED.description,
        position = EXCLUDED.position,
        visibility = EXCLUDED.visibility,
        scope_id = EXCLUDED.scope_id;

      INSERT INTO kb.pages (category_id, slug, title, summary, body_md, visibility, scope_id, status, position)
      SELECT c.id, 'start', 'Start', NULL, 'It''s here.', 'internal', 'pro', 'published', 0
      FROM kb.categories AS c
      WHERE c.slug = 'guides'
      ON CONFLICT (category_id, slug) DO UPDATE SET
        title = EXCLUDED.title,
        summary = EXCLUDED.summary,
        body_md = EXCLUDED.body_md,
        visibility = EXCLUDED.visibility,
        scope_id = EXCLUDED.scope_id,
        status = EXCLUDED.status,
        position = EXCLUDED.position;

      DELETE FROM kb.page_sources AS s
      USING kb.pages AS p, kb.categories AS c
      WHERE s.page_id = p.id AND p.category_id = c.id AND c.slug = 'guides' AND p.slug = 'start';

      INSERT INTO kb.page_sources (page_id, kind, ref, detail, fingerprint, generated_at, generator_version)
      SELECT p.id, 'host_table', 'public.things', '{"a":{"b":3,"y":2},"z":1}'::jsonb, 'sha256:abc', '2026-12-08T10:00:00.000Z'::timestamptz, '0.1.0'
      FROM kb.pages AS p
      JOIN kb.categories AS c ON c.id = p.category_id
      WHERE c.slug = 'guides' AND p.slug = 'start';

      INSERT INTO kb.page_sources (page_id, kind, ref, detail, fingerprint, generated_at, generator_version)
      SELECT p.id, 'manual', 'notes', '{}'::jsonb, NULL, NULL, NULL
      FROM kb.pages AS p
      JOIN kb.categories AS c ON c.id = p.category_id
      WHERE c.slug = 'guides' AND p.slug = 'start';
      "
    `);
  });

  it('returns the same SQL for the same bundle', () => {
    expect(contentToSql(structuredClone(bundle))).toBe(contentToSql(bundle));
  });

  it('wraps the statements in a transaction on request', () => {
    const sql = contentToSql(bundle, { transaction: true });

    expect(sql.startsWith('BEGIN;\n')).toBe(true);
    expect(sql.endsWith('COMMIT;\n')).toBe(true);
  });

  it('rejects NUL characters, which Postgres text cannot hold', () => {
    const bad = structuredClone(bundle);
    const page = bad.categories[0]?.pages[0];
    if (page) {
      page.bodyMd = 'a\u0000b';
    }

    expect(() => contentToSql(bad)).toThrow(/NUL/);
  });
});

describe('ContentBundleSchema', () => {
  it('rejects a page less restricted than its category', () => {
    const bad = structuredClone(bundle);
    const page = bad.categories[0]?.pages[0];
    if (page) {
      page.visibility = 'public';
    }

    const result = ContentBundleSchema.safeParse(bad);
    expect(result.error?.issues[0]?.message).toMatch(
      /start is public but its category is external/,
    );
  });

  it('rejects duplicate slugs', () => {
    const bad = structuredClone(bundle);
    const category = bad.categories[0];
    if (category) {
      bad.categories.push(category);
    }

    expect(ContentBundleSchema.safeParse(bad).success).toBe(false);
  });

  it('requires every page to record a source', () => {
    const bad = structuredClone(bundle);
    const page = bad.categories[0]?.pages[0];
    if (page) {
      page.sources = [];
    }

    expect(ContentBundleSchema.safeParse(bad).success).toBe(false);
  });

  it('parses the sample bundle', () => {
    const samples = parseContentBundle(
      JSON.parse(
        readFileSync(
          new URL('../../samples/bundle.json', import.meta.url),
          'utf8',
        ),
      ),
    );
    const kinds = new Set(
      samples.categories.flatMap((c) => c.pages.map((p) => p.kind)),
    );

    expect(samples.categories.map((c) => c.slug)).toEqual([
      'getting-started',
      'guides',
      'operations',
    ]);
    expect([...kinds].sort()).toEqual([...ContentKindSchema.options].sort());
    expect(contentToSql(samples)).toContain("'restoring-a-page'");
  });
});

import { z } from 'zod';
import {
  ContentKindSchema,
  SourceKindSchema,
  type Visibility,
  VisibilitySchema,
} from './schemas.ts';

const Slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase words joined by hyphens');

const VISIBILITY_RANK: Record<Visibility, number> = {
  public: 0,
  external: 1,
  internal: 2,
};

export const ContentSourceSchema = z.object({
  kind: SourceKindSchema,
  ref: z.string().min(1),
  detail: z.record(z.string(), z.unknown()).optional(),
  fingerprint: z.string().min(1).optional(),
  generatedAt: z.iso.datetime({ offset: true }).optional(),
  generatorVersion: z.string().min(1).optional(),
});
export type ContentSource = z.infer<typeof ContentSourceSchema>;

export const ContentPageSchema = z.object({
  slug: Slug,
  title: z.string().min(1),
  summary: z.string().optional(),
  kind: ContentKindSchema,
  visibility: VisibilitySchema,
  scopeId: z.string().min(1).optional(),
  status: z.enum(['draft', 'published']).optional(),
  bodyMd: z.string(),
  sources: z.array(ContentSourceSchema).min(1),
});
export type ContentPage = z.infer<typeof ContentPageSchema>;

export const ContentCategorySchema = z.object({
  slug: Slug,
  title: z.string().min(1),
  description: z.string().optional(),
  visibility: VisibilitySchema,
  scopeId: z.string().min(1).optional(),
  pages: z.array(ContentPageSchema),
});
export type ContentCategory = z.infer<typeof ContentCategorySchema>;

export const ContentBundleSchema = z
  .object({
    contractVersion: z.number().int().min(1),
    id: Slug,
    title: z.string().min(1),
    categories: z.array(ContentCategorySchema).min(1),
  })
  .superRefine((bundle, ctx) => {
    const categorySlugs = new Set<string>();
    bundle.categories.forEach((category, c) => {
      if (categorySlugs.has(category.slug)) {
        ctx.addIssue({
          code: 'custom',
          path: ['categories', c, 'slug'],
          message: `duplicate category slug ${category.slug}`,
        });
      }
      categorySlugs.add(category.slug);

      const pageSlugs = new Set<string>();
      category.pages.forEach((page, p) => {
        if (pageSlugs.has(page.slug)) {
          ctx.addIssue({
            code: 'custom',
            path: ['categories', c, 'pages', p, 'slug'],
            message: `duplicate page slug ${page.slug} in ${category.slug}`,
          });
        }
        pageSlugs.add(page.slug);

        if (
          VISIBILITY_RANK[page.visibility] <
          VISIBILITY_RANK[category.visibility]
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['categories', c, 'pages', p, 'visibility'],
            message: `page ${page.slug} is ${page.visibility} but its category is ${category.visibility}`,
          });
        }
      });
    });
  });
export type ContentBundle = z.infer<typeof ContentBundleSchema>;

export function parseContentBundle(value: unknown): ContentBundle {
  return ContentBundleSchema.parse(value);
}

function literal(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  if (value.includes('\u0000')) {
    throw new Error('content cannot contain NUL characters');
  }
  return `'${value.replaceAll("'", "''")}'`;
}

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.fromEntries(
        Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
      );
    }
    return v;
  });
}

export interface ContentToSqlOptions {
  transaction?: boolean;
}

// Upserts categories by slug and pages by (category, slug), and replaces the
// sources of every page in the bundle. Rows outside the bundle are kept.
// The output depends only on the bundle, so it can be golden-tested.
export function contentToSql(
  input: ContentBundle,
  options: ContentToSqlOptions = {},
): string {
  const bundle = ContentBundleSchema.parse(input);
  const statements: string[] = [];

  bundle.categories.forEach((category, c) => {
    statements.push(
      [
        'INSERT INTO kb.categories (slug, title, description, position, visibility, scope_id)',
        `VALUES (${literal(category.slug)}, ${literal(category.title)}, ${literal(category.description)}, ${c}, ${literal(category.visibility)}, ${literal(category.scopeId)})`,
        'ON CONFLICT (slug) DO UPDATE SET',
        '  title = EXCLUDED.title,',
        '  description = EXCLUDED.description,',
        '  position = EXCLUDED.position,',
        '  visibility = EXCLUDED.visibility,',
        '  scope_id = EXCLUDED.scope_id;',
      ].join('\n'),
    );

    category.pages.forEach((page, p) => {
      const where = `c.slug = ${literal(category.slug)} AND p.slug = ${literal(page.slug)}`;

      statements.push(
        [
          'INSERT INTO kb.pages (category_id, slug, title, summary, body_md, visibility, scope_id, status, position)',
          `SELECT c.id, ${literal(page.slug)}, ${literal(page.title)}, ${literal(page.summary)}, ${literal(page.bodyMd)}, ${literal(page.visibility)}, ${literal(page.scopeId)}, ${literal(page.status ?? 'published')}, ${p}`,
          'FROM kb.categories AS c',
          `WHERE c.slug = ${literal(category.slug)}`,
          'ON CONFLICT (category_id, slug) DO UPDATE SET',
          '  title = EXCLUDED.title,',
          '  summary = EXCLUDED.summary,',
          '  body_md = EXCLUDED.body_md,',
          '  visibility = EXCLUDED.visibility,',
          '  scope_id = EXCLUDED.scope_id,',
          '  status = EXCLUDED.status,',
          '  position = EXCLUDED.position;',
        ].join('\n'),
      );

      statements.push(
        [
          'DELETE FROM kb.page_sources AS s',
          'USING kb.pages AS p, kb.categories AS c',
          `WHERE s.page_id = p.id AND p.category_id = c.id AND ${where};`,
        ].join('\n'),
      );

      for (const source of page.sources) {
        const generatedAt = source.generatedAt
          ? `${literal(source.generatedAt)}::timestamptz`
          : 'NULL';
        statements.push(
          [
            'INSERT INTO kb.page_sources (page_id, kind, ref, detail, fingerprint, generated_at, generator_version)',
            `SELECT p.id, ${literal(source.kind)}, ${literal(source.ref)}, ${literal(stableJson(source.detail ?? {}))}::jsonb, ${literal(source.fingerprint)}, ${generatedAt}, ${literal(source.generatorVersion)}`,
            'FROM kb.pages AS p',
            'JOIN kb.categories AS c ON c.id = p.category_id',
            `WHERE ${where};`,
          ].join('\n'),
        );
      }
    });
  });

  const header = `-- Content bundle ${bundle.id}, contract version ${bundle.contractVersion}`;
  const body = [header, ...statements].join('\n\n');

  return options.transaction ? `BEGIN;\n\n${body}\n\nCOMMIT;\n` : `${body}\n`;
}

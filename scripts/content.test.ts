import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ContentBundleSchema,
  contentToSql,
} from '@knowledge-base/shared/content';
import { ContentKindSchema } from '@knowledge-base/shared/schemas';
import { describe, expect, it } from 'vitest';
import {
  type ContentSource,
  compileContent,
  compileContentDir,
  contentDir,
  parsePage,
  SAMPLES,
} from './content.ts';

const INDEX = `
contractVersion: 1
id: sample
title: Sample
categories:
  - slug: guides
    title: Guides
    visibility: external
    pages: [first, second]
`;

const FIRST = `---
title: First
kind: overview
visibility: external
scopeId: pro
sources:
  - kind: manual
    ref: https://example.com/guides
---

Body of the first page.
`;

const SECOND = `---
title: Second
summary: A draft.
kind: runbook
visibility: internal
status: draft
sources:
  - kind: runbook
    ref: sample/second
---
1. Step one.
`;

function source(pages: Record<string, string>, index = INDEX): ContentSource {
  return { index, pages: new Map(Object.entries(pages)) };
}

describe('parsePage', () => {
  it('splits front matter from the body', () => {
    expect(parsePage('first.md', FIRST)).toEqual({
      data: {
        title: 'First',
        kind: 'overview',
        visibility: 'external',
        scopeId: 'pro',
        sources: [{ kind: 'manual', ref: 'https://example.com/guides' }],
      },
      body: 'Body of the first page.\n',
    });
  });

  it('rejects a missing front matter, unknown keys and a level-1 heading', () => {
    expect(() => parsePage('a.md', 'No front matter')).toThrow(
      'missing front matter',
    );
    expect(() => parsePage('a.md', '---\ntitle: A\nslug: a\n---\n')).toThrow(
      'unknown front matter keys slug',
    );
    expect(() => parsePage('a.md', '---\ntitle: A\n---\n# A\n')).toThrow(
      'level-1 heading',
    );
  });
});

describe('compileContent', () => {
  it('builds a bundle in index order that contentToSql loads', () => {
    const bundle = compileContent(
      source({ 'guides/second': SECOND, 'guides/first': FIRST }),
    );

    expect(bundle.categories[0]?.pages.map((p) => p.slug)).toEqual([
      'first',
      'second',
    ]);
    expect(bundle.categories[0]?.pages[1]).toMatchObject({
      slug: 'second',
      summary: 'A draft.',
      status: 'draft',
      bodyMd: '1. Step one.\n',
    });
    expect(ContentBundleSchema.parse(bundle)).toEqual(bundle);
    expect(contentToSql(bundle)).toContain("'Body of the first page.\n'");
  });

  it('fails on pages missing from the folder or from the index', () => {
    expect(() => compileContent(source({ 'guides/first': FIRST }))).toThrow(
      'guides/second.md is missing',
    );
    expect(() =>
      compileContent(
        source({
          'guides/first': FIRST,
          'guides/second': SECOND,
          'guides/third': SECOND,
        }),
      ),
    ).toThrow('Pages not listed in index.yaml: guides/third');
  });

  it('applies the bundle rules, such as a page never less restricted than its category', () => {
    const publicPage = FIRST.replace(
      'visibility: external',
      'visibility: public',
    );

    expect(() =>
      compileContent(
        source({ 'guides/first': publicPage, 'guides/second': SECOND }),
      ),
    ).toThrow('page first is public but its category is external');
  });
});

describe('contentDir', () => {
  it('defaults to the samples and resolves a folder from the working directory', () => {
    expect(contentDir(undefined)).toEqual(SAMPLES);
    expect(contentDir('content/team').href).toBe(
      `${pathToFileURL(resolve('content/team')).href}/`,
    );
    expect(contentDir('/tmp/pages/').href).toBe('file:///tmp/pages/');
  });
});

describe('samples', () => {
  const bundle = compileContentDir(SAMPLES);
  const pages = bundle.categories.flatMap((c) => c.pages);

  it('matches the committed bundle.json', () => {
    const committed: unknown = JSON.parse(
      readFileSync(new URL('bundle.json', SAMPLES), 'utf8'),
    );

    expect(committed).toEqual(bundle);
  });

  it('covers every kind and visibility, with a scoped page and a draft', () => {
    expect(bundle.categories.map((c) => c.slug)).toEqual([
      'getting-started',
      'guides',
      'operations',
    ]);
    expect(new Set(pages.map((p) => p.kind))).toEqual(
      new Set(ContentKindSchema.options),
    );
    expect(new Set(pages.map((p) => p.visibility))).toEqual(
      new Set(['public', 'external', 'internal']),
    );
    expect(new Set(bundle.categories.map((c) => c.visibility))).toEqual(
      new Set(['public', 'external', 'internal']),
    );
    expect(pages.filter((p) => p.scopeId === 'pro')).toHaveLength(1);
    expect(pages.filter((p) => p.status === 'draft')).toHaveLength(1);
    expect(bundle.categories.every((c) => c.pages.length > 0)).toBe(true);
  });

  it('produces the same SQL every time', () => {
    expect(contentToSql(bundle)).toBe(contentToSql(compileContentDir(SAMPLES)));
  });
});

import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  type ContentBundle,
  ContentBundleSchema,
} from '@knowledge-base/shared/content';
import { parse } from 'yaml';

export const SAMPLES = new URL('../samples/', import.meta.url);

const FRONT_MATTER = /^---\n([\s\S]*?)\n---\n?/;

const PAGE_KEYS = new Set([
  'title',
  'summary',
  'kind',
  'visibility',
  'scopeId',
  'status',
  'sources',
]);

export interface ContentSource {
  index: string;
  // Markdown files by `<category slug>/<page slug>`.
  pages: Map<string, string>;
}

interface IndexCategory {
  slug?: unknown;
  pages?: unknown;
  [key: string]: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parsePage(
  name: string,
  text: string,
): { data: Record<string, unknown>; body: string } {
  const match = FRONT_MATTER.exec(text);
  if (!match) {
    throw new Error(`${name}: missing front matter`);
  }

  const data: unknown = parse(match[1] ?? '');
  if (!isRecord(data)) {
    throw new Error(`${name}: front matter must be a mapping`);
  }

  const unknownKeys = Object.keys(data).filter((key) => !PAGE_KEYS.has(key));
  if (unknownKeys.length > 0) {
    throw new Error(
      `${name}: unknown front matter keys ${unknownKeys.join(', ')}`,
    );
  }

  const body = text.slice(match[0].length).replace(/^\n+/, '');
  if (/^# /.test(body)) {
    throw new Error(
      `${name}: the body starts with a level-1 heading; the title comes from front matter`,
    );
  }

  return { data, body };
}

export function compileContent(source: ContentSource): ContentBundle {
  const index: unknown = parse(source.index);
  if (!isRecord(index) || !Array.isArray(index['categories'])) {
    throw new Error('index.yaml: expected a mapping with categories');
  }

  const unused = new Set(source.pages.keys());
  const categories = (index['categories'] as IndexCategory[]).map(
    (category) => {
      const { pages, ...rest } = category;
      if (typeof category.slug !== 'string' || !Array.isArray(pages)) {
        throw new Error(
          `index.yaml: category ${String(category.slug)} needs a slug and a pages list`,
        );
      }

      return {
        ...rest,
        pages: pages.map((slug: unknown) => {
          const name = `${category.slug}/${String(slug)}`;
          const text = source.pages.get(name);
          if (text === undefined) {
            throw new Error(
              `index.yaml lists ${name}, but ${name}.md is missing`,
            );
          }
          unused.delete(name);

          const { data, body } = parsePage(`${name}.md`, text);
          return { slug, ...data, bodyMd: body };
        }),
      };
    },
  );

  if (unused.size > 0) {
    throw new Error(
      `Pages not listed in index.yaml: ${[...unused].sort().join(', ')}`,
    );
  }

  return ContentBundleSchema.parse({ ...index, categories });
}

export function readContentSource(dir: URL): ContentSource {
  const pages = new Map<string, string>();

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    const categoryDir = new URL(`${entry.name}/`, dir);
    for (const file of readdirSync(categoryDir)) {
      if (file.endsWith('.md')) {
        pages.set(
          `${entry.name}/${file.slice(0, -3)}`,
          readFileSync(new URL(file, categoryDir), 'utf8'),
        );
      }
    }
  }

  return { index: readFileSync(new URL('index.yaml', dir), 'utf8'), pages };
}

export function compileContentDir(dir: URL): ContentBundle {
  return compileContent(readContentSource(dir));
}

// The content folder a script was given, relative to the working directory;
// the samples without one.
export function contentDir(path: string | undefined): URL {
  if (!path) {
    return SAMPLES;
  }
  const url = pathToFileURL(resolve(path));
  return url.href.endsWith('/') ? url : new URL(`${url.href}/`);
}

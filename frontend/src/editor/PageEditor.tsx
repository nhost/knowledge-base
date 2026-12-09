import { ArrowLeft, ExternalLink, Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router';
import {
  StatusBadge,
  VISIBILITY_HINTS,
  VISIBILITY_LABELS,
} from '@/components/AccessBadges';
import { Markdown } from '@/components/Markdown';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/fields';
import {
  CreatePage,
  DeletePage,
  EditorPage,
  UpdatePage,
} from '@/graphql/operations';
import {
  type EditorPageRow,
  type PageInput,
  type PageStatus,
  VISIBILITIES,
  type Visibility,
} from '@/graphql/types';
import { errorMessage } from '@/lib/errors';
import { useKb, useOperation } from '@/lib/kb';
import { pagePath, useSite } from '@/lib/site';
import { SLUG_PATTERN, slugify } from '@/lib/slug';
import { cn } from '@/lib/utils';

type View = 'write' | 'preview' | 'split';

export interface PageDraft {
  categoryId: string;
  title: string;
  slug: string;
  summary: string;
  body: string;
  visibility: Visibility;
  scopeId: string;
  position: string;
}

function draftOf(row: EditorPageRow): PageDraft {
  return {
    categoryId: row.category_id,
    title: row.title,
    slug: row.slug,
    summary: row.summary ?? '',
    body: row.body_md,
    visibility: row.visibility,
    scopeId: row.scope_id ?? '',
    position: String(row.position),
  };
}

export function inputOf(draft: PageDraft, status: PageStatus): PageInput {
  return {
    category_id: draft.categoryId,
    slug: draft.slug.trim(),
    title: draft.title.trim(),
    summary: draft.summary.trim() || null,
    body_md: draft.body,
    visibility: draft.visibility,
    scope_id: draft.scopeId || null,
    status,
    position: Number.parseInt(draft.position, 10) || 0,
  };
}

export function problemsOf(draft: PageDraft): string[] {
  const problems: string[] = [];
  if (!draft.title.trim()) {
    problems.push('Give the page a title.');
  }
  if (!SLUG_PATTERN.test(draft.slug.trim())) {
    problems.push(
      'The URL name may use lowercase letters, digits and single dashes.',
    );
  }
  if (!draft.categoryId) {
    problems.push('Pick a category.');
  }
  return problems;
}

export function PageEditor() {
  const { id } = useParams();
  const existing = useOperation(EditorPage, { id: id ?? '' }, { skip: !id });

  if (id && existing.error) {
    return (
      <div className="mx-auto max-w-3xl">
        <Alert tone="error" title="Could not load the page">
          {existing.error}
        </Alert>
      </div>
    );
  }
  if (id && !existing.data) {
    return null;
  }
  if (id && !existing.data?.pages_by_pk) {
    return (
      <div className="mx-auto max-w-3xl">
        <Alert tone="error" title="Page not found">
          It may have been deleted.
        </Alert>
      </div>
    );
  }
  return (
    <PageForm
      key={id ?? 'new'}
      row={existing.data?.pages_by_pk ?? null}
      onSaved={existing.reload}
    />
  );
}

function PageForm({
  row,
  onSaved,
}: {
  row: EditorPageRow | null;
  onSaved: () => void;
}) {
  const { request } = useKb();
  const site = useSite();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [draft, setDraft] = useState<PageDraft>(() =>
    row
      ? draftOf(row)
      : {
          categoryId: params.get('category') ?? '',
          title: '',
          slug: '',
          summary: '',
          body: '',
          visibility: 'internal',
          scopeId: '',
          position: '0',
        },
  );
  const [slugTouched, setSlugTouched] = useState(Boolean(row));
  const [view, setView] = useState<View>('write');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(
    (location.state as { notice?: string } | null)?.notice ?? null,
  );

  useEffect(() => {
    if (!draft.categoryId && site.categories[0]) {
      setDraft((d) => ({ ...d, categoryId: site.categories[0]?.id ?? '' }));
    }
  }, [draft.categoryId, site.categories]);

  const update = <K extends keyof PageDraft>(key: K, value: PageDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setNotice(null);
  };

  const status = row?.status ?? 'draft';
  const categorySlug = site.categories.find(
    (category) => category.id === draft.categoryId,
  )?.slug;
  const grants =
    row?.scope_id && row.scope_id === draft.scopeId
      ? row.scope_grants.length
      : null;

  const save = async (nextStatus: PageStatus) => {
    const found = problemsOf(draft);
    setProblems(found);
    if (found.length > 0) {
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    const input = inputOf(draft, nextStatus);
    const done = nextStatus === 'published' ? 'Published.' : 'Saved as draft.';
    try {
      if (row) {
        await request(UpdatePage, { id: row.id, set: input });
        site.reload();
        onSaved();
        setNotice(done);
      } else {
        const created = await request(CreatePage, { object: input });
        const newId = created.insert_pages_one?.id;
        if (!newId) {
          throw new Error('The page was not created.');
        }
        site.reload();
        navigate(`/editor/pages/${newId}`, {
          replace: true,
          state: { notice: done },
        });
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (
      !row ||
      !window.confirm(`Delete “${row.title}”? This cannot be undone.`)
    ) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await request(DeletePage, { id: row.id });
      site.reload();
      navigate('/editor', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save(status);
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-6xl" noValidate>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <Link
            to="/editor"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            All pages
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">
              {row ? 'Edit page' : 'New page'}
            </h1>
            {row ? <StatusBadge status={row.status} /> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {row && row.status === 'published' && categorySlug ? (
            <Link
              to={pagePath(categorySlug, row.slug)}
              className="inline-flex items-center gap-1 px-2 text-sm text-muted-foreground hover:text-foreground"
            >
              View
              <ExternalLink className="size-3.5" aria-hidden />
            </Link>
          ) : null}
          {status === 'published' ? (
            <>
              <Button
                variant="outline"
                disabled={saving}
                onClick={() => save('draft')}
              >
                Unpublish
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Update'}
              </Button>
            </>
          ) : (
            <>
              <Button type="submit" variant="outline" disabled={saving}>
                {saving ? 'Saving…' : 'Save draft'}
              </Button>
              <Button disabled={saving} onClick={() => save('published')}>
                Publish
              </Button>
            </>
          )}
        </div>
      </div>

      {problems.length > 0 ? (
        <Alert tone="error" title="Check the page" className="mb-6">
          <ul className="list-disc pl-4">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      {error ? (
        <Alert tone="error" title="Could not save" className="mb-6">
          {error}
        </Alert>
      ) : null}
      {notice ? <Alert tone="success" title={notice} className="mb-6" /> : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid min-w-0 gap-5">
          <Field label="Title" htmlFor="title">
            <Input
              id="title"
              value={draft.title}
              onChange={(event) => {
                const title = event.target.value;
                setDraft((d) => ({
                  ...d,
                  title,
                  slug: slugTouched ? d.slug : slugify(title),
                }));
                setNotice(null);
              }}
              className="h-11 text-lg font-semibold"
            />
          </Field>
          <Field label="Summary" htmlFor="summary">
            <Input
              id="summary"
              value={draft.summary}
              onChange={(event) => update('summary', event.target.value)}
              placeholder="One sentence shown under the title and in search"
            />
          </Field>

          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <span id="body-label" className="text-sm font-medium">
                Content
              </span>
              <div
                role="tablist"
                aria-label="Content view"
                className="inline-flex rounded-md border p-0.5 text-xs"
              >
                {(['write', 'preview', 'split'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={view === mode}
                    onClick={() => setView(mode)}
                    className={cn(
                      'cursor-pointer rounded px-2.5 py-1 font-medium capitalize',
                      mode === 'split' && 'hidden xl:block',
                      view === mode
                        ? 'bg-accent text-accent-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
            <div
              className={cn('grid gap-4', view === 'split' && 'xl:grid-cols-2')}
            >
              {view !== 'preview' ? (
                <Textarea
                  aria-labelledby="body-label"
                  value={draft.body}
                  onChange={(event) => update('body', event.target.value)}
                  placeholder="Write in Markdown: ## headings, lists, `code`, tables…"
                  className="min-h-[32rem] resize-y font-mono text-[0.8125rem] leading-relaxed"
                  spellCheck
                />
              ) : null}
              {view !== 'write' ? (
                <div
                  data-testid="preview"
                  className="min-h-[32rem] overflow-auto rounded-md border bg-card px-6 py-5"
                >
                  {draft.body.trim() ? (
                    <Markdown>{draft.body}</Markdown>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Nothing to preview yet.
                    </p>
                  )}
                </div>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              Markdown with tables, task lists and code blocks. HTML is not
              rendered.
            </p>
          </div>
        </div>

        <aside className="grid content-start gap-5 rounded-xl border bg-card p-5">
          <Field label="Category" htmlFor="category">
            <Select
              id="category"
              value={draft.categoryId}
              onChange={(event) => update('categoryId', event.target.value)}
            >
              {site.categories.length === 0 ? (
                <option value="">No categories yet</option>
              ) : null}
              {site.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="URL name"
            htmlFor="slug"
            hint={
              categorySlug
                ? `/docs/${categorySlug}/${draft.slug || '…'}`
                : undefined
            }
          >
            <Input
              id="slug"
              value={draft.slug}
              onChange={(event) => {
                setSlugTouched(true);
                update('slug', event.target.value);
              }}
              className="font-mono text-xs"
            />
          </Field>
          <Field
            label="Visibility"
            htmlFor="visibility"
            hint={VISIBILITY_HINTS[draft.visibility]}
          >
            <Select
              id="visibility"
              value={draft.visibility}
              onChange={(event) =>
                update('visibility', event.target.value as Visibility)
              }
            >
              {VISIBILITIES.map((visibility) => (
                <option key={visibility} value={visibility}>
                  {VISIBILITY_LABELS[visibility]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Limit to"
            htmlFor="scope"
            hint={
              draft.scopeId
                ? grants === null
                  ? 'Only people with this access, plus staff and editors.'
                  : `${grants} ${grants === 1 ? 'person has' : 'people have'} this access, plus staff and editors.`
                : 'Everyone the visibility allows.'
            }
          >
            <Select
              id="scope"
              value={draft.scopeId}
              onChange={(event) => update('scopeId', event.target.value)}
            >
              <option value="">No limit</option>
              {site.scopes.map((scope) => (
                <option key={scope.id} value={scope.id}>
                  {scope.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Position"
            htmlFor="position"
            hint="Lower numbers come first in the category."
          >
            <Input
              id="position"
              type="number"
              value={draft.position}
              onChange={(event) => update('position', event.target.value)}
            />
          </Field>
          {row ? (
            <div className="border-t pt-4">
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={saving}
                onClick={remove}
              >
                <Trash2 aria-hidden />
                Delete page
              </Button>
            </div>
          ) : null}
        </aside>
      </div>
    </form>
  );
}

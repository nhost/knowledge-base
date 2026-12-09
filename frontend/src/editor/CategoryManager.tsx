import { Pencil, Plus, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import {
  ScopeBadge,
  VISIBILITY_LABELS,
  VisibilityBadge,
} from '@/components/AccessBadges';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/fields';
import {
  CreateCategory,
  DeleteCategory,
  EditorCategories,
  UpdateCategory,
} from '@/graphql/operations';
import {
  type CategoryInput,
  type EditorCategory,
  type Scope,
  VISIBILITIES,
  type Visibility,
} from '@/graphql/types';
import { errorMessage } from '@/lib/errors';
import { useKb, useOperation } from '@/lib/kb';
import { useSite } from '@/lib/site';
import { SLUG_PATTERN, slugify } from '@/lib/slug';
import { EditorTabs } from './EditorTabs';

interface CategoryDraft {
  title: string;
  slug: string;
  description: string;
  position: string;
  visibility: Visibility;
  scopeId: string;
}

const EMPTY: CategoryDraft = {
  title: '',
  slug: '',
  description: '',
  position: '0',
  visibility: 'internal',
  scopeId: '',
};

function draftOf(category: EditorCategory): CategoryDraft {
  return {
    title: category.title,
    slug: category.slug,
    description: category.description ?? '',
    position: String(category.position),
    visibility: category.visibility,
    scopeId: category.scope_id ?? '',
  };
}

function inputOf(draft: CategoryDraft): CategoryInput {
  return {
    title: draft.title.trim(),
    slug: draft.slug.trim(),
    description: draft.description.trim() || null,
    position: Number.parseInt(draft.position, 10) || 0,
    visibility: draft.visibility,
    scope_id: draft.scopeId || null,
  };
}

function CategoryForm({
  initial,
  scopes,
  submitLabel,
  onSubmit,
  onCancel,
  idPrefix,
}: {
  initial: CategoryDraft;
  scopes: readonly Scope[];
  submitLabel: string;
  onSubmit: (input: CategoryInput) => Promise<boolean>;
  onCancel?: () => void;
  idPrefix: string;
}) {
  const [draft, setDraft] = useState(initial);
  const [slugTouched, setSlugTouched] = useState(Boolean(initial.slug));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof CategoryDraft>(
    key: K,
    value: CategoryDraft[K],
  ) => setDraft((d) => ({ ...d, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim()) {
      setProblem('Give the category a title.');
      return;
    }
    if (!SLUG_PATTERN.test(draft.slug.trim())) {
      setProblem(
        'The URL name may use lowercase letters, digits and single dashes.',
      );
      return;
    }
    setProblem(null);
    setBusy(true);
    const ok = await onSubmit(inputOf(draft));
    setBusy(false);
    if (ok && !onCancel) {
      setDraft(EMPTY);
      setSlugTouched(false);
    }
  };

  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      {problem ? <Alert tone="error">{problem}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor={id('title')}>
          <Input
            id={id('title')}
            value={draft.title}
            onChange={(event) => {
              const title = event.target.value;
              setDraft((d) => ({
                ...d,
                title,
                slug: slugTouched ? d.slug : slugify(title),
              }));
            }}
          />
        </Field>
        <Field label="URL name" htmlFor={id('slug')}>
          <Input
            id={id('slug')}
            value={draft.slug}
            onChange={(event) => {
              setSlugTouched(true);
              set('slug', event.target.value);
            }}
            className="font-mono text-xs"
          />
        </Field>
      </div>
      <Field label="Description" htmlFor={id('description')}>
        <Textarea
          id={id('description')}
          rows={2}
          value={draft.description}
          onChange={(event) => set('description', event.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Visibility" htmlFor={id('visibility')}>
          <Select
            id={id('visibility')}
            value={draft.visibility}
            onChange={(event) =>
              set('visibility', event.target.value as Visibility)
            }
          >
            {VISIBILITIES.map((visibility) => (
              <option key={visibility} value={visibility}>
                {VISIBILITY_LABELS[visibility]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Limit to" htmlFor={id('scope')}>
          <Select
            id={id('scope')}
            value={draft.scopeId}
            onChange={(event) => set('scopeId', event.target.value)}
          >
            <option value="">No limit</option>
            {scopes.map((scope) => (
              <option key={scope.id} value={scope.id}>
                {scope.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Position" htmlFor={id('position')}>
          <Input
            id={id('position')}
            type="number"
            value={draft.position}
            onChange={(event) => set('position', event.target.value)}
          />
        </Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function CategoryManager() {
  const { request } = useKb();
  const site = useSite();
  const { data, error, reload } = useOperation(EditorCategories);
  const [editing, setEditing] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = () => {
    reload();
    site.reload();
  };

  const run = async (action: () => Promise<unknown>, done: string) => {
    setActionError(null);
    setNotice(null);
    try {
      await action();
      refresh();
      setNotice(done);
      return true;
    } catch (err) {
      setActionError(errorMessage(err));
      return false;
    }
  };

  const remove = (category: EditorCategory) => {
    const pages = category.pages.length;
    const warning =
      pages > 0
        ? `Delete “${category.title}” and its ${pages} ${pages === 1 ? 'page' : 'pages'}? This cannot be undone.`
        : `Delete “${category.title}”?`;
    if (window.confirm(warning)) {
      void run(
        () => request(DeleteCategory, { id: category.id }),
        'Category deleted.',
      );
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-6 text-3xl font-bold tracking-tight">Editor</h1>
      <EditorTabs />
      {error ? <Alert tone="error">{error}</Alert> : null}
      {actionError ? (
        <Alert tone="error" title="Could not save" className="mb-4">
          {actionError}
        </Alert>
      ) : null}
      {notice ? <Alert tone="success" title={notice} className="mb-4" /> : null}

      <ul className="grid gap-3">
        {(data?.categories ?? []).map((category) => (
          <li key={category.id} className="rounded-xl border bg-card p-5">
            {editing === category.id ? (
              <CategoryForm
                idPrefix={`edit-${category.id}`}
                initial={draftOf(category)}
                scopes={site.scopes}
                submitLabel="Save category"
                onCancel={() => setEditing(null)}
                onSubmit={async (input) => {
                  const ok = await run(
                    () =>
                      request(UpdateCategory, { id: category.id, set: input }),
                    'Category saved.',
                  );
                  if (ok) {
                    setEditing(null);
                  }
                  return ok;
                }}
              />
            ) : (
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{category.title}</h2>
                    <VisibilityBadge visibility={category.visibility} />
                    {category.scope_id ? (
                      <ScopeBadge
                        name={
                          site.scopeNames.get(category.scope_id) ??
                          category.scope_id
                        }
                      />
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    /{category.slug} · {category.pages.length}{' '}
                    {category.pages.length === 1 ? 'page' : 'pages'}
                    {category.scope_id
                      ? ` · ${category.scope_grants.length} with access`
                      : ''}
                  </p>
                  {category.description ? (
                    <p className="mt-2 text-sm">{category.description}</p>
                  ) : null}
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditing(category.id)}
                    aria-label={`Edit ${category.title}`}
                  >
                    <Pencil aria-hidden />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => remove(category)}
                    aria-label={`Delete ${category.title}`}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      <section
        aria-labelledby="new-category"
        className="mt-8 rounded-xl border border-dashed p-5"
      >
        <h2
          id="new-category"
          className="mb-4 flex items-center gap-2 font-semibold"
        >
          <Plus className="size-4" aria-hidden />
          New category
        </h2>
        <CategoryForm
          idPrefix="new"
          initial={EMPTY}
          scopes={site.scopes}
          submitLabel="Add category"
          onSubmit={(input) =>
            run(
              () => request(CreateCategory, { object: input }),
              'Category added.',
            )
          }
        />
      </section>
    </div>
  );
}

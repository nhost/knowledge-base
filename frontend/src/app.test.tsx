import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { EditorPageRow, PageDetail } from '@/graphql/types';
import {
  ANONYMOUS,
  callsTo,
  EDITOR,
  READER,
  renderApp,
  signedIn,
} from '@/test/kb';

const PAGE: PageDetail = {
  id: 'page-1',
  slug: 'welcome',
  title: 'Welcome',
  summary: 'Start here',
  body_md: [
    'Intro paragraph.',
    '',
    '## Setup',
    '',
    '| Name | Value |',
    '| ---- | ----- |',
    '| port | 4100 |',
    '',
    '```sh',
    'make up',
    '```',
    '',
    '<script>window.hacked = true</script>',
    '<b>raw bold</b>',
  ].join('\n'),
  visibility: 'external',
  scope_id: 'pro',
  status: 'published',
  published_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  category: { id: 'cat-1', slug: 'getting-started', title: 'Getting started' },
  sources: [
    {
      id: 'src-1',
      kind: 'manual',
      ref: 'https://docs.example.com/guide',
      detail: {},
      generated_at: null,
      generator_version: null,
    },
    {
      id: 'src-2',
      kind: 'runbook',
      ref: 'team/runbooks/incident',
      detail: {},
      generated_at: null,
      generator_version: null,
    },
  ],
};

const pageHandlers = {
  PageBySlug: () => ({ pages: [PAGE] }),
  MyFeedback: () => ({ page_feedback: [] }),
};

describe('reading', () => {
  it('lists categories and pages in the sidebar', async () => {
    renderApp();

    const nav = await screen.findByRole('navigation', { name: 'Contents' });
    expect(within(nav).getByText('Getting started')).toBeTruthy();
    expect(within(nav).getByRole('link', { name: /Welcome/ })).toBeTruthy();
    expect(within(nav).getByText('Runbooks')).toBeTruthy();
    expect(within(nav).getByText('Draft')).toBeTruthy();
  });

  it('renders a page as Markdown with tables, code and no raw HTML', async () => {
    const { container } = renderApp({
      path: '/docs/getting-started/welcome',
      viewer: READER,
      handlers: pageHandlers,
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Setup' }).id).toBe(
      'setup',
    );
    expect(screen.getByRole('table')).toBeTruthy();
    expect(screen.getByText('make up')).toBeTruthy();
    expect(container.querySelector('article script')).toBeNull();
    expect(container.querySelector('article b')).toBeNull();
    expect(screen.queryByText(/window\.hacked/)).toBeNull();
    expect(screen.getByText('Signed-in users')).toBeTruthy();
    expect(screen.getByText('Pro')).toBeTruthy();
  });

  it('shows provenance badges from page_sources', async () => {
    renderApp({
      path: '/docs/getting-started/welcome',
      handlers: pageHandlers,
    });

    const sources = await screen.findByRole('region', { name: 'Sources' });
    const link = within(sources).getByRole('link');
    expect(link.getAttribute('href')).toBe('https://docs.example.com/guide');
    expect(within(sources).getByText('Reference')).toBeTruthy();
    expect(within(sources).getByText('Runbook')).toBeTruthy();
    expect(within(sources).getByText('team/runbooks/incident')).toBeTruthy();
  });

  it('asks for the page by category and slug', async () => {
    const { request } = renderApp({
      path: '/docs/getting-started/welcome',
      handlers: pageHandlers,
    });

    await screen.findByRole('heading', { level: 1, name: 'Welcome' });
    expect(callsTo(request, 'PageBySlug')).toEqual([
      { category: 'getting-started', slug: 'welcome' },
    ]);
  });

  it('shows not found when the role cannot see the page', async () => {
    renderApp({
      path: '/docs/getting-started/secret',
      handlers: { PageBySlug: () => ({ pages: [] }) },
    });

    expect(await screen.findByText('Page not found')).toBeTruthy();
  });
});

describe('search', () => {
  it('searches through search_pages and lists the results', async () => {
    const { request } = renderApp({
      path: '/search?q=refresh%20token',
      handlers: {
        SearchPages: () => ({
          search_pages: [
            {
              id: 'page-9',
              slug: 'sessions',
              title: 'Sessions and refresh tokens',
              summary: 'How sessions last',
              status: 'published',
              visibility: 'public',
              scope_id: null,
              category: { slug: 'auth', title: 'Auth' },
            },
          ],
        }),
      },
    });

    const result = await screen.findByRole('link', {
      name: /Sessions and refresh tokens/,
    });
    expect(result.getAttribute('href')).toBe('/docs/auth/sessions');
    expect(screen.getByText('1 result for “refresh token”')).toBeTruthy();
    expect(callsTo(request, 'SearchPages')).toEqual([{ q: 'refresh token' }]);
  });

  it('says when nothing matches', async () => {
    renderApp({
      path: '/search?q=zzz',
      handlers: { SearchPages: () => ({ search_pages: [] }) },
    });

    expect(await screen.findByText('No pages match “zzz”')).toBeTruthy();
  });
});

describe('was this helpful', () => {
  it('asks anonymous visitors to sign in instead of sending feedback', async () => {
    const { request } = renderApp({
      path: '/docs/getting-started/welcome',
      viewer: ANONYMOUS,
      handlers: pageHandlers,
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Yes' }));

    expect(await screen.findByText('to send feedback.')).toBeTruthy();
    expect(callsTo(request, 'SubmitFeedback')).toEqual([]);
    expect(callsTo(request, 'MyFeedback')).toEqual([]);
  });

  it('records a signed-in reader’s vote and comment', async () => {
    const { request } = renderApp({
      path: '/docs/getting-started/welcome',
      viewer: READER,
      handlers: {
        ...pageHandlers,
        SubmitFeedback: (variables) => ({
          insert_page_feedback_one: { id: 'fb-1', ...variables },
        }),
      },
    });

    fireEvent.click(await screen.findByRole('button', { name: 'No' }));
    await screen.findByText('Thanks for your feedback.');
    fireEvent.change(screen.getByLabelText(/What was missing/), {
      target: { value: 'Needs an example' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send comment' }));

    await waitFor(() =>
      expect(callsTo(request, 'SubmitFeedback')).toEqual([
        { pageId: 'page-1', helpful: false, comment: null },
        { pageId: 'page-1', helpful: false, comment: 'Needs an example' },
      ]),
    );
    expect(callsTo(request, 'MyFeedback')).toEqual([
      { pageId: 'page-1', userId: READER.access?.userId },
    ]);
  });

  it('shows the reader’s earlier vote', async () => {
    renderApp({
      path: '/docs/getting-started/welcome',
      viewer: READER,
      handlers: {
        ...pageHandlers,
        MyFeedback: () => ({
          page_feedback: [{ id: 'fb-1', helpful: true, comment: null }],
        }),
      },
    });

    const yes = await screen.findByRole('button', { name: 'Yes' });
    await waitFor(() => expect(yes.getAttribute('aria-pressed')).toBe('true'));
  });
});

describe('editor gating', () => {
  it('shows no editor controls to readers and refuses the editor route', async () => {
    renderApp({ path: '/editor', viewer: READER });

    expect(await screen.findByText('Editors only')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /New page/ })).toBeNull();
  });

  it('shows no editor controls to staff', async () => {
    renderApp({
      path: '/docs/getting-started/welcome',
      viewer: signedIn({ appRole: 'staff', role: 'staff', userId: 'u-staff' }),
      handlers: pageHandlers,
    });

    await screen.findByRole('heading', { level: 1, name: 'Welcome' });
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Editor/ })).toBeNull();
  });

  it('sends anonymous visitors to sign in', async () => {
    const { router } = renderApp({ path: '/editor/new', viewer: ANONYMOUS });

    await screen.findByRole('heading', { name: 'Sign in' });
    expect(router.state.location.pathname).toBe('/signin');
    expect(router.state.location.search).toBe('?next=%2Feditor%2Fnew');
  });

  it('gives editors edit links and feedback totals', async () => {
    renderApp({
      path: '/docs/getting-started/welcome',
      viewer: EDITOR,
      handlers: {
        ...pageHandlers,
        FeedbackSummary: () => ({
          helpful: { aggregate: { count: 3 } },
          notHelpful: { aggregate: { count: 1 } },
          comments: [],
        }),
      },
    });

    const edit = await screen.findByRole('link', { name: 'Edit' });
    expect(edit.getAttribute('href')).toBe('/editor/pages/page-1');
    expect(await screen.findByText('3 helpful')).toBeTruthy();
  });
});

describe('page editor', () => {
  it('publishes a new scoped page with the chosen category and visibility', async () => {
    const { request, router } = renderApp({
      path: '/editor/new?category=cat-1',
      viewer: EDITOR,
      handlers: {
        CreatePage: () => ({
          insert_pages_one: {
            id: 'page-new',
            slug: 'rotating-keys',
            status: 'published',
            category: { slug: 'getting-started' },
          },
        }),
        EditorPage: () => ({ pages_by_pk: null }),
      },
    });

    fireEvent.change(await screen.findByLabelText('Title'), {
      target: { value: 'Rotating keys' },
    });
    fireEvent.change(screen.getByLabelText('Summary'), {
      target: { value: 'When and how' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), {
      target: { value: '## Steps\n\n1. Rotate' },
    });
    fireEvent.change(screen.getByLabelText('Visibility'), {
      target: { value: 'external' },
    });
    await screen.findByRole('option', { name: 'Pro' });
    fireEvent.change(screen.getByLabelText('Limit to'), {
      target: { value: 'pro' },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'preview' }));
    expect(
      within(screen.getByTestId('preview')).getByRole('heading', {
        name: 'Steps',
      }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));

    await waitFor(() =>
      expect(callsTo(request, 'CreatePage')).toEqual([
        {
          object: {
            category_id: 'cat-1',
            slug: 'rotating-keys',
            title: 'Rotating keys',
            summary: 'When and how',
            body_md: '## Steps\n\n1. Rotate',
            visibility: 'external',
            scope_id: 'pro',
            status: 'published',
            position: 0,
          },
        },
      ]),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/editor/pages/page-new'),
    );
  });

  it('refuses to save without a title', async () => {
    const { request } = renderApp({
      path: '/editor/new',
      viewer: EDITOR,
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Save draft' }));

    expect(await screen.findByText('Give the page a title.')).toBeTruthy();
    expect(callsTo(request, 'CreatePage')).toEqual([]);
  });

  it('updates a published page and shows server errors', async () => {
    const row: EditorPageRow = {
      id: 'page-1',
      category_id: 'cat-1',
      slug: 'welcome',
      title: 'Welcome',
      summary: null,
      body_md: 'Hello',
      visibility: 'public',
      scope_id: null,
      status: 'published',
      position: 0,
      published_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-01T10:00:00Z',
      category: { slug: 'getting-started' },
      scope_grants: [],
    };
    const { request } = renderApp({
      path: '/editor/pages/page-1',
      viewer: EDITOR,
      handlers: {
        EditorPage: () => ({ pages_by_pk: row }),
        UpdatePage: () => {
          throw new Error('Uniqueness violation');
        },
      },
    });

    fireEvent.change(await screen.findByLabelText('Title'), {
      target: { value: 'Welcome aboard' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));

    expect(await screen.findByText('Uniqueness violation')).toBeTruthy();
    expect(callsTo(request, 'UpdatePage')).toEqual([
      {
        id: 'page-1',
        set: expect.objectContaining({
          title: 'Welcome aboard',
          slug: 'welcome',
          status: 'published',
        }),
      },
    ]);
  });

  it('adds a category', async () => {
    const { request } = renderApp({
      path: '/editor/categories',
      viewer: EDITOR,
      handlers: {
        EditorCategories: () => ({ categories: [] }),
        CreateCategory: () => ({
          insert_categories_one: { id: 'cat-9', slug: 'billing' },
        }),
      },
    });

    const form = (
      await screen.findByRole('heading', { name: 'New category' })
    ).closest('section') as HTMLElement;
    fireEvent.change(within(form).getByLabelText('Title'), {
      target: { value: 'Billing' },
    });
    fireEvent.change(within(form).getByLabelText('Visibility'), {
      target: { value: 'public' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Add category' }));

    expect(await screen.findByText('Category added.')).toBeTruthy();
    expect(callsTo(request, 'CreateCategory')).toEqual([
      {
        object: {
          title: 'Billing',
          slug: 'billing',
          description: null,
          position: 0,
          visibility: 'public',
          scope_id: null,
        },
      },
    ]);
  });
});

describe('sign-in', () => {
  async function sendCodeTo(email: string) {
    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: email },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }));
  }

  it('emails a code, then signs in with it', async () => {
    const { kb } = renderApp({ path: '/signin' });

    await sendCodeTo(' someone@example.com ');
    const code = await screen.findByLabelText('Code');
    expect(kb.sendSignInCode).toHaveBeenCalledWith('someone@example.com');
    expect(
      screen.getByText(
        'Enter the 6-digit code we sent to someone@example.com.',
      ),
    ).toBeTruthy();

    fireEvent.change(code, { target: { value: '12 34-56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(kb.verifySignInCode).toHaveBeenCalledWith(
        'someone@example.com',
        '123456',
      ),
    );
  });

  it('refuses an address outside the configured domain without sending', async () => {
    const { kb } = renderApp({ path: '/signin' });

    expect(await screen.findByText('Your @example.com address.')).toBeTruthy();
    await sendCodeTo('someone@example.org');

    expect(
      await screen.findByText('Only @example.com addresses can sign in here.'),
    ).toBeTruthy();
    expect(kb.sendSignInCode).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Code')).toBeNull();
  });

  it('sends any address when no domain is configured', async () => {
    const { kb } = renderApp({
      path: '/signin',
      config: { signIn: { method: 'email-code' } },
    });

    await sendCodeTo('someone@example.org');

    await screen.findByLabelText('Code');
    expect(kb.sendSignInCode).toHaveBeenCalledWith('someone@example.org');
  });

  it('shows why a code could not be sent and stays on the email step', async () => {
    renderApp({
      path: '/signin',
      kb: {
        sendSignInCode: vi.fn(async () => {
          throw new Error(
            'Too many attempts. Wait a few minutes and try again.',
          );
        }),
      },
    });

    await sendCodeTo('someone@example.com');

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(
      screen.getByText('Too many attempts. Wait a few minutes and try again.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();
  });

  it('shows a wrong code and lets the user try again', async () => {
    const verifySignInCode = vi
      .fn()
      .mockRejectedValueOnce(new Error('That code is wrong or has expired.'))
      .mockResolvedValueOnce(undefined);
    renderApp({ path: '/signin', kb: { verifySignInCode } });

    await sendCodeTo('someone@example.com');
    fireEvent.change(await screen.findByLabelText('Code'), {
      target: { value: '000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByText('That code is wrong or has expired.'),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Code'), {
      target: { value: '654321' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(verifySignInCode).toHaveBeenLastCalledWith(
        'someone@example.com',
        '654321',
      ),
    );
  });

  it('sends a new code, or goes back to change the address', async () => {
    const { kb } = renderApp({ path: '/signin' });

    await sendCodeTo('someone@example.com');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Send a new code' }),
    );

    expect(
      await screen.findByText('We sent a new code to someone@example.com.'),
    ).toBeTruthy();
    expect(kb.sendSignInCode).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Use another email' }));
    expect(await screen.findByLabelText('Email')).toBeTruthy();
    expect(screen.queryByLabelText('Code')).toBeNull();
  });

  it('has no password field, sign-up link or sign-up route', async () => {
    renderApp({ path: '/signin' });

    await screen.findByRole('heading', { name: 'Sign in' });
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.queryByText(/sign up|create an account/i)).toBeNull();
  });

  it('does not serve /signup', async () => {
    renderApp({ path: '/signup' });

    expect(await screen.findByText('Page not found')).toBeTruthy();
  });

  it('sends a signed-in visitor on to the next page', async () => {
    const { router } = renderApp({
      path: '/signin?next=%2Fsearch%3Fq%3Dx',
      viewer: EDITOR,
      handlers: { SearchPages: () => ({ search_pages: [] }) },
    });

    await waitFor(() => expect(router.state.location.pathname).toBe('/search'));
    expect(router.state.location.search).toBe('?q=x');
  });
});

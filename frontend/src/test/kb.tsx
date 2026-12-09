import type { KbRuntimeConfig } from '@knowledge-base/shared/kb-runtime';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import type { Operation } from '@/graphql/operations';
import type { NavCategory } from '@/graphql/types';
import type { Access } from '@/lib/access';
import { type Kb, KbContext, type Viewer } from '@/lib/kb';
import { routes } from '@/routes';

export const STANDALONE: KbRuntimeConfig = {
  mode: 'standalone',
  graphqlUrl: 'https://local.graphql.local.nhost.run:9543/v1',
  authUrl: 'https://local.auth.local.nhost.run:9543/v1',
  siteTitle: 'Team handbook',
  roles: { editor: ['editor'], staff: ['staff'], reader: ['reader'] },
  signIn: { method: 'email-code', emailDomain: 'example.com' },
};

export const ANONYMOUS: Viewer = {
  signedIn: false,
  email: null,
  displayName: null,
  access: null,
};

export function signedIn(access: Access | null): Viewer {
  return {
    signedIn: true,
    email: 'someone@example.com',
    displayName: 'Someone',
    access,
  };
}

export const READER = signedIn({
  appRole: 'reader',
  role: 'reader',
  userId: '00000000-0000-4000-8000-000000000001',
});

export const EDITOR = signedIn({
  appRole: 'editor',
  role: 'editor',
  userId: '00000000-0000-4000-8000-000000000002',
});

type Handler = (variables: Record<string, unknown>) => unknown;

export const NAV: NavCategory[] = [
  {
    id: 'cat-1',
    slug: 'getting-started',
    title: 'Getting started',
    description: 'The basics',
    position: 0,
    visibility: 'public',
    scope_id: null,
    pages: [
      {
        id: 'page-1',
        slug: 'welcome',
        title: 'Welcome',
        summary: 'Start here',
        status: 'published',
        visibility: 'public',
        scope_id: null,
        position: 0,
        updated_at: '2026-12-01T10:00:00Z',
      },
      {
        id: 'page-2',
        slug: 'unfinished',
        title: 'Unfinished thoughts',
        summary: null,
        status: 'draft',
        visibility: 'internal',
        scope_id: null,
        position: 1,
        updated_at: '2026-12-02T10:00:00Z',
      },
    ],
  },
  {
    id: 'cat-2',
    slug: 'runbooks',
    title: 'Runbooks',
    description: null,
    position: 1,
    visibility: 'internal',
    scope_id: null,
    pages: [],
  },
];

export interface RenderOptions {
  path?: string;
  viewer?: Viewer;
  config?: Partial<KbRuntimeConfig>;
  handlers?: Record<string, Handler>;
  kb?: Partial<Pick<Kb, 'sendSignInCode' | 'verifySignInCode'>>;
}

export function renderApp({
  path = '/',
  viewer = ANONYMOUS,
  config = {},
  handlers = {},
  kb: kbOverrides = {},
}: RenderOptions = {}) {
  const fullConfig = { ...STANDALONE, ...config };
  const all: Record<string, Handler> = {
    SiteNav: () => ({ categories: NAV }),
    Scopes: () => ({ scopes: [{ id: 'pro', name: 'Pro' }] }),
    MyScopes: () => ({ userScopes: [] }),
    ...handlers,
  };
  const request = vi.fn(
    async (operation: Operation<unknown, unknown>, variables?: unknown) => {
      const handler = all[operation.name];
      if (!handler) {
        throw new Error(`No mock for ${operation.name}`);
      }
      return handler((variables ?? {}) as Record<string, unknown>);
    },
  );
  const kb: Kb = {
    config: fullConfig,
    viewer,
    request: request as Kb['request'],
    sendSignInCode: vi.fn(async () => {}),
    verifySignInCode: vi.fn(async () => {}),
    signOut: vi.fn(async () => {}),
    ...kbOverrides,
  };
  const router = createMemoryRouter(routes(), {
    initialEntries: [path],
  });
  const utils = render(
    <KbContext.Provider value={kb}>
      <RouterProvider router={router} />
    </KbContext.Provider>,
  );
  return { ...utils, kb, request, router };
}

export function callsTo(
  request: ReturnType<typeof renderApp>['request'],
  name: string,
): unknown[] {
  return request.mock.calls
    .filter(([operation]) => operation.name === name)
    .map(([, variables]) => variables);
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import { SiteNav } from '@/graphql/operations';
import { STANDALONE } from '@/test/kb';
import { storeSession, SESSION_USER_ID as USER_ID } from '@/test/session';
import { createKbClient, OperationError, runOperation } from './client';

function mockFetch(body: unknown) {
  const fetchMock = vi.fn(
    async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function sent(fetchMock: ReturnType<typeof mockFetch>) {
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  return {
    url: String(url),
    headers: new Headers(init?.headers),
    body: JSON.parse(String(init?.body)),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('runOperation', () => {
  it('sends anonymous requests as public without a token', async () => {
    const fetchMock = mockFetch({ data: { categories: [] } });
    const client = createKbClient(STANDALONE);

    const data = await runOperation(client, null, SiteNav);

    expect(data).toEqual({ categories: [] });
    const request = sent(fetchMock);
    expect(request.url).toBe(STANDALONE.graphqlUrl);
    expect(request.headers.get('x-hasura-role')).toBe('public');
    expect(request.headers.get('authorization')).toBeNull();
    expect(request.body).toMatchObject({
      operationName: 'SiteNav',
      query: SiteNav.document,
    });
  });

  it('sends signed-in requests with the chosen role and the token', async () => {
    const token = storeSession();
    const fetchMock = mockFetch({ data: { categories: [] } });
    const client = createKbClient(STANDALONE);

    await runOperation(
      client,
      { appRole: 'editor', role: 'editor', userId: USER_ID },
      SiteNav,
    );

    const request = sent(fetchMock);
    expect(request.headers.get('x-hasura-role')).toBe('editor');
    expect(request.headers.get('authorization')).toBe(`Bearer ${token}`);
  });

  it('turns GraphQL errors into an OperationError with the message', async () => {
    mockFetch({ errors: [{ message: 'field "pages" not found' }] });
    const client = createKbClient(STANDALONE);

    const result = runOperation(client, null, SiteNav);

    await expect(result).rejects.toBeInstanceOf(OperationError);
    await expect(result).rejects.toThrow('field "pages" not found');
  });
});

import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SiteNav } from '@/graphql/operations';
import { STANDALONE } from '@/test/kb';
import { storeSession } from '@/test/session';
import { createKbClient } from './client';
import { KbProvider, useKb, useOperation } from './kb';

function Who() {
  const { viewer } = useKb();
  return (
    <p>
      {viewer.signedIn ? 'in' : 'out'}:{viewer.access?.appRole ?? 'anonymous'}:
      {viewer.access?.role ?? 'public'}
    </p>
  );
}

function Nav() {
  const { data } = useOperation(SiteNav);
  return <p>{data ? `${data.categories.length} categories` : 'loading'}</p>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('KbProvider', () => {
  it('derives the viewer from the stored session and follows sign-out', async () => {
    storeSession();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 200 })),
    );
    const client = createKbClient(STANDALONE);

    render(
      <KbProvider client={client}>
        <Who />
      </KbProvider>,
    );

    expect(screen.getByText('in:editor:editor')).toBeTruthy();

    await act(async () => {
      client.nhost.clearSession();
    });

    expect(screen.getByText('out:anonymous:public')).toBeTruthy();
  });

  it('keeps mounted queries when a token refresh replaces the session', async () => {
    storeSession();
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ data: { categories: [] } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = createKbClient(STANDALONE);

    render(
      <KbProvider client={client}>
        <Nav />
      </KbProvider>,
    );
    await waitFor(() => expect(screen.getByText('0 categories')).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const stored = client.nhost.getUserSession();
    if (!stored) {
      throw new Error('Expected a stored session.');
    }
    await act(async () => {
      client.nhost.sessionStorage.set({
        accessToken: storeSession(),
        accessTokenExpiresIn: 3600,
        refreshToken: 'refreshed',
        refreshTokenId: stored.refreshTokenId,
        user: stored.user,
      });
    });

    expect(client.nhost.getUserSession()?.refreshToken).toBe('refreshed');
    expect(screen.getByText('0 categories')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

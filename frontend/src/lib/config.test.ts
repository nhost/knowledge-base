import { parseKbRuntimeConfig } from '@knowledge-base/shared/kb-runtime';
import { describe, expect, it, vi } from 'vitest';
import standalone from '../../public/config.json';
import { loadConfig } from './config';

const VALID = {
  mode: 'companion',
  graphqlUrl: 'https://kb.example.com/v1/graphql',
  authUrl: 'https://auth.example.com/v1',
  siteTitle: 'Help center',
  roles: { editor: ['admin'], staff: ['admin'], reader: ['customer'] },
  signIn: { method: 'email-code' },
};

function respond(body: unknown, status = 200): typeof fetch {
  return vi.fn(
    async () =>
      new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status,
      }),
  );
}

describe('loadConfig', () => {
  it('fetches /config.json without the cache and validates it', async () => {
    const fetchImpl = respond(VALID);

    const result = await loadConfig(fetchImpl);

    expect(result).toEqual({ ok: true, config: VALID });
    expect(fetchImpl).toHaveBeenCalledWith('/config.json', {
      cache: 'no-store',
    });
  });

  it('names the fields that fail validation', async () => {
    const result = await loadConfig(
      respond({ ...VALID, roles: { editor: ['admin'] }, graphqlUrl: 'nope' }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain('config.json is invalid');
      expect(result.message).toContain('graphqlUrl');
      expect(result.message).toContain('roles.staff');
    }
  });

  it('reports a missing file', async () => {
    const result = await loadConfig(respond('not found', 404));

    expect(result).toEqual({
      ok: false,
      message: 'Could not load /config.json: HTTP 404',
    });
  });

  it('reports a file that is not JSON', async () => {
    const result = await loadConfig(respond('{ nope'));

    expect(result).toEqual({
      ok: false,
      message: 'config.json is not valid JSON.',
    });
  });
});

describe('public/config.json', () => {
  it('is a standalone config whose roles map each app role to itself', () => {
    const config = parseKbRuntimeConfig(standalone);

    expect(config.mode).toBe('standalone');
    expect(config.roles).toEqual({
      editor: ['editor'],
      staff: ['staff'],
      reader: ['reader'],
    });
    expect(config.graphqlUrl).toBe(
      'https://local.graphql.local.nhost.run:9543/v1',
    );
    expect(config.authUrl).toBe('https://local.auth.local.nhost.run:9543/v1');
  });

  it('has a generic site title and no demo accounts', () => {
    const config = parseKbRuntimeConfig(standalone);

    expect(config.siteTitle).toBe('Knowledge base');
    expect(standalone).not.toHaveProperty('demo');
  });

  it('signs in with an emailed code from the local stack’s domain', () => {
    expect(parseKbRuntimeConfig(standalone).signIn).toEqual({
      method: 'email-code',
      emailDomain: 'example.com',
    });
  });
});

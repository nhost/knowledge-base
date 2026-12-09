import { describe, expect, it } from 'vitest';
import {
  emailInDomain,
  KB_APP_ROLES,
  type KbRoles,
  loadKbRuntimeConfig,
  parseKbRuntimeConfig,
  requestRole,
} from '../src/kbRuntime.ts';

const standalone: KbRoles = {
  editor: ['editor'],
  staff: ['staff'],
  reader: ['reader'],
};

const mapped: KbRoles = {
  editor: ['staff'],
  staff: ['staff', 'support'],
  reader: ['member'],
};

describe('requestRole with the standalone roles', () => {
  const pick = (allowedRoles: string[]) =>
    requestRole({ roles: standalone, allowedRoles });

  it('picks the most capable app role among the allowed roles', () => {
    expect(pick(['reader', 'me'])).toEqual({
      appRole: 'reader',
      role: 'reader',
    });
    expect(pick(['reader', 'me', 'staff'])).toEqual({
      appRole: 'staff',
      role: 'staff',
    });
    expect(pick(['staff', 'reader', 'editor', 'me'])).toEqual({
      appRole: 'editor',
      role: 'editor',
    });
  });

  it('picks editor for a user whose default role is reader but who is allowed editor', () => {
    const claims = {
      'x-hasura-default-role': 'reader',
      'x-hasura-allowed-roles': ['reader', 'me', 'editor'],
    };

    expect(pick(claims['x-hasura-allowed-roles'])?.role).toBe('editor');
  });

  it('returns null when no allowed role is mapped', () => {
    expect(pick(['me'])).toBeNull();
    expect(pick(['public'])).toBeNull();
  });
});

describe('requestRole with other role names', () => {
  const pick = (allowedRoles: string[]) =>
    requestRole({ roles: mapped, allowedRoles });

  it('maps a role to the most capable app role it is listed under', () => {
    expect(pick(['member', 'me', 'staff'])).toEqual({
      appRole: 'editor',
      role: 'staff',
    });
    expect(pick(['member', 'support'])).toEqual({
      appRole: 'staff',
      role: 'support',
    });
    expect(pick(['me', 'member'])).toEqual({
      appRole: 'reader',
      role: 'member',
    });
  });

  it('ignores the app role names themselves', () => {
    expect(pick(['reader', 'editor', 'member'])).toEqual({
      appRole: 'reader',
      role: 'member',
    });
    expect(pick(['editor'])).toBeNull();
  });

  it('skips an app role nobody is mapped to', () => {
    expect(
      requestRole({
        roles: { ...mapped, editor: [] },
        allowedRoles: ['staff'],
      }),
    ).toEqual({ appRole: 'staff', role: 'staff' });
  });

  it('checks the app roles in priority order', () => {
    expect(KB_APP_ROLES).toEqual(['editor', 'staff', 'reader']);
  });
});

describe('runtime config', () => {
  const config = {
    mode: 'companion',
    graphqlUrl: 'https://local.graphql.local.nhost.run:8444/v1',
    authUrl: 'https://local.auth.local.nhost.run:8443/v1',
    siteTitle: 'Docs',
    roles: mapped,
    signIn: { method: 'email-code', emailDomain: 'example.com' },
  };

  it('parses a valid config', () => {
    expect(parseKbRuntimeConfig(config)).toEqual(config);
  });

  it('rejects a missing URL, missing roles or an invalid role name', () => {
    expect(() => parseKbRuntimeConfig({ ...config, authUrl: '' })).toThrow();
    expect(() =>
      parseKbRuntimeConfig({ ...config, roles: undefined }),
    ).toThrow();
    expect(() =>
      parseKbRuntimeConfig({
        ...config,
        roles: { ...mapped, staff: undefined },
      }),
    ).toThrow();
    expect(() =>
      parseKbRuntimeConfig({
        ...config,
        roles: { ...mapped, reader: ['has space'] },
      }),
    ).toThrow();
  });

  it('requires the sign-in method', () => {
    expect(() =>
      parseKbRuntimeConfig({ ...config, signIn: undefined }),
    ).toThrow();
    expect(() =>
      parseKbRuntimeConfig({ ...config, signIn: { method: 'password' } }),
    ).toThrow();
    expect(
      parseKbRuntimeConfig({ ...config, signIn: { method: 'email-code' } })
        .signIn,
    ).toEqual({ method: 'email-code' });
  });

  it('takes an email domain as a lowercase host name', () => {
    const parse = (emailDomain: string) =>
      parseKbRuntimeConfig({
        ...config,
        signIn: { method: 'email-code', emailDomain },
      }).signIn.emailDomain;

    expect(parse('Docs.Example.COM')).toBe('docs.example.com');
    expect(() => parse('@example.com')).toThrow();
    expect(() => parse('https://example.com')).toThrow();
    expect(() => parse('')).toThrow();
  });

  it('loads config.json through fetch', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify(config))) as typeof fetch;

    await expect(loadKbRuntimeConfig(fetchImpl)).resolves.toEqual(config);
  });

  it('fails on an HTTP error', async () => {
    const fetchImpl = (async () =>
      new Response('missing', { status: 404 })) as typeof fetch;

    await expect(loadKbRuntimeConfig(fetchImpl)).rejects.toThrow(/HTTP 404/);
  });
});

describe('emailInDomain', () => {
  it('matches the whole domain, ignoring case and surrounding space', () => {
    expect(emailInDomain('someone@example.com', 'example.com')).toBe(true);
    expect(emailInDomain(' Someone@Example.COM ', 'example.com')).toBe(true);
    expect(emailInDomain('someone@example.com', 'EXAMPLE.com')).toBe(true);
  });

  it('refuses other domains, subdomains and malformed addresses', () => {
    expect(emailInDomain('someone@example.org', 'example.com')).toBe(false);
    expect(emailInDomain('someone@mail.example.com', 'example.com')).toBe(
      false,
    );
    expect(emailInDomain('someone@example.com.evil', 'example.com')).toBe(
      false,
    );
    expect(emailInDomain('example.com', 'example.com')).toBe(false);
    expect(emailInDomain('a@b@example.com', 'example.com')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { runtimeConfigFromEnv } from './runtime-config';

const ENV = {
  KB_GRAPHQL_URL: 'https://abc.graphql.eu-central-1.nhost.run/v1',
  KB_AUTH_URL: 'https://abc.auth.eu-central-1.nhost.run/v1',
  KB_SITE_TITLE: 'Help center',
  KB_EMAIL_DOMAIN: 'Example.com',
};

describe('runtimeConfigFromEnv', () => {
  it('returns null when no KB_* variable is set, keeping public/config.json', () => {
    expect(runtimeConfigFromEnv({})).toBeNull();
    expect(runtimeConfigFromEnv({ KB_SITE_TITLE: '  ' })).toBeNull();
  });

  it('builds a standalone email-code config from the variables', () => {
    expect(runtimeConfigFromEnv(ENV)).toEqual({
      mode: 'standalone',
      graphqlUrl: ENV.KB_GRAPHQL_URL,
      authUrl: ENV.KB_AUTH_URL,
      siteTitle: 'Help center',
      roles: { editor: ['editor'], staff: ['staff'], reader: ['reader'] },
      signIn: { method: 'email-code', emailDomain: 'example.com' },
    });
  });

  it('leaves the email domain out when it is not set', () => {
    const { KB_EMAIL_DOMAIN: _, ...env } = ENV;

    expect(runtimeConfigFromEnv(env)?.signIn).toEqual({
      method: 'email-code',
    });
  });

  it('names the required variables that are missing', () => {
    expect(() => runtimeConfigFromEnv({ KB_SITE_TITLE: 'Help' })).toThrow(
      'Set KB_GRAPHQL_URL, KB_AUTH_URL to write config.json.',
    );
  });

  it('rejects values the runtime config schema refuses', () => {
    expect(() =>
      runtimeConfigFromEnv({ ...ENV, KB_GRAPHQL_URL: 'not a url' }),
    ).toThrow();
    expect(() =>
      runtimeConfigFromEnv({ ...ENV, KB_EMAIL_DOMAIN: 'not a domain' }),
    ).toThrow();
  });
});

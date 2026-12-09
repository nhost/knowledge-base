import { describe, expect, it } from 'vitest';
import {
  describeTarget,
  hasuraTarget,
  requireLocalTarget,
  targetAdminSecret,
} from './stack.ts';

const LOCAL = 'https://local.hasura.local.nhost.run:9543';

describe('hasuraTarget', () => {
  it('targets the local stack without KB_HASURA_URL', () => {
    expect(hasuraTarget({}, LOCAL)).toEqual({
      metadataUrl: `${LOCAL}/v1/metadata`,
      queryUrl: `${LOCAL}/v2/query`,
      remote: false,
    });
  });

  it('targets the Hasura that KB_HASURA_URL names', () => {
    const target = hasuraTarget(
      { KB_HASURA_URL: 'https://abc.hasura.eu-central-1.nhost.run/' },
      LOCAL,
    );

    expect(target).toEqual({
      metadataUrl: 'https://abc.hasura.eu-central-1.nhost.run/v1/metadata',
      queryUrl: 'https://abc.hasura.eu-central-1.nhost.run/v2/query',
      remote: true,
    });
  });

  it('refuses a remote Hasura over plain HTTP', () => {
    expect(() =>
      hasuraTarget({ KB_HASURA_URL: 'http://abc.example.com' }, LOCAL),
    ).toThrow(/https/);
  });
});

describe('targetAdminSecret', () => {
  const local = () => 'local-secret';

  it('reads the local secret for the local stack', () => {
    const target = hasuraTarget(
      { HASURA_GRAPHQL_ADMIN_SECRET: 'remote-secret' },
      LOCAL,
    );

    expect(
      targetAdminSecret(
        target,
        { HASURA_GRAPHQL_ADMIN_SECRET: 'remote-secret' },
        local,
      ),
    ).toBe('local-secret');
  });

  it('takes a remote target secret from the environment only', () => {
    const env = { KB_HASURA_URL: 'https://abc.example.com' };
    const target = hasuraTarget(env, LOCAL);

    expect(() => targetAdminSecret(target, env, local)).toThrow(
      /HASURA_GRAPHQL_ADMIN_SECRET/,
    );
    expect(
      targetAdminSecret(
        target,
        { ...env, HASURA_GRAPHQL_ADMIN_SECRET: 'remote-secret' },
        local,
      ),
    ).toBe('remote-secret');
  });
});

describe('requireLocalTarget', () => {
  it('allows the local stack', () => {
    expect(() =>
      requireLocalTarget(hasuraTarget({}, LOCAL), 'schema'),
    ).not.toThrow();
  });

  it('refuses a remote Hasura before any request', () => {
    const target = hasuraTarget(
      { KB_HASURA_URL: 'https://abc.example.com' },
      LOCAL,
    );

    expect(() => requireLocalTarget(target, 'schema')).toThrow(
      /schema runs against the local stack only; unset KB_HASURA_URL/,
    );
  });
});

describe('describeTarget', () => {
  it('names the local stack host', () => {
    expect(describeTarget(hasuraTarget({}, LOCAL))).toBe(
      'local Hasura at local.hasura.local.nhost.run:9543',
    );
  });

  it('names a remote host without its path', () => {
    const target = hasuraTarget(
      { KB_HASURA_URL: 'https://abc.example.com/' },
      LOCAL,
    );

    expect(describeTarget(target)).toBe('remote Hasura at abc.example.com');
  });
});

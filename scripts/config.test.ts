import { readFileSync } from 'node:fs';
import { parse } from 'smol-toml';
import { describe, expect, it } from 'vitest';
import { parseSecrets } from './secrets.ts';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf8');

const tomlText = read('../nhost/nhost.toml');
type Table = Record<string, unknown>;
const config = parse(tomlText) as Table;

interface Patch {
  op: string;
  path: string;
  value: unknown;
}
const overlay = JSON.parse(read('../nhost/overlays/local.json')) as Patch[];

function at(root: unknown, path: string): unknown {
  return path
    .split('/')
    .slice(1)
    .reduce<unknown>((node, key) => (node as Table | undefined)?.[key], root);
}

describe('nhost.toml, as a cloud project gets it', () => {
  it('keeps Hasura out of dev mode and the console off', () => {
    expect(at(config, '/hasura/settings/devMode')).toBe(false);
    expect(at(config, '/hasura/settings/enableConsole')).toBe(false);
  });

  it('signs in by emailed code only, creating the account on a first sign-in', () => {
    expect(at(config, '/auth/method/otp/email/enabled')).toBe(true);
    expect(at(config, '/auth/signUp/enabled')).toBe(true);
    expect(at(config, '/auth/signUp/disableAutoSignup')).toBe(false);

    const others = [
      '/auth/method/anonymous/enabled',
      '/auth/method/emailPasswordless/enabled',
      '/auth/method/otp/sms/enabled',
      '/auth/method/smsPasswordless/enabled',
      '/auth/method/webauthn/enabled',
    ];
    for (const path of others) {
      expect(at(config, path), path).toBe(false);
    }
    const oauth = at(config, '/auth/method/oauth') as Record<string, Table>;
    for (const [provider, settings] of Object.entries(oauth)) {
      expect(settings['enabled'], provider).toBe(false);
    }
  });

  // Auth has no switch for password sign-up alone, so a password account
  // gets no session until its address is verified.
  it('gives a password sign-up no session before the address is verified', () => {
    expect(
      at(config, '/auth/method/emailPassword/emailVerificationRequired'),
    ).toBe(true);
  });

  it('takes the allowed email domain from a secret', () => {
    expect(at(config, '/auth/user/emailDomains/allowed')).toEqual([
      '{{ secrets.AUTH_EMAIL_DOMAIN }}',
    ]);
  });

  it('takes the frontend URL for redirects from a secret', () => {
    expect(at(config, '/auth/redirections')).toEqual({
      clientUrl: '{{ secrets.APP_URL }}',
      allowedUrls: ['{{ secrets.APP_URL }}'],
    });
  });

  it('makes every account an editor', () => {
    expect(at(config, '/auth/user/roles')).toEqual({
      default: 'editor',
      allowed: ['editor', 'me'],
    });
  });

  it('names only secrets that .secrets.example sets', () => {
    const example = parseSecrets(read('../.secrets.example'));
    const used = [...tomlText.matchAll(/\{\{\s*secrets\.(\w+)\s*\}\}/g)].map(
      (m) => m[1],
    );

    expect(used).toContain('AUTH_EMAIL_DOMAIN');
    for (const name of used) {
      expect(example.has(name ?? ''), name).toBe(true);
    }
    expect(example.get('AUTH_EMAIL_DOMAIN')).toBe('example.com');
    expect(example.get('APP_URL')).toBe('http://localhost:4200');
  });
});

describe('the local overlay', () => {
  const values = Object.fromEntries(
    overlay.map((patch) => [patch.path, patch.value]),
  );

  it('replaces existing settings and adds only the SMTP provider', () => {
    for (const patch of overlay) {
      if (patch.path === '/provider') {
        expect(patch.op).toBe('add');
        continue;
      }
      expect(patch.op, patch.path).toBe('replace');
      expect(at(config, patch.path), patch.path).not.toBeUndefined();
    }
  });

  it('turns on dev mode and the console and raises the rate limits', () => {
    expect(values).toMatchObject({
      '/hasura/settings/devMode': true,
      '/hasura/settings/enableConsole': true,
      '/auth/rateLimit/bruteForce/limit': 100,
      '/auth/rateLimit/emails/limit': 100,
    });
    expect(Object.keys(values)).toHaveLength(5);
  });

  // Nhost refuses a changed email limit without SMTP settings; locally the
  // CLI sends Auth's mail to Mailhog either way.
  it('names Mailhog as the SMTP server', () => {
    expect(values['/provider']).toMatchObject({
      smtp: { host: 'mailhog', port: 1025, secure: false },
    });
  });
});

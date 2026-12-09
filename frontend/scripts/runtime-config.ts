import {
  type KbRuntimeConfig,
  parseKbRuntimeConfig,
} from '@knowledge-base/shared/kb-runtime';

export const REQUIRED_ENV = [
  'KB_GRAPHQL_URL',
  'KB_AUTH_URL',
  'KB_SITE_TITLE',
] as const;
const CONFIG_ENV = [...REQUIRED_ENV, 'KB_EMAIL_DOMAIN'] as const;

type Env = Record<string, string | undefined>;

function read(env: Env, name: (typeof CONFIG_ENV)[number]): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

// A standalone deployment's config.json, from the KB_* variables. Null when
// none is set, so a local build keeps the committed public/config.json.
export function runtimeConfigFromEnv(env: Env): KbRuntimeConfig | null {
  if (CONFIG_ENV.every((name) => read(env, name) === undefined)) {
    return null;
  }

  const missing = REQUIRED_ENV.filter((name) => read(env, name) === undefined);
  if (missing.length > 0) {
    throw new Error(`Set ${missing.join(', ')} to write config.json.`);
  }

  const emailDomain = read(env, 'KB_EMAIL_DOMAIN');
  return parseKbRuntimeConfig({
    mode: 'standalone',
    graphqlUrl: read(env, 'KB_GRAPHQL_URL'),
    authUrl: read(env, 'KB_AUTH_URL'),
    siteTitle: read(env, 'KB_SITE_TITLE'),
    roles: { editor: ['editor'], staff: ['staff'], reader: ['reader'] },
    signIn: { method: 'email-code', ...(emailDomain ? { emailDomain } : {}) },
  });
}

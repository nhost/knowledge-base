import { readFileSync } from 'node:fs';
import { parseSecrets } from './secrets.ts';

const port = process.env['KB_HTTP_PORT'] ?? '9543';

if (!/^\d{1,5}$/.test(port)) {
  throw new Error(`KB_HTTP_PORT must be a port number, got ${port}`);
}

function serviceUrl(service: string, path: string): string {
  return `https://local.${service}.local.nhost.run:${port}${path}`;
}

export interface HasuraTarget {
  metadataUrl: string;
  queryUrl: string;
  remote: boolean;
}

// KB_HASURA_URL points the admin scripts (seed, load-content, check-metadata)
// at another project's Hasura instead of the local stack's.
export function hasuraTarget(
  env: Record<string, string | undefined>,
  localUrl: string,
): HasuraTarget {
  const remote = env['KB_HASURA_URL'];
  const base = new URL(remote || localUrl);

  if (remote && base.protocol !== 'https:') {
    throw new Error('KB_HASURA_URL must be an https URL.');
  }
  return {
    metadataUrl: new URL('/v1/metadata', base).href,
    queryUrl: new URL('/v2/query', base).href,
    remote: Boolean(remote),
  };
}

// A remote target's admin secret comes only from the environment, so the
// local one is never sent to another project.
export function targetAdminSecret(
  target: HasuraTarget,
  env: Record<string, string | undefined>,
  local: () => string,
): string {
  if (!target.remote) {
    return local();
  }
  const secret = env['HASURA_GRAPHQL_ADMIN_SECRET'];
  if (!secret) {
    throw new Error(
      'KB_HASURA_URL needs the project admin secret in HASURA_GRAPHQL_ADMIN_SECRET.',
    );
  }
  return secret;
}

// For the scripts that also use the local stack's GraphQL, Auth or Mailhog,
// whose admin secret would otherwise come from a different target.
export function requireLocalTarget(
  target: Pick<HasuraTarget, 'remote'>,
  script: string,
): void {
  if (target.remote) {
    throw new Error(
      `${script} runs against the local stack only; unset KB_HASURA_URL, which targets a remote Hasura.`,
    );
  }
}

export function describeTarget(
  target: Pick<HasuraTarget, 'queryUrl' | 'remote'>,
): string {
  const host = new URL(target.queryUrl).host;
  return `${target.remote ? 'remote' : 'local'} Hasura at ${host}`;
}

const hasura = hasuraTarget(process.env, serviceUrl('hasura', ''));

export const stack = {
  authUrl: serviceUrl('auth', '/v1'),
  graphqlUrl: serviceUrl('graphql', '/v1'),
  metadataUrl: hasura.metadataUrl,
  queryUrl: hasura.queryUrl,
  mailhogUrl: serviceUrl('mailhog', ''),
  remote: hasura.remote,
};

export function localSecret(name: string): string {
  const secret = parseSecrets(
    readFileSync(new URL('../.secrets', import.meta.url), 'utf8'),
  ).get(name);

  if (!secret) {
    throw new Error(`${name} is missing from .secrets.`);
  }
  return secret;
}

export function adminSecret(): string {
  return targetAdminSecret(hasura, process.env, () =>
    localSecret('HASURA_GRAPHQL_ADMIN_SECRET'),
  );
}

// Hasura runs every run_sql call in one transaction.
export async function runSql(sql: string): Promise<unknown> {
  const response = await fetch(stack.queryUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hasura-admin-secret': adminSecret(),
    },
    body: JSON.stringify({
      type: 'run_sql',
      args: { source: 'default', sql, read_only: false },
    }),
  });
  const body: unknown = await response.json();

  if (!response.ok) {
    throw new Error(`run_sql failed: ${JSON.stringify(body)}`);
  }
  return body;
}

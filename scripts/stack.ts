import { readFileSync } from 'node:fs';
import { parseSecrets } from './secrets.ts';

const port = process.env['KB_HTTP_PORT'] ?? '9543';

if (!/^\d{1,5}$/.test(port)) {
  throw new Error(`KB_HTTP_PORT must be a port number, got ${port}`);
}

function serviceUrl(service: string, path: string): string {
  return `https://local.${service}.local.nhost.run:${port}${path}`;
}

export const stack = {
  authUrl: serviceUrl('auth', '/v1'),
  graphqlUrl: serviceUrl('graphql', '/v1'),
  metadataUrl: serviceUrl('hasura', '/v1/metadata'),
  queryUrl: serviceUrl('hasura', '/v2/query'),
  mailhogUrl: serviceUrl('mailhog', ''),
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
  return localSecret('HASURA_GRAPHQL_ADMIN_SECRET');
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

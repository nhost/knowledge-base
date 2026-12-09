// Writes the GraphQL schema each KB role sees on the running standalone stack
// to schema/<role>.graphql, so the operation tests run without a stack.
import { writeFileSync } from 'node:fs';
import {
  buildClientSchema,
  getIntrospectionQuery,
  type IntrospectionQuery,
  printSchema,
} from 'graphql';
import { adminSecret, requireLocalTarget, stack } from '../../scripts/stack.ts';
import { SCHEMA_ROLES } from '../src/graphql/roles.ts';

requireLocalTarget(stack, 'pnpm -C frontend schema');

for (const role of SCHEMA_ROLES) {
  const response = await fetch(stack.graphqlUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-hasura-admin-secret': adminSecret(),
      'x-hasura-role': role,
    },
    body: JSON.stringify({ query: getIntrospectionQuery() }),
  });
  const body = (await response.json()) as {
    data?: IntrospectionQuery;
    errors?: unknown;
  };
  if (!response.ok || !body.data) {
    throw new Error(
      `Introspection as ${role} failed: ${JSON.stringify(body.errors ?? body)}`,
    );
  }
  const file = new URL(`../schema/${role}.graphql`, import.meta.url);
  writeFileSync(file, `${printSchema(buildClientSchema(body.data))}\n`);
  console.info(`Wrote ${file.pathname}`);
}

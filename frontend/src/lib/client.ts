import type { KbRuntimeConfig } from '@knowledge-base/shared/kb-runtime';
import { createClient, type NhostClient } from '@nhost/nhost-js';
import {
  createAPIClient as createGraphqlClient,
  type Client as GraphqlClient,
} from '@nhost/nhost-js/graphql';
import type { Operation } from '@/graphql/operations';
import type { Access } from './access';
import { errorMessage } from './errors';

export const ANONYMOUS_ROLE = 'public';

export interface KbClient {
  config: KbRuntimeConfig;
  nhost: NhostClient;
  // No session middleware, so a signed-in user whose roles map to no app role
  // can still read as anonymous.
  anonymous: GraphqlClient;
}

export function createKbClient(config: KbRuntimeConfig): KbClient {
  return {
    config,
    nhost: createClient({
      authUrl: config.authUrl,
      graphqlUrl: config.graphqlUrl,
    }),
    anonymous: createGraphqlClient(config.graphqlUrl),
  };
}

export class OperationError extends Error {
  readonly operation: string;

  constructor(operation: string, message: string) {
    super(message);
    this.name = 'OperationError';
    this.operation = operation;
  }
}

export async function runOperation<TData, TVariables>(
  client: KbClient,
  access: Access | null,
  operation: Operation<TData, TVariables>,
  variables?: TVariables,
): Promise<TData> {
  const graphql = access ? client.nhost.graphql : client.anonymous;
  const role = access ? access.role : ANONYMOUS_ROLE;
  try {
    const { body } = await graphql.request<TData>(
      {
        query: operation.document,
        operationName: operation.name,
        variables: (variables ?? {}) as Record<string, unknown>,
      },
      { headers: { 'x-hasura-role': role } },
    );
    if (body.errors?.length) {
      throw new OperationError(
        operation.name,
        body.errors[0]?.message ?? 'Request failed.',
      );
    }
    if (body.data === undefined) {
      throw new OperationError(operation.name, 'The server sent no data.');
    }
    return body.data;
  } catch (err) {
    if (err instanceof OperationError) {
      throw err;
    }
    throw new OperationError(operation.name, errorMessage(err));
  }
}

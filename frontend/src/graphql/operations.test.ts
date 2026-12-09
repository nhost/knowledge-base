// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSchema,
  type GraphQLSchema,
  Kind,
  type OperationDefinitionNode,
  parse,
  validate,
} from 'graphql';
import { describe, expect, it } from 'vitest';
import { type Audience, OPERATIONS } from './operations';
import { SCHEMA_ROLES, type SchemaRole } from './roles';

const GRAPHQL_DIR = fileURLToPath(new URL('.', import.meta.url));
const SRC_DIR = join(GRAPHQL_DIR, '..');
const SCHEMA_DIR = join(SRC_DIR, '..', 'schema');
const THIS_FILE = fileURLToPath(import.meta.url);
const OPERATION_TEXT =
  /\b(query|mutation|subscription)(\s+[A-Za-z_]\w*)?\s*[({]|\bfragment\s+[A-Za-z_]\w*\s+on\s+[A-Za-z_]|\bgql\s*`/;

const AUDIENCE_ROLES: Record<Audience, readonly SchemaRole[]> = {
  everyone: SCHEMA_ROLES,
  signedIn: ['reader', 'staff', 'editor'],
  editor: ['editor'],
};

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

const documentFiles = readdirSync(GRAPHQL_DIR)
  .filter((name) => name.endsWith('.graphql'))
  .sort();

function operationOf(source: string): OperationDefinitionNode {
  const definitions = parse(source).definitions;
  expect(definitions).toHaveLength(1);
  const [definition] = definitions;
  if (definition?.kind !== Kind.OPERATION_DEFINITION) {
    throw new Error('Expected an operation definition.');
  }
  return definition;
}

describe('GraphQL operation documents', () => {
  it.each(documentFiles)('%s holds one named query or mutation', (file) => {
    const operation = operationOf(
      readFileSync(join(GRAPHQL_DIR, file), 'utf8'),
    );

    expect(operation.name?.value).toBe(basename(file, '.graphql'));
    expect(['query', 'mutation']).toContain(operation.operation);
  });

  it('registers every document exactly once, under its own name', () => {
    const names = OPERATIONS.map((op) => op.name);

    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual(
      documentFiles.map((file) => basename(file, '.graphql')),
    );
    for (const op of OPERATIONS) {
      expect(op.document).toBe(
        readFileSync(join(GRAPHQL_DIR, `${op.name}.graphql`), 'utf8'),
      );
    }
  });

  it.each([
    'query SiteNav { categories { id } }',
    'mutation DeletePage($id: uuid!) { delete_pages_by_pk(id: $id) { id } }',
    'fragment PageFields on pages { id }',
    'query { pages { id } }',
    'mutation ($id: uuid!) { delete_pages_by_pk(id: $id) { id } }',
    'query($q:String!){search_pages(args:{q:$q}){id}}',
    'subscription { pages { id } }',
    'gql`{ pages { id } }`',
  ])('flags operation text: %s', (text) => {
    expect(OPERATION_TEXT.test(text)).toBe(true);
  });

  it.each([
    "const query = searchParams.get('q') ?? '';",
    '{ query: operation.document, operationName: operation.name }',
    'setQuery(event.target.value);',
    'const { data } = useQuery();',
    "container.querySelector('article script');",
    "screen.queryByText('Saved');",
    'runOperation(client, access, operation, variables);',
  ])('does not flag ordinary code: %s', (text) => {
    expect(OPERATION_TEXT.test(text)).toBe(false);
  });

  it('keeps operation strings out of every other source file', () => {
    const offenders = filesUnder(SRC_DIR)
      .filter((path) => !path.endsWith('.graphql') && path !== THIS_FILE)
      .filter((path) => OPERATION_TEXT.test(readFileSync(path, 'utf8')))
      .map((path) => relative(SRC_DIR, path));

    expect(offenders).toEqual([]);
  });

  it('imports documents only as ?raw strings', () => {
    const graphqlImport = /from\s+['"]([^'"]+\.graphql(\?[^'"]*)?)['"]/g;
    const bad = filesUnder(SRC_DIR)
      .filter((path) => /\.(ts|tsx)$/.test(path))
      .flatMap((path) =>
        [...readFileSync(path, 'utf8').matchAll(graphqlImport)]
          .filter((match) => match[2] !== '?raw')
          .map((match) => `${relative(SRC_DIR, path)}: ${match[1]}`),
      );

    expect(bad).toEqual([]);
  });
});

describe('operations against the standalone schema', () => {
  const schemas = new Map<SchemaRole, GraphQLSchema>(
    SCHEMA_ROLES.map((role) => [
      role,
      buildSchema(readFileSync(join(SCHEMA_DIR, `${role}.graphql`), 'utf8')),
    ]),
  );

  const cases = OPERATIONS.flatMap((op) =>
    AUDIENCE_ROLES[op.audience].map((role) => ({ op, role })),
  );

  it.each(cases.map(({ op, role }) => [op.name, role, op] as const))(
    '%s validates for %s',
    (_name, role, op) => {
      const schema = schemas.get(role);
      if (!schema) {
        throw new Error(`No schema snapshot for ${role}`);
      }
      const errors = validate(schema, parse(op.document)).map(
        (error) => error.message,
      );

      expect(errors).toEqual([]);
    },
  );
});

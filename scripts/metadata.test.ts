import { readdirSync, readFileSync } from 'node:fs';
import { KB_APP_ROLES } from '@knowledge-base/shared/kb-runtime';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const NHOST = new URL('../nhost/', import.meta.url);
const TABLES = new URL('metadata/databases/default/tables/', NHOST);
const FUNCTIONS = new URL('metadata/databases/default/functions/', NHOST);
const MIGRATIONS = new URL('migrations/default/', NHOST);

interface Permission {
  role: string;
  permission: Record<string, unknown>;
}

interface TableMetadata {
  table: { schema: string; name: string };
  insert_permissions?: Permission[];
  select_permissions?: Permission[];
  update_permissions?: Permission[];
  delete_permissions?: Permission[];
}

function readYaml<T>(url: URL): T {
  return parse(readFileSync(url, 'utf8')) as T;
}

function included(url: URL): string[] {
  return readYaml<string[]>(url).map((line) => line.replace(/^!include /, ''));
}

const kbTables = included(new URL('tables.yaml', TABLES))
  .map((file) => readYaml<TableMetadata>(new URL(file, TABLES)))
  .filter((t) => t.table.schema === 'kb');
const kbFunctions = included(new URL('functions.yaml', FUNCTIONS)).map((file) =>
  readYaml<{ permissions?: { role: string }[] }>(new URL(file, FUNCTIONS)),
);
const migrationSql = readdirSync(MIGRATIONS)
  .map((dir) => readFileSync(new URL(`${dir}/up.sql`, MIGRATIONS), 'utf8'))
  .join('\n');

const permissionsOf = (t: TableMetadata): Permission[] => [
  ...(t.insert_permissions ?? []),
  ...(t.select_permissions ?? []),
  ...(t.update_permissions ?? []),
  ...(t.delete_permissions ?? []),
];

describe('nhost metadata', () => {
  it('grants permissions to exactly the app roles and public', () => {
    const used = new Set([
      ...kbTables.flatMap((t) => permissionsOf(t).map((p) => p.role)),
      ...kbFunctions.flatMap((f) => (f.permissions ?? []).map((p) => p.role)),
    ]);

    expect([...used].sort()).toEqual([...KB_APP_ROLES, 'public'].sort());
  });

  it('keeps role names out of migrations', () => {
    for (const role of KB_APP_ROLES) {
      expect(migrationSql).not.toMatch(new RegExp(`'${role}'`));
    }
    expect(migrationSql).not.toMatch(/auth\.roles/);
  });

  it('never makes settings a permission input', () => {
    const rules = JSON.stringify(
      kbTables.flatMap((t) =>
        permissionsOf(t).map(({ permission }) => [
          permission['filter'],
          permission['check'],
          permission['set'],
        ]),
      ),
    );

    expect(rules).not.toMatch(/settings|site_title/);
  });
});

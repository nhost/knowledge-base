import { KB_APP_ROLES } from '@knowledge-base/shared/kb-runtime';

export const SCHEMA_ROLES = ['public', ...KB_APP_ROLES] as const;
export type SchemaRole = (typeof SCHEMA_ROLES)[number];

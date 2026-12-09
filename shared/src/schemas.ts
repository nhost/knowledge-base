import { z } from 'zod';

export const VisibilitySchema = z.enum(['public', 'external', 'internal']);
export type Visibility = z.infer<typeof VisibilitySchema>;

export const SourceKindSchema = z.enum([
  'host_table',
  'host_relationship',
  'host_permission',
  'host_function',
  'host_run_service',
  'host_config',
  'runbook',
  'example',
  'manual',
]);
export type SourceKind = z.infer<typeof SourceKindSchema>;

export const ContentKindSchema = z.enum([
  'overview',
  'data-model',
  'access',
  'functions',
  'services',
  'runbook',
]);
export type ContentKind = z.infer<typeof ContentKindSchema>;

export const RoleNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,63}$/, 'a Hasura role name');

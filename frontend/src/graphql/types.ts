export const VISIBILITIES = ['public', 'external', 'internal'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export type PageStatus = 'draft' | 'published';

export interface NavPage {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  status: PageStatus;
  visibility: Visibility;
  scope_id: string | null;
  position: number;
  updated_at: string;
}

export interface NavCategory {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  position: number;
  visibility: Visibility;
  scope_id: string | null;
  pages: NavPage[];
}

export type SourceKind =
  | 'host_table'
  | 'host_relationship'
  | 'host_permission'
  | 'host_function'
  | 'host_run_service'
  | 'host_config'
  | 'runbook'
  | 'example'
  | 'manual';

export interface PageSource {
  id: string;
  kind: SourceKind;
  ref: string;
  detail: Record<string, unknown> | null;
  generated_at: string | null;
  generator_version: string | null;
}

export interface PageDetail {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  body_md: string;
  visibility: Visibility;
  scope_id: string | null;
  status: PageStatus;
  published_at: string | null;
  updated_at: string;
  category: { id: string; slug: string; title: string } | null;
  sources: PageSource[];
}

export interface SearchHit {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  status: PageStatus;
  visibility: Visibility;
  scope_id: string | null;
  category: { slug: string; title: string } | null;
}

export interface Scope {
  id: string;
  name: string;
}

export interface FeedbackComment {
  id: string;
  helpful: boolean;
  comment: string | null;
  created_at: string;
}

export interface EditorPageRow {
  id: string;
  category_id: string;
  slug: string;
  title: string;
  summary: string | null;
  body_md: string;
  visibility: Visibility;
  scope_id: string | null;
  status: PageStatus;
  position: number;
  published_at: string | null;
  updated_at: string;
  category: { slug: string } | null;
  scope_grants: { user_id: string }[];
}

export interface EditorCategory {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  position: number;
  visibility: Visibility;
  scope_id: string | null;
  scope_grants: { user_id: string }[];
  pages: { id: string }[];
}

export interface PageInput {
  category_id: string;
  slug: string;
  title: string;
  summary: string | null;
  body_md: string;
  visibility: Visibility;
  scope_id: string | null;
  status: PageStatus;
  position: number;
}

export interface PageWriteResult {
  id: string;
  slug: string;
  status: PageStatus;
  category: { slug: string } | null;
}

export interface CategoryInput {
  slug: string;
  title: string;
  description: string | null;
  position: number;
  visibility: Visibility;
  scope_id: string | null;
}

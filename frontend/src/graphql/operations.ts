import createCategory from './CreateCategory.graphql?raw';
import createPage from './CreatePage.graphql?raw';
import deleteCategory from './DeleteCategory.graphql?raw';
import deletePage from './DeletePage.graphql?raw';
import editorCategories from './EditorCategories.graphql?raw';
import editorPage from './EditorPage.graphql?raw';
import feedbackSummary from './FeedbackSummary.graphql?raw';
import myFeedback from './MyFeedback.graphql?raw';
import myScopes from './MyScopes.graphql?raw';
import pageBySlug from './PageBySlug.graphql?raw';
import scopes from './Scopes.graphql?raw';
import searchPages from './SearchPages.graphql?raw';
import siteNav from './SiteNav.graphql?raw';
import submitFeedback from './SubmitFeedback.graphql?raw';
import type {
  CategoryInput,
  EditorCategory,
  EditorPageRow,
  FeedbackComment,
  NavCategory,
  PageDetail,
  PageInput,
  PageWriteResult,
  Scope,
  SearchHit,
} from './types';
import updateCategory from './UpdateCategory.graphql?raw';
import updatePage from './UpdatePage.graphql?raw';

// Who sends an operation: `everyone` includes anonymous visitors (`public`),
// `signedIn` is every app role, `editor` only editors.
export type Audience = 'everyone' | 'signedIn' | 'editor';

export interface Operation<TData, TVariables> {
  readonly name: string;
  readonly document: string;
  readonly audience: Audience;
  readonly types?: [TData, TVariables];
}

type NoVariables = Record<string, never>;

function op<TData, TVariables = NoVariables>(
  name: string,
  document: string,
  audience: Audience,
): Operation<TData, TVariables> {
  return { name, document, audience };
}

export const SiteNav = op<{ categories: NavCategory[] }>(
  'SiteNav',
  siteNav,
  'everyone',
);

export const PageBySlug = op<
  { pages: PageDetail[] },
  { category: string; slug: string }
>('PageBySlug', pageBySlug, 'everyone');

export const SearchPages = op<{ search_pages: SearchHit[] }, { q: string }>(
  'SearchPages',
  searchPages,
  'everyone',
);

export const Scopes = op<{ scopes: Scope[] }>('Scopes', scopes, 'signedIn');

export const MyScopes = op<
  { userScopes: { scope_id: string }[] },
  { userId: string }
>('MyScopes', myScopes, 'signedIn');

export const MyFeedback = op<
  { page_feedback: { id: string; helpful: boolean; comment: string | null }[] },
  { pageId: string; userId: string }
>('MyFeedback', myFeedback, 'signedIn');

export const SubmitFeedback = op<
  {
    insert_page_feedback_one: {
      id: string;
      helpful: boolean;
      comment: string | null;
    } | null;
  },
  { pageId: string; helpful: boolean; comment: string | null }
>('SubmitFeedback', submitFeedback, 'signedIn');

export const FeedbackSummary = op<
  {
    helpful: { aggregate: { count: number } | null };
    notHelpful: { aggregate: { count: number } | null };
    comments: FeedbackComment[];
  },
  { pageId: string }
>('FeedbackSummary', feedbackSummary, 'editor');

export const EditorPage = op<
  { pages_by_pk: EditorPageRow | null },
  { id: string }
>('EditorPage', editorPage, 'editor');

export const EditorCategories = op<{ categories: EditorCategory[] }>(
  'EditorCategories',
  editorCategories,
  'editor',
);

export const CreatePage = op<
  { insert_pages_one: PageWriteResult | null },
  { object: PageInput }
>('CreatePage', createPage, 'editor');

export const UpdatePage = op<
  { update_pages_by_pk: PageWriteResult | null },
  { id: string; set: PageInput }
>('UpdatePage', updatePage, 'editor');

export const DeletePage = op<
  { delete_pages_by_pk: { id: string } | null },
  { id: string }
>('DeletePage', deletePage, 'editor');

export const CreateCategory = op<
  { insert_categories_one: { id: string; slug: string } | null },
  { object: CategoryInput }
>('CreateCategory', createCategory, 'editor');

export const UpdateCategory = op<
  { update_categories_by_pk: { id: string; slug: string } | null },
  { id: string; set: CategoryInput }
>('UpdateCategory', updateCategory, 'editor');

export const DeleteCategory = op<
  { delete_categories_by_pk: { id: string } | null },
  { id: string }
>('DeleteCategory', deleteCategory, 'editor');

export const OPERATIONS: readonly Operation<unknown, unknown>[] = [
  SiteNav,
  PageBySlug,
  SearchPages,
  Scopes,
  MyScopes,
  MyFeedback,
  SubmitFeedback,
  FeedbackSummary,
  EditorPage,
  EditorCategories,
  CreatePage,
  UpdatePage,
  DeletePage,
  CreateCategory,
  UpdateCategory,
  DeleteCategory,
];

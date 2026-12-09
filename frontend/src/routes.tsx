import type { RouteObject } from 'react-router';
import { Layout, PlainLayout } from '@/components/Layout';
import { CategoryManager } from '@/editor/CategoryManager';
import { EditorGate } from '@/editor/EditorGate';
import { EditorHome } from '@/editor/EditorHome';
import { PageEditor } from '@/editor/PageEditor';
import { CategoryPage } from '@/pages/CategoryPage';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PageView } from '@/pages/PageView';
import { SearchPage } from '@/pages/SearchPage';
import { SignInPage } from '@/pages/SignInPage';

export function routes(): RouteObject[] {
  return [
    {
      element: <PlainLayout />,
      children: [{ path: '/signin', element: <SignInPage /> }],
    },
    {
      element: <Layout />,
      children: [
        { index: true, element: <HomePage /> },
        { path: '/search', element: <SearchPage /> },
        { path: '/docs/:category', element: <CategoryPage /> },
        { path: '/docs/:category/:page', element: <PageView /> },
        {
          path: '/editor',
          element: (
            <EditorGate>
              <EditorHome />
            </EditorGate>
          ),
        },
        {
          path: '/editor/new',
          element: (
            <EditorGate>
              <PageEditor />
            </EditorGate>
          ),
        },
        {
          path: '/editor/pages/:id',
          element: (
            <EditorGate>
              <PageEditor />
            </EditorGate>
          ),
        },
        {
          path: '/editor/categories',
          element: (
            <EditorGate>
              <CategoryManager />
            </EditorGate>
          ),
        },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ];
}

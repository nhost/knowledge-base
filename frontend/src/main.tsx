import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { createKbClient } from '@/lib/client';
import { loadConfig } from '@/lib/config';
import { KbProvider } from '@/lib/kb';
import { applyTheme, storedTheme } from '@/lib/theme';
import { routes } from '@/routes';
import './styles.css';

applyTheme(storedTheme());

const root = createRoot(document.getElementById('root') as HTMLElement);
const result = await loadConfig();

if (result.ok) {
  const { config } = result;
  document.title = config.siteTitle;
  const client = createKbClient(config);
  if (client.nhost.getUserSession()) {
    // Refreshes a token that expires within 60 seconds, and clears the session
    // when the token has already expired and the refresh is rejected with 401.
    await client.nhost.refreshSession(60).catch(() => null);
  }
  const router = createBrowserRouter(routes());
  root.render(
    <StrictMode>
      <KbProvider client={client}>
        <RouterProvider router={router} />
      </KbProvider>
    </StrictMode>,
  );
} else {
  root.render(
    <div className="flex min-h-screen items-center justify-center p-6">
      <div role="alert" className="max-w-lg rounded-xl border bg-card p-6">
        <h1 className="text-lg font-semibold">This site is not configured</h1>
        <p className="mt-2 text-sm text-muted-foreground">{result.message}</p>
      </div>
    </div>,
  );
}

import { Menu, PenSquare, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useKb } from '@/lib/kb';
import { SiteProvider } from '@/lib/site';
import { AccountMenu } from './AccountMenu';
import { Brand } from './Brand';
import { SearchBox } from './SearchBox';
import { Sidebar } from './Sidebar';
import { ThemeToggle } from './ThemeToggle';
import { Button, ButtonLink } from './ui/button';

export function Layout() {
  const { viewer } = useKb();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const isEditor = viewer.access?.appRole === 'editor';

  // biome-ignore lint/correctness/useExhaustiveDependencies: close the drawer on navigation
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <SiteProvider>
      <div className="min-h-screen">
        <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <div className="mx-auto flex h-14 max-w-[90rem] items-center gap-3 px-4 lg:px-6">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? 'Close contents' : 'Open contents'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X aria-hidden /> : <Menu aria-hidden />}
            </Button>
            <div className="min-w-0 lg:w-64 lg:shrink-0">
              <Brand />
            </div>
            <SearchBox className="hidden w-full max-w-md md:block lg:ml-6" />
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {isEditor ? (
                <ButtonLink
                  to="/editor"
                  variant="ghost"
                  size="sm"
                  className="hidden sm:inline-flex"
                >
                  <PenSquare aria-hidden />
                  Editor
                </ButtonLink>
              ) : null}
              <ThemeToggle />
              <AccountMenu />
            </div>
          </div>
        </header>

        <div className="mx-auto flex max-w-[90rem]">
          <aside className="sticky top-(--kb-header) hidden h-[calc(100vh-var(--kb-header))] w-72 shrink-0 overflow-y-auto border-r bg-sidebar lg:block">
            <Sidebar />
          </aside>

          {menuOpen ? (
            <div className="fixed inset-0 top-(--kb-header) z-30 lg:hidden">
              <button
                type="button"
                aria-label="Close contents"
                className="absolute inset-0 bg-black/40"
                onClick={() => setMenuOpen(false)}
              />
              <aside className="absolute inset-y-0 left-0 w-80 max-w-[85vw] overflow-y-auto border-r bg-sidebar shadow-xl">
                <div className="border-b p-4 md:hidden">
                  <SearchBox />
                </div>
                <Sidebar onNavigate={() => setMenuOpen(false)} />
              </aside>
            </div>
          ) : null}

          <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-12">
            <Outlet />
          </main>
        </div>
      </div>
    </SiteProvider>
  );
}

export function PlainLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Brand />
          <ThemeToggle />
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-16 sm:items-center sm:py-12">
        <Outlet />
      </main>
    </div>
  );
}

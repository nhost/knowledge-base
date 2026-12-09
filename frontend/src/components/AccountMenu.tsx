import { LogOut, PenSquare } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useKb } from '@/lib/kb';
import { useSite } from '@/lib/site';
import { ButtonLink } from './ui/button';

export const APP_ROLE_LABELS = {
  editor: 'Editor',
  staff: 'Staff',
  reader: 'Reader',
} as const;

export function AccountMenu() {
  const { viewer, signOut } = useKb();
  const { scopeNames, myScopeIds } = useSite();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') {
        return;
      }
      if (
        event instanceof MouseEvent &&
        ref.current?.contains(event.target as Node)
      ) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  if (!viewer.signedIn) {
    const next = `${location.pathname}${location.search}`;
    return (
      <ButtonLink size="sm" to={`/signin?next=${encodeURIComponent(next)}`}>
        Sign in
      </ButtonLink>
    );
  }

  const name = viewer.displayName ?? viewer.email ?? 'Account';
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  const access = viewer.access;
  const scopes = myScopeIds.map((id) => scopeNames.get(id) ?? id);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account"
        className="flex size-9 cursor-pointer items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
      >
        {initial}
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-lg border bg-card text-card-foreground shadow-lg"
        >
          <div className="border-b px-4 py-3">
            <p className="truncate text-sm font-medium">{name}</p>
            {viewer.email && viewer.email !== name ? (
              <p className="truncate text-xs text-muted-foreground">
                {viewer.email}
              </p>
            ) : null}
            <p className="mt-2 text-xs text-muted-foreground">
              {access
                ? `Signed in as ${APP_ROLE_LABELS[access.appRole].toLowerCase()}`
                : 'Your account has no role here, so you see public pages only.'}
            </p>
            {scopes.length > 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Access: {scopes.join(', ')}
              </p>
            ) : null}
          </div>
          {access?.appRole === 'editor' ? (
            <Link
              role="menuitem"
              to="/editor"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-accent"
            >
              <PenSquare className="size-4" aria-hidden />
              Editor
            </Link>
          ) : null}
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              void signOut();
            }}
            className="flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-accent"
          >
            <LogOut className="size-4" aria-hidden />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

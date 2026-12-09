import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ButtonLink } from '@/components/ui/button';
import { useKb } from '@/lib/kb';

export function EditorGate({ children }: { children: ReactNode }) {
  const { viewer } = useKb();
  const location = useLocation();

  if (!viewer.signedIn) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/signin?next=${next}`} replace />;
  }

  if (viewer.access?.appRole !== 'editor') {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <ShieldAlert
          className="mx-auto size-10 text-muted-foreground"
          aria-hidden
        />
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Editors only</h1>
        <p className="mt-3 text-muted-foreground">
          Your account can read this knowledge base but not edit it.
        </p>
        <ButtonLink to="/" variant="outline" className="mt-6">
          Back to reading
        </ButtonLink>
      </div>
    );
  }

  return <>{children}</>;
}

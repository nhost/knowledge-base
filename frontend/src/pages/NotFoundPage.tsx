import { ButtonLink } from '@/components/ui/button';
import { useKb } from '@/lib/kb';

export function NotFoundPage() {
  const { viewer } = useKb();
  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-3 text-muted-foreground">
        It may have moved, or you may not have access to it.
        {viewer.signedIn ? '' : ' Signing in can show more pages.'}
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <ButtonLink to="/" variant="outline">
          Back to the start
        </ButtonLink>
        {viewer.signedIn ? null : <ButtonLink to="/signin">Sign in</ButtonLink>}
      </div>
    </div>
  );
}

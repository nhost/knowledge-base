import { BookOpenText } from 'lucide-react';
import { Link } from 'react-router';
import { useKb } from '@/lib/kb';

export function Brand() {
  const { config } = useKb();
  return (
    <Link
      to="/"
      className="flex min-w-0 items-center gap-2.5 font-semibold tracking-tight"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <BookOpenText className="size-4.5" aria-hidden />
      </span>
      <span className="truncate">{config.siteTitle}</span>
    </Link>
  );
}

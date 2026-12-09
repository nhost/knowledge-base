import { Search } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { cn } from '@/lib/utils';

export function SearchBox({
  className,
  size = 'default',
  autoFocus = false,
}: {
  className?: string;
  size?: 'default' | 'lg';
  autoFocus?: boolean;
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const current = params.get('q') ?? '';
  const [query, setQuery] = useState(current);

  useEffect(() => {
    setQuery(current);
  }, [current]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (q) {
      navigate(`/search?q=${encodeURIComponent(q)}`);
    }
  };

  return (
    <search className={cn('relative block', className)}>
      <form onSubmit={submit}>
        <Search
          className={cn(
            'pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground',
            size === 'lg' ? 'left-4 size-5' : 'left-3 size-4',
          )}
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search the knowledge base"
          aria-label="Search"
          // biome-ignore lint/a11y/noAutofocus: the search page focuses its own box
          autoFocus={autoFocus}
          className={cn(
            'w-full rounded-lg border border-input bg-muted/40 text-sm outline-none transition-[color,box-shadow,background-color] placeholder:text-muted-foreground focus:bg-background focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40',
            size === 'lg' ? 'h-12 pl-12 pr-4 text-base' : 'h-9 pl-9 pr-3',
          )}
        />
      </form>
    </search>
  );
}

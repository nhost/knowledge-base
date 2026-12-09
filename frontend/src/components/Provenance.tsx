import {
  BookOpen,
  Cog,
  Database,
  FileCode,
  KeyRound,
  Link2,
  ListChecks,
  type LucideIcon,
  Server,
  SquareFunction,
} from 'lucide-react';
import type { PageSource, SourceKind } from '@/graphql/types';

const KINDS: Record<SourceKind, { label: string; icon: LucideIcon }> = {
  host_table: { label: 'Project table', icon: Database },
  host_relationship: { label: 'Project relationship', icon: Link2 },
  host_permission: { label: 'Project permission', icon: KeyRound },
  host_function: { label: 'Project function', icon: SquareFunction },
  host_run_service: { label: 'Project service', icon: Server },
  host_config: { label: 'Project configuration', icon: Cog },
  runbook: { label: 'Runbook', icon: ListChecks },
  example: { label: 'Example', icon: FileCode },
  manual: { label: 'Reference', icon: BookOpen },
};

export function sourceLabel(kind: SourceKind): string {
  return KINDS[kind]?.label ?? kind;
}

function linkOf(ref: string): URL | null {
  try {
    const url = new URL(ref);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

function SourceChip({ source }: { source: PageSource }) {
  const kind = KINDS[source.kind] ?? { label: source.kind, icon: BookOpen };
  const Icon = kind.icon;
  const url = linkOf(source.ref);
  const text = url
    ? `${url.hostname}${url.pathname}`.replace(/\/$/, '')
    : source.ref;
  const generated = source.generated_at
    ? `Generated ${new Date(source.generated_at).toLocaleDateString()}`
    : null;
  const title = [source.ref, generated].filter(Boolean).join(' · ');
  const body = (
    <>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="font-medium">{kind.label}</span>
      <span className="truncate text-muted-foreground">{text}</span>
    </>
  );
  const className =
    'inline-flex max-w-full items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-xs';
  return url ? (
    <a
      href={url.href}
      target="_blank"
      rel="noreferrer"
      title={title}
      className={`${className} transition-colors hover:border-primary/50 hover:bg-accent`}
    >
      {body}
    </a>
  ) : (
    <span title={title} className={className}>
      {body}
    </span>
  );
}

export function Provenance({ sources }: { sources: PageSource[] }) {
  if (sources.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="sources-heading" className="mt-12">
      <h2
        id="sources-heading"
        className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
      >
        Sources
      </h2>
      <ul className="flex flex-wrap gap-2">
        {sources.map((source) => (
          <li key={source.id} className="max-w-full">
            <SourceChip source={source} />
          </li>
        ))}
      </ul>
    </section>
  );
}

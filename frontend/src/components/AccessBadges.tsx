import { Eye, Globe, KeyRound, Lock, PencilLine, Users } from 'lucide-react';
import type { PageStatus, Visibility } from '@/graphql/types';
import { Badge } from './ui/badge';

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  public: 'Public',
  external: 'Signed-in users',
  internal: 'Internal',
};

export const VISIBILITY_HINTS: Record<Visibility, string> = {
  public: 'Anyone, signed in or not',
  external: 'Anyone who is signed in',
  internal: 'Staff and editors only',
};

const VISIBILITY_ICONS = { public: Globe, external: Users, internal: Lock };

export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  const Icon = VISIBILITY_ICONS[visibility];
  const tone =
    visibility === 'public'
      ? 'neutral'
      : visibility === 'external'
        ? 'info'
        : 'warning';
  return (
    <Badge tone={tone} title={VISIBILITY_HINTS[visibility]}>
      <Icon aria-hidden />
      {VISIBILITY_LABELS[visibility]}
    </Badge>
  );
}

export function ScopeBadge({ name }: { name: string }) {
  return (
    <Badge tone="accent" title={`Only for people with ${name} access`}>
      <KeyRound aria-hidden />
      {name}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: PageStatus }) {
  return status === 'draft' ? (
    <Badge tone="warning">
      <PencilLine aria-hidden />
      Draft
    </Badge>
  ) : (
    <Badge tone="success">
      <Eye aria-hidden />
      Published
    </Badge>
  );
}

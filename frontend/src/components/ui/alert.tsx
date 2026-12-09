import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type * as React from 'react';
import { cn } from '@/lib/utils';

const tones = {
  error: {
    icon: CircleAlert,
    className: 'border-destructive/40 bg-destructive/10 text-destructive',
  },
  success: {
    icon: CircleCheck,
    className:
      'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  info: {
    icon: Info,
    className: 'border-border bg-muted/60 text-foreground',
  },
};

export function Alert({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: keyof typeof tones;
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const { icon: Icon, className: toneClass } = tones[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex gap-3 rounded-lg border px-4 py-3 text-sm',
        toneClass,
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="grid gap-1">
        {title ? <p className="font-medium">{title}</p> : null}
        {children ? <div className="opacity-90">{children}</div> : null}
      </div>
    </div>
  );
}

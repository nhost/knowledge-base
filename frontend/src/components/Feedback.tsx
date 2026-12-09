import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { MyFeedback, SubmitFeedback } from '@/graphql/operations';
import { errorMessage } from '@/lib/errors';
import { useKb, useOperation } from '@/lib/kb';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Textarea } from './ui/fields';

function Choice({
  helpful,
  selected,
  disabled,
  onClick,
}: {
  helpful: boolean;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const Icon = helpful ? ThumbsUp : ThumbsDown;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        'inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        selected
          ? 'border-primary bg-primary/10 text-primary'
          : 'bg-background hover:border-foreground/30 hover:bg-accent',
      )}
    >
      <Icon className="size-4" aria-hidden />
      {helpful ? 'Yes' : 'No'}
    </button>
  );
}

export function Feedback({ pageId }: { pageId: string }) {
  const { viewer, request } = useKb();
  const location = useLocation();
  const access = viewer.access;
  const existing = useOperation(
    MyFeedback,
    { pageId, userId: access?.userId ?? '' },
    { skip: !access },
  );
  const [helpful, setHelpful] = useState<boolean | null>(null);
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askedSignIn, setAskedSignIn] = useState(false);
  const touched = useRef(false);

  useEffect(() => {
    if (touched.current) {
      return;
    }
    const row = existing.data?.page_feedback[0];
    setHelpful(row ? row.helpful : null);
    setComment(row?.comment ?? '');
    setSent(Boolean(row));
  }, [existing.data]);

  const save = async (value: boolean, text: string) => {
    setSaving(true);
    setError(null);
    try {
      await request(SubmitFeedback, {
        pageId,
        helpful: value,
        comment: text.trim() || null,
      });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const choose = (value: boolean) => {
    if (!access) {
      setAskedSignIn(true);
      return;
    }
    touched.current = true;
    setHelpful(value);
    setSent(false);
    void save(value, comment);
  };

  const submitComment = (event: FormEvent) => {
    event.preventDefault();
    if (helpful !== null) {
      void save(helpful, comment);
    }
  };

  const next = encodeURIComponent(`${location.pathname}${location.search}`);

  return (
    <section
      aria-labelledby="feedback-heading"
      className="mt-12 rounded-xl border bg-card px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="feedback-heading" className="text-sm font-medium">
          Was this page helpful?
        </h2>
        <div className="flex gap-2">
          <Choice
            helpful
            selected={helpful === true}
            disabled={saving}
            onClick={() => choose(true)}
          />
          <Choice
            helpful={false}
            selected={helpful === false}
            disabled={saving}
            onClick={() => choose(false)}
          />
        </div>
      </div>

      {askedSignIn && !access ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {viewer.signedIn ? (
            'Your account cannot send feedback here.'
          ) : (
            <>
              <Link
                to={`/signin?next=${next}`}
                className="font-medium text-primary hover:underline"
              >
                Sign in
              </Link>{' '}
              to send feedback.
            </>
          )}
        </p>
      ) : null}

      {access && helpful !== null ? (
        <form onSubmit={submitComment} className="mt-4 grid gap-3">
          <label
            htmlFor="feedback-comment"
            className="text-sm text-muted-foreground"
          >
            {helpful
              ? 'Glad it helped. Anything we could add?'
              : 'Sorry about that. What was missing or wrong?'}
          </label>
          <Textarea
            id="feedback-comment"
            rows={3}
            value={comment}
            onChange={(event) => {
              setComment(event.target.value);
              setSent(false);
            }}
            placeholder="Optional"
          />
          <div className="flex items-center gap-3">
            <Button type="submit" size="sm" variant="outline" disabled={saving}>
              {saving ? 'Sending…' : 'Send comment'}
            </Button>
            {sent && !saving ? (
              <span
                role="status"
                className="text-sm text-emerald-600 dark:text-emerald-400"
              >
                Thanks for your feedback.
              </span>
            ) : null}
          </div>
        </form>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Could not save your feedback: {error}
        </p>
      ) : null}
    </section>
  );
}

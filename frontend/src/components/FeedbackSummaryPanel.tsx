import { MessageSquare, ThumbsDown, ThumbsUp } from 'lucide-react';
import { FeedbackSummary } from '@/graphql/operations';
import { useOperation } from '@/lib/kb';

export function FeedbackSummaryPanel({ pageId }: { pageId: string }) {
  const { data, error } = useOperation(FeedbackSummary, { pageId });

  if (error) {
    return (
      <p role="alert" className="mt-6 text-sm text-destructive">
        Could not load feedback: {error}
      </p>
    );
  }
  if (!data) {
    return null;
  }
  const helpful = data.helpful.aggregate?.count ?? 0;
  const notHelpful = data.notHelpful.aggregate?.count ?? 0;

  return (
    <section
      aria-labelledby="feedback-summary-heading"
      className="mt-6 rounded-xl border border-dashed px-5 py-4"
    >
      <h2
        id="feedback-summary-heading"
        className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
      >
        Reader feedback
      </h2>
      <div className="mt-2 flex gap-5 text-sm">
        <span className="inline-flex items-center gap-1.5">
          <ThumbsUp className="size-4 text-emerald-600" aria-hidden />
          {helpful} helpful
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ThumbsDown className="size-4 text-rose-600" aria-hidden />
          {notHelpful} not helpful
        </span>
      </div>
      {data.comments.length > 0 ? (
        <ul className="mt-3 space-y-2 text-sm">
          {data.comments.map((item) => (
            <li key={item.id} className="flex gap-2 text-muted-foreground">
              <MessageSquare className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{item.comment}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

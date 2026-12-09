import { type RefObject, useEffect, useState } from 'react';

interface Heading {
  id: string;
  text: string;
  level: number;
}

export function TableOfContents({
  articleRef,
  contentKey,
}: {
  articleRef: RefObject<HTMLElement | null>;
  contentKey: string;
}) {
  const [headings, setHeadings] = useState<Heading[]>([]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-read the headings when the content changes
  useEffect(() => {
    const nodes =
      articleRef.current?.querySelectorAll(
        '.prose-kb h2[id], .prose-kb h3[id]',
      ) ?? [];
    setHeadings(
      Array.from(nodes, (node) => ({
        id: node.id,
        text: node.textContent ?? '',
        level: node.tagName === 'H3' ? 3 : 2,
      })),
    );
  }, [articleRef, contentKey]);

  if (headings.length < 2) {
    return null;
  }

  return (
    <nav aria-label="On this page" className="text-sm">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        On this page
      </p>
      <ul className="space-y-2 border-l">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              className={
                heading.level === 3
                  ? '-ml-px block border-l border-transparent pl-6 text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                  : '-ml-px block border-l border-transparent pl-3 text-muted-foreground hover:border-foreground/30 hover:text-foreground'
              }
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import { Link } from 'react-router';
import remarkGfm from 'remark-gfm';
import { slugify } from '@/lib/slug';
import { cn } from '@/lib/utils';

interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function textOf(node: HastNode | undefined): string {
  if (!node) {
    return '';
  }
  if (node.type === 'text') {
    return node.value ?? '';
  }
  return (node.children ?? []).map(textOf).join('');
}

function languageOf(node: HastNode | undefined): string | null {
  const code = node?.children?.find((child) => child.tagName === 'code');
  const classes = code?.properties?.['className'];
  const list = Array.isArray(classes) ? classes : [];
  for (const name of list) {
    if (typeof name === 'string' && name.startsWith('language-')) {
      return name.slice('language-'.length);
    }
  }
  return null;
}

function CodeBlock({ node }: { node: HastNode | undefined }) {
  const [copied, setCopied] = useState(false);
  const language = languageOf(node);
  const code = textOf(node).replace(/\n$/, '');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="not-prose group relative my-6 overflow-hidden rounded-lg border bg-muted/50">
      <div className="flex items-center justify-between border-b bg-muted/60 px-4 py-1.5 text-xs text-muted-foreground">
        <span className="font-mono">{language ?? 'text'}</span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 hover:bg-background hover:text-foreground"
          aria-label={copied ? 'Copied' : 'Copy code'}
        >
          {copied ? (
            <Check className="size-3.5" aria-hidden />
          ) : (
            <Copy className="size-3.5" aria-hidden />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[0.8125rem] leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function headingId(node: HastNode | undefined, seen: Map<string, number>) {
  const base = slugify(textOf(node)) || 'section';
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

function isExternal(href: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(href);
}

export function Markdown({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  const seen = new Map<string, number>();

  const components: Components = {
    h2: ({ node, children: content }) => (
      <h2 id={headingId(node as HastNode, seen)}>{content}</h2>
    ),
    h3: ({ node, children: content }) => (
      <h3 id={headingId(node as HastNode, seen)}>{content}</h3>
    ),
    pre: ({ node }) => <CodeBlock node={node as HastNode} />,
    table: ({ children: content }) => (
      <div className="not-prose my-6 overflow-x-auto rounded-lg border">
        <table className="w-full border-collapse text-sm [&_td]:border-t [&_td]:px-3 [&_td]:py-2 [&_th]:bg-muted/60 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold">
          {content}
        </table>
      </div>
    ),
    a: ({ href, children: content }) => {
      if (!href) {
        return <span>{content}</span>;
      }
      if (href.startsWith('/')) {
        return <Link to={href}>{content}</Link>;
      }
      return isExternal(href) ? (
        <a href={href} target="_blank" rel="noreferrer">
          {content}
        </a>
      ) : (
        <a href={href}>{content}</a>
      );
    },
  };

  return (
    <div className={cn('prose-kb', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

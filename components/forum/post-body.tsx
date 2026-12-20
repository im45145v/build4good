import Link from 'next/link';
import type { ReactNode } from 'react';
import { parseMarkdownLite, type Inline } from '@/components/project/markdown-lite-parse';
import { splitMentions } from '@/lib/forum/mentions';

function text(value: string, key: string | number): ReactNode {
  return splitMentions(value).map((part, i) =>
    part.type === 'mention' ? (
      <Link
        key={`${key}-${i}`}
        href={`/u/${part.handle}`}
        className="rounded bg-primary-soft px-1 font-medium text-primary-soft-foreground no-underline hover:underline"
      >
        @{part.handle}
      </Link>
    ) : (
      <span key={`${key}-${i}`}>{part.value}</span>
    )
  );
}

function renderInline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, i) => {
    switch (node.type) {
      case 'text':
        return text(node.value, i);
      case 'br':
        return <br key={i} />;
      case 'bold':
        return (
          <strong key={i} className="font-semibold text-foreground">
            {renderInline(node.children)}
          </strong>
        );
      case 'italic':
        return <em key={i}>{renderInline(node.children)}</em>;
      case 'code':
        return (
          <code key={i} className="rounded border border-border bg-sunken px-1 py-0.5 font-mono text-[0.85em]">
            {node.value}
          </code>
        );
      case 'link':
        return (
          <a
            key={i}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="break-words text-primary underline underline-offset-2"
          >
            {node.value}
          </a>
        );
    }
  });
}

/** markdown-lite with @mentions linked to member profiles. Never injects raw HTML. */
export default function PostBody({ text: source, className }: { text: string; className?: string }) {
  const nodes = parseMarkdownLite(source);
  return (
    <div className={className ?? 'prose-b4g'}>
      {nodes.map((node, i) => {
        if (node.type === 'paragraph')
          return (
            <p key={i} className="break-words">
              {renderInline(node.children)}
            </p>
          );
        const Tag = node.ordered ? 'ol' : 'ul';
        return (
          <Tag key={i}>
            {node.items.map((item, j) => (
              <li key={j} className="break-words">
                {renderInline(item)}
              </li>
            ))}
          </Tag>
        );
      })}
    </div>
  );
}

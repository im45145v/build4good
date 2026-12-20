import type { ReactNode } from 'react';
import {
  parseMarkdownLite,
  type Inline,
} from '@/components/project/markdown-lite-parse';

function renderInline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, i) => {
    switch (node.type) {
      case 'text':
        return node.value;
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
          <code
            key={i}
            className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]"
          >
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
            className="break-words text-primary underline-offset-2 hover:underline"
          >
            {node.value}
          </a>
        );
    }
  });
}

/** Safe renderer: builds React elements from an AST, never raw HTML. */
export default function MarkdownLite({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const nodes = parseMarkdownLite(text);
  return (
    <div className={className ?? 'space-y-3'}>
      {nodes.map((node, i) => {
        if (node.type === 'paragraph')
          return (
            <p key={i} className="break-words">
              {renderInline(node.children)}
            </p>
          );
        const Tag = node.ordered ? 'ol' : 'ul';
        return (
          <Tag
            key={i}
            className={
              node.ordered
                ? 'list-decimal space-y-1 pl-5'
                : 'list-disc space-y-1 pl-5'
            }
          >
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

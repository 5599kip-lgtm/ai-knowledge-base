import React from 'react';

/**
 * Render inline markdown (**bold**, `code`, [[wiki-links]], and URLs) into React nodes.
 */
export function renderInlineMarkdown(text, onJump, keyPrefix = 'in') {
  const tokenRegex = /(\[\[[^\]]+\]\]|`[^`]+`|\*\*[^*]+\*\*|https?:\/\/[^\s)<>]+)/g;
  const parts = String(text || '').split(tokenRegex);

  return parts.map((part, i) => {
    if (!part) return null;

    const wikiMatch = part.match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/);
    if (wikiMatch) {
      const slug = wikiMatch[1].trim();
      const label = (wikiMatch[2] || wikiMatch[1]).trim();
      if (onJump) {
        return (
          <button
            key={`${keyPrefix}-${i}`}
            type="button"
            className="wiki-link-btn"
            onClick={(e) => {
              e.stopPropagation();
              onJump(slug);
            }}
          >
            {label}
          </button>
        );
      }
      return (
        <span key={`${keyPrefix}-${i}`} className="wiki-link-static">
          {label}
        </span>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      const inner = part.slice(1, -1).trim();
      if (/^https?:\/\/\S+$/.test(inner)) {
        return (
          <a
            key={`${keyPrefix}-${i}`}
            href={inner}
            target="_blank"
            rel="noopener noreferrer"
            className="md-ext-link"
            onClick={(e) => e.stopPropagation()}
          >
            <code className="md-inline-code">{inner}</code>
          </a>
        );
      }
      return (
        <code key={`${keyPrefix}-${i}`} className="md-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={`${keyPrefix}-${i}`}>
          {renderInlineMarkdown(part.slice(2, -2), onJump, `${keyPrefix}-b-${i}`)}
        </strong>
      );
    }

    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={`${keyPrefix}-${i}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="md-ext-link"
          onClick={(e) => e.stopPropagation()}
        >
          {part}
        </a>
      );
    }

    return <React.Fragment key={`${keyPrefix}-${i}`}>{part}</React.Fragment>;
  });
}

/**
 * Parse markdown text into blocks: fenced code blocks, headings, ul/ol lists, and paragraphs.
 */
export function MarkdownContent({ content, onJump }) {
  const lines = String(content || '').split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      blocks.push({ type: 'code', lang, text: codeLines.join('\n') });
      continue;
    }

    // Blank line
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] });
      i++;
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (collect consecutive non-special lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'p', text: paraLines.join(' ') });
  }

  return (
    <div className="md-content">
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return (
            <pre key={idx} className="md-code-block">
              <code>{block.text}</code>
            </pre>
          );
        }
        if (block.type === 'heading') {
          return (
            <h4 key={idx} className="md-subheading">
              {renderInlineMarkdown(block.text, onJump, `h-${idx}`)}
            </h4>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="md-list">
              {block.items.map((item, j) => (
                <li key={j}>{renderInlineMarkdown(item, onJump, `ul-${idx}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={idx} className="md-list">
              {block.items.map((item, j) => (
                <li key={j}>{renderInlineMarkdown(item, onJump, `ol-${idx}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(block.text, onJump, `p-${idx}`)}</p>;
      })}
    </div>
  );
}

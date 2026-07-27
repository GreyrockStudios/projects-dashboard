import React from 'react';

/**
 * Lightweight markdown renderer — no external deps.
 * Handles: # ## ### headings, **bold**, *italic*, `code`, ```fenced```, - lists, [links](url), line breaks.
 * Designed for plan content (not full CommonMark).
 */
export default function Markdown({ source }: { source: string }) {
  if (!source || !source.trim()) {
    return <p className="text-slate-500 italic text-sm">No plan yet.</p>;
  }

  const lines = source.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;
  let listBuffer: string[] = [];
  let listKey = 0;

  function flushList() {
    if (listBuffer.length > 0) {
      elements.push(
        <ul key={`ul-${listKey++}`} className="list-disc list-inside space-y-1 my-2 text-sm text-slate-300">
          {listBuffer.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      listBuffer = [];
    }
  }

  function renderInline(text: string): React.ReactNode {
    // Process: **bold**, *italic*, `code`, [text](url)
    const parts: React.ReactNode[] = [];
    let remaining = text;
    let key = 0;

    const patterns: Array<{ re: RegExp; render: (match: RegExpMatchArray) => React.ReactNode }> = [
      {
        re: /\*\*(.+?)\*\*/,
        render: (m) => <strong key={key++} className="text-slate-100">{m[1]}</strong>,
      },
      {
        re: /\*(.+?)\*/,
        render: (m) => <em key={key++} className="text-slate-200">{m[1]}</em>,
      },
      {
        re: /`(.+?)`/,
        render: (m) => (
          <code key={key++} className="bg-slate-700 text-blue-300 px-1 py-0.5 rounded text-xs font-mono">
            {m[1]}
          </code>
        ),
      },
      {
        re: /\[([^\]]+)\]\(([^)]+)\)/,
        render: (m) => (
          <a key={key++} href={m[2]} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
            {m[1]}
          </a>
        ),
      },
    ];

    // Apply patterns iteratively — order matters
    let depth = 0;
    while (remaining.length > 0 && depth < 30) {
      depth++;
      let earliest: { start: number; match: RegExpMatchArray; renderer: (m: RegExpMatchArray) => React.ReactNode } | null = null;
      for (const p of patterns) {
        const m = remaining.match(p.re);
        if (m && m.index !== undefined && (earliest === null || m.index < earliest.start)) {
          earliest = { start: m.index, match: m, renderer: p.render };
        }
      }
      if (!earliest) break;
      if (earliest.start > 0) {
        parts.push(remaining.slice(0, earliest.start));
      }
      parts.push(earliest.renderer(earliest.match));
      remaining = remaining.slice(earliest.start + earliest.match[0].length);
    }
    if (remaining.length > 0) parts.push(remaining);
    return parts;
  }

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      flushList();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      elements.push(
        <pre key={`code-${i}`} className="bg-slate-900 border border-slate-700 rounded p-3 my-2 overflow-x-auto">
          <code className="text-xs text-slate-300 font-mono">{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Headings
    if (line.startsWith('### ')) {
      flushList();
      elements.push(<h4 key={i} className="text-sm font-semibold text-slate-200 mt-3 mb-1">{line.slice(4)}</h4>);
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      flushList();
      elements.push(<h3 key={i} className="text-base font-semibold text-slate-100 mt-4 mb-1.5">{line.slice(3)}</h3>);
      i++;
      continue;
    }
    if (line.startsWith('# ')) {
      flushList();
      elements.push(<h2 key={i} className="text-lg font-bold text-slate-100 mt-4 mb-2">{line.slice(2)}</h2>);
      i++;
      continue;
    }

    // List item
    if (line.match(/^[\s]*[-*]\s/)) {
      listBuffer.push(line.replace(/^[\s]*[-*]\s/, ''));
      i++;
      continue;
    }

    // Empty line
    if (line.trim() === '') {
      flushList();
      i++;
      continue;
    }

    // Paragraph
    flushList();
    elements.push(<p key={i} className="text-sm text-slate-300 my-1.5">{renderInline(line)}</p>);
    i++;
  }

  flushList();

  return <div className="markdown-content">{elements}</div>;
}
'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import { DOCS_MARKDOWN } from '@/modules/docs/content';

/* ---------- tiny Markdown renderer (headings, lists, tables, quotes, bold/italic/code) ---------- */

function inline(text: string, keyBase: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyBase}_${i++}`;
    if (tok.startsWith('**')) out.push(<strong key={key} className="text-white font-semibold">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith('`')) out.push(<code key={key} className="px-1 py-0.5 rounded bg-white/[0.07] text-[0.9em] font-mono text-violet-200">{tok.slice(1, -1)}</code>);
    else out.push(<em key={key} className="text-zinc-300">{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function renderBlocks(md: string, keyBase: string): React.ReactNode[] {
  const lines = md.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let k = 0;
  const key = () => `${keyBase}_${k++}`;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith('### ')) {
      nodes.push(<h3 key={key()} className="text-[13px] font-semibold text-zinc-100 mt-5 mb-1.5">{inline(line.slice(4), key())}</h3>);
      i++;
      continue;
    }
    if (line.startsWith('> ')) {
      nodes.push(
        <div key={key()} className="my-3 px-3 py-2 rounded-lg border border-violet-400/25 bg-violet-400/[0.07] text-[12.5px] text-violet-100">
          {inline(line.slice(2), key())}
        </div>
      );
      i++;
      continue;
    }
    if (line.startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        const cells = lines[i].split('|').slice(1, -1).map((c) => c.trim());
        if (!cells.every((c) => /^-+$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      nodes.push(
        <div key={key()} className="my-3 overflow-hidden rounded-lg border border-[var(--mfx-border)]">
          <table className="w-full text-[12px]">
            <thead className="bg-white/[0.04]">
              <tr>{head.map((h, j) => <th key={j} className="text-left px-3 py-1.5 font-semibold text-zinc-300">{h}</th>)}</tr>
            </thead>
            <tbody>
              {body.map((r, ri) => (
                <tr key={ri} className="border-t border-[var(--mfx-border)]">
                  {r.map((c, ci) => (
                    <td key={ci} className={`px-3 py-1.5 ${ci === r.length - 1 ? 'font-mono text-[11px] text-violet-200' : 'text-zinc-300'}`}>{inline(c, `${keyBase}_t${ri}_${ci}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }
    if (/^- /.test(line) || /^\d+\. /.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\d+\. /.test(lines[i]) : /^- /.test(lines[i]))) {
        items.push(lines[i].replace(ordered ? /^\d+\. / : /^- /, ''));
        i++;
      }
      const Tag = ordered ? 'ol' : 'ul';
      nodes.push(
        <Tag key={key()} className={`my-2 space-y-1 pl-5 text-[12.5px] text-zinc-400 leading-relaxed ${ordered ? 'list-decimal' : 'list-disc'} marker:text-zinc-600`}>
          {items.map((it, j) => <li key={j}>{inline(it, `${keyBase}_l${j}`)}</li>)}
        </Tag>
      );
      continue;
    }
    // paragraph: merge consecutive text lines
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#|>|\||- |\d+\. )/.test(lines[i])) {
      para.push(lines[i]);
      i++;
    }
    nodes.push(<p key={key()} className="my-2 text-[12.5px] text-zinc-400 leading-relaxed">{inline(para.join(' '), key())}</p>);
  }
  return nodes;
}

interface Chapter {
  id: string;
  title: string;
  body: string;
}

function parseChapters(md: string): { intro: string; title: string; chapters: Chapter[] } {
  const parts = md.split(/\n(?=## )/);
  const head = parts[0];
  const titleLine = head.split('\n').find((l) => l.startsWith('# ')) || '# Documentation';
  const intro = head.replace(titleLine, '').trim();
  const chapters = parts.slice(1).map((p) => {
    const [first, ...rest] = p.split('\n');
    const title = first.replace(/^## /, '').trim();
    return { id: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title, body: rest.join('\n') };
  });
  return { intro, title: titleLine.replace(/^# /, ''), chapters };
}

/** In-app documentation reader. Opens with the book button in the header or the `motionfx-open-docs` event. */
export function DocsModal() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string>('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const doc = useMemo(() => parseChapters(DOCS_MARKDOWN), []);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('motionfx-open-docs', onOpen);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('motionfx-open-docs', onOpen);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const q = query.trim().toLowerCase();
  const visible = q ? doc.chapters.filter((c) => (c.title + '\n' + c.body).toLowerCase().includes(q)) : doc.chapters;

  // Highlight the chapter in view
  const onScroll = () => {
    const root = scrollRef.current;
    if (!root) return;
    const top = root.getBoundingClientRect().top;
    let current = visible[0]?.id || '';
    visible.forEach((c) => {
      const el = root.querySelector(`#doc-${c.id}`);
      if (el && el.getBoundingClientRect().top - top < 80) current = c.id;
    });
    setActive(current);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6" onClick={() => setOpen(false)}>
      <div
        className="w-full max-w-5xl h-[86vh] rounded-2xl border border-[var(--mfx-border)] bg-[#131316] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-[var(--mfx-border)] shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-300 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </span>
            <div>
              <div className="text-sm font-semibold text-white">{doc.title}</div>
              <div className="text-[11px] text-zinc-500">Everything the editor can do</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search the docs…"
                className="mfx-input w-56 pl-8 py-1.5 text-[12px]"
              />
            </div>
            <button type="button" onClick={() => setOpen(false)} className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer" title="Close (Esc)">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex">
          {/* Contents */}
          <nav className="w-56 shrink-0 border-r border-[var(--mfx-border)] overflow-y-auto py-3 px-2">
            <div className="px-2 pb-2 text-[9px] font-bold uppercase tracking-[0.14em] text-zinc-500">Contents</div>
            {visible.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => scrollRef.current?.querySelector(`#doc-${c.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className={`w-full text-left px-2.5 py-1.5 rounded-md text-[12px] transition cursor-pointer ${
                  active === c.id ? 'bg-violet-500/15 text-white' : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                }`}
              >
                {c.title}
              </button>
            ))}
            {visible.length === 0 && <div className="px-2.5 text-[11px] text-zinc-500">No matches</div>}
          </nav>

          {/* Content */}
          <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto px-8 py-6">
            {!q && <div className="max-w-2xl">{renderBlocks(doc.intro, 'intro')}</div>}
            {visible.map((c) => (
              <section key={c.id} id={`doc-${c.id}`} className="max-w-2xl pt-4 pb-6 border-b border-[var(--mfx-border)] last:border-0 scroll-mt-4">
                <h2 className="text-[17px] font-semibold text-white tracking-tight">{c.title}</h2>
                {renderBlocks(c.body, c.id)}
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

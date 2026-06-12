// Search across files, summaries, flashcards, and quizzes.

import { useMemo, useState } from 'react';
import { useStore } from '../state/store';

interface Hit {
  kind: 'file' | 'summary' | 'card' | 'quiz';
  title: string;
  snippet: string;
  fileId: string;
  tab: 'overview' | 'summary' | 'cards' | 'quiz';
}

function snippet(text: string, q: string): string {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i === -1) return text.slice(0, 120);
  const start = Math.max(0, i - 50);
  return (start > 0 ? '…' : '') + text.slice(start, i + q.length + 70) + '…';
}

export default function Search() {
  const { files, summaries, decks, quizzes, setView } = useStore();
  const [q, setQ] = useState('');

  const hits = useMemo<Hit[]>(() => {
    const query = q.trim().toLowerCase();
    if (query.length < 2) return [];
    const out: Hit[] = [];
    const matches = (s?: string) => s !== undefined && s.toLowerCase().includes(query);
    const fileName = (id: string) => files.find((f) => f.id === id)?.name ?? '';

    for (const f of files) {
      if (matches(f.name) || matches(f.coursePath.join(' ')) || matches(f.tags.join(' ')) || matches(f.textContent)) {
        out.push({
          kind: 'file',
          title: f.name,
          snippet: matches(f.textContent) ? snippet(f.textContent!, query) : f.coursePath.join(' › '),
          fileId: f.id,
          tab: 'overview',
        });
      }
    }
    for (const s of summaries) {
      if (matches(s.title) || matches(s.content)) {
        out.push({ kind: 'summary', title: `${s.title} (${fileName(s.fileId)})`, snippet: snippet(s.content, query), fileId: s.fileId, tab: 'summary' });
      }
    }
    for (const d of decks) {
      for (const c of d.cards) {
        if (matches(c.front) || matches(c.back) || matches(c.tags.join(' '))) {
          out.push({ kind: 'card', title: `${d.deckPath}`, snippet: `${snippet(c.front, query)} → ${c.back.slice(0, 80)}`, fileId: d.fileId, tab: 'cards' });
        }
      }
    }
    for (const z of quizzes) {
      for (const question of z.questions) {
        if (matches(question.question) || matches(question.topic)) {
          out.push({ kind: 'quiz', title: `${z.title} (${fileName(z.fileId)})`, snippet: snippet(question.question, query), fileId: z.fileId, tab: 'quiz' });
        }
      }
    }
    return out.slice(0, 60);
  }, [q, files, summaries, decks, quizzes]);

  const ICON: Record<Hit['kind'], string> = { file: '📄', summary: '📋', card: '🃏', quiz: '❓' };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Search</h1>
          <div className="sub">Across all notes, summaries, flashcards and quizzes</div>
        </div>
      </div>
      <input
        type="text"
        autoFocus
        placeholder="Search everything…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        style={{ fontSize: 16, padding: '13px 16px', marginBottom: 18 }}
      />
      {q.trim().length >= 2 && hits.length === 0 && <div className="empty">No matches for “{q}”.</div>}
      <div className="col">
        {hits.map((h, i) => (
          <button
            key={i}
            className="card hover"
            style={{ textAlign: 'left', width: '100%' }}
            onClick={() => setView({ name: 'file', fileId: h.fileId, tab: h.tab })}
          >
            <div style={{ fontWeight: 600, fontSize: 14 }}>{ICON[h.kind]} {h.title}</div>
            <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{h.snippet}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

// Summaries: pick a mode, stream the result, save/export.

import { useEffect, useRef, useState } from 'react';
import type { StudyFile, Summary, SummaryMode } from '../lib/types';
import { SUMMARY_MODES, uid } from '../lib/types';
import { generateSummary } from '../lib/ai/generate';
import { describeError } from '../lib/ai/client';
import { useStore } from '../state/store';
import { Markdown } from '../lib/markdown';
import { downloadText } from '../lib/files';

function makeSummary(fileId: string, mode: SummaryMode, content: string): Summary {
  return {
    id: uid(),
    fileId,
    mode,
    title: `${SUMMARY_MODES.find((m) => m.id === mode)!.label} — ${new Date().toLocaleDateString()}`,
    content,
    createdAt: Date.now(),
  };
}

export default function SummaryTab({ file }: { file: StudyFile }) {
  const { summaries, saveSummary, removeSummary } = useStore();
  const mine = summaries
    .filter((s) => s.fileId === file.id)
    .sort((a, b) => b.createdAt - a.createdAt);

  const [busyMode, setBusyMode] = useState<SummaryMode | null>(null);
  const [streaming, setStreaming] = useState('');
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(mine[0]?.id ?? null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function run(mode: SummaryMode) {
    setBusyMode(mode);
    setStreaming('');
    setError('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const text = await generateSummary(file, mode, setStreaming, ctrl.signal);
      const summary = makeSummary(file.id, mode, text);
      await saveSummary(summary);
      setOpenId(summary.id);
      setStreaming('');
    } catch (e) {
      if (!ctrl.signal.aborted) setError(describeError(e));
    } finally {
      setBusyMode(null);
    }
  }

  const open = mine.find((s) => s.id === openId);

  return (
    <div className="col">
      <div className="card">
        <h3>Generate a summary</h3>
        <div className="row">
          {SUMMARY_MODES.map((m) => (
            <button
              key={m.id}
              className="btn sm"
              title={m.hint}
              disabled={busyMode !== null}
              onClick={() => void run(m.id)}
            >
              {busyMode === m.id ? <span className="spinner" /> : null} {m.label}
            </button>
          ))}
          {busyMode && (
            <button className="btn ghost sm" onClick={() => abortRef.current?.abort()}>Stop</button>
          )}
        </div>
        {error && <p className="error-text" style={{ marginTop: 10 }}>{error}</p>}
      </div>

      {streaming && (
        <div className="card">
          <div className="muted" style={{ marginBottom: 8 }}><span className="pulse-dot" />Writing…</div>
          <Markdown source={streaming} />
        </div>
      )}

      {mine.length > 0 && (
        <div className="row">
          {mine.map((s) => (
            <span
              key={s.id}
              className={`chip ${openId === s.id ? 'on' : ''}`}
              onClick={() => setOpenId(s.id)}
            >
              {s.title}
            </span>
          ))}
        </div>
      )}

      {open && (
        <div className="card">
          <div className="row spread" style={{ marginBottom: 10 }}>
            <h3 style={{ margin: 0 }}>{open.title}</h3>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn ghost sm" onClick={() => void navigator.clipboard.writeText(open.content)}>Copy</button>
              <button className="btn ghost sm" onClick={() => downloadText(`${file.name}-summary.md`, open.content, 'text/markdown')}>.md</button>
              <button className="btn ghost sm" onClick={() => downloadText(`${file.name}-summary.txt`, open.content)}>.txt</button>
              <button className="btn ghost sm" onClick={() => window.print()} title="Use your browser's print dialog to save as PDF">PDF</button>
              <button
                className="btn ghost sm"
                style={{ color: 'var(--danger)' }}
                onClick={() => { void removeSummary(open.id); setOpenId(null); }}
              >
                Delete
              </button>
            </div>
          </div>
          <Markdown source={open.content} />
        </div>
      )}

      {mine.length === 0 && !streaming && (
        <div className="empty">No summaries yet. Pick a style above — equations, definitions and examples are always preserved.</div>
      )}
    </div>
  );
}

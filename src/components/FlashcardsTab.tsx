// Flashcards: generate by card type, quality-check (Anki QC mode), study with
// flip animation, edit, export to Anki (.txt / .csv / AnkiConnect).

import { useEffect, useRef, useState } from 'react';
import type { StudyFile, Deck, CardType, Flashcard } from '../lib/types';
import { CARD_TYPES, uid } from '../lib/types';
import { generateFlashcards, qualityCheckFlashcards } from '../lib/ai/generate';
import { describeError } from '../lib/ai/client';
import { deckToAnkiTxt, deckToCsv, ankiConnect } from '../lib/anki';
import { downloadText } from '../lib/files';
import { useStore } from '../state/store';
import { Markdown } from '../lib/markdown';

function defaultDeckPath(file: StudyFile): string {
  return file.coursePath.length
    ? file.coursePath.join('::')
    : file.name.replace(/\.[^.]+$/, '');
}

export default function FlashcardsTab({ file }: { file: StudyFile }) {
  const { decks, saveDeck, removeDeck, recordActivity } = useStore();
  const mine = decks.filter((d) => d.fileId === file.id).sort((a, b) => b.createdAt - a.createdAt);

  const [types, setTypes] = useState<CardType[]>([]);
  const [busy, setBusy] = useState<'gen' | 'qc' | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(mine[0]?.id ?? null);
  const [mode, setMode] = useState<'list' | 'study'>('list');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const open = mine.find((d) => d.id === openId) ?? null;

  async function generate() {
    setBusy('gen');
    setError('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const cards = await generateFlashcards(file, types, ctrl.signal);
      const deck: Deck = {
        id: uid(),
        fileId: file.id,
        deckPath: defaultDeckPath(file),
        cards,
        createdAt: Date.now(),
      };
      await saveDeck(deck);
      setOpenId(deck.id);
    } catch (e) {
      if (!ctrl.signal.aborted) setError(describeError(e));
    } finally {
      setBusy(null);
    }
  }

  async function runQc(deck: Deck) {
    setBusy('qc');
    setError('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const result = await qualityCheckFlashcards(file, deck.cards, ctrl.signal);
      await saveDeck({
        ...deck,
        cards: result.cards,
        qcReport: { summary: result.summary, issues: result.issues, checkedAt: Date.now() },
      });
    } catch (e) {
      if (!ctrl.signal.aborted) setError(describeError(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="col">
      <div className="card">
        <h3>Generate flashcards</h3>
        <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
          Pick card types (or none to let the AI choose what fits the material):
        </div>
        <div className="row" style={{ marginBottom: 14 }}>
          {CARD_TYPES.map((t) => (
            <span
              key={t.id}
              className={`chip ${types.includes(t.id) ? 'on' : ''}`}
              onClick={() => setTypes((prev) =>
                prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id],
              )}
            >
              {t.label}
            </span>
          ))}
        </div>
        <div className="row">
          <button className="btn primary" disabled={busy !== null} onClick={() => void generate()}>
            {busy === 'gen' ? <><span className="spinner" /> Generating…</> : '🃏 Generate deck'}
          </button>
          {busy && <button className="btn ghost sm" onClick={() => abortRef.current?.abort()}>Stop</button>}
        </div>
        {error && <p className="error-text" style={{ marginTop: 10 }}>{error}</p>}
      </div>

      {mine.length > 0 && (
        <div className="row">
          {mine.map((d) => (
            <span key={d.id} className={`chip ${openId === d.id ? 'on' : ''}`} onClick={() => { setOpenId(d.id); setMode('list'); }}>
              {d.deckPath} ({d.cards.length})
            </span>
          ))}
        </div>
      )}

      {open && (
        <DeckPanel
          deck={open}
          busy={busy}
          mode={mode}
          setMode={setMode}
          onQc={() => void runQc(open)}
          onSave={(d) => void saveDeck(d)}
          onDelete={() => { if (confirm('Delete this deck?')) { void removeDeck(open.id); setOpenId(null); } }}
          onReviewed={(n) => void recordActivity('reviews', n)}
        />
      )}

      {mine.length === 0 && (
        <div className="empty">
          No decks yet. Cards export to Anki with nested subdecks like <code>Physics::Electricity::Capacitors</code>.
        </div>
      )}
    </div>
  );
}

function DeckPanel({ deck, busy, mode, setMode, onQc, onSave, onDelete, onReviewed }: {
  deck: Deck;
  busy: 'gen' | 'qc' | null;
  mode: 'list' | 'study';
  setMode: (m: 'list' | 'study') => void;
  onQc: () => void;
  onSave: (d: Deck) => void;
  onDelete: () => void;
  onReviewed: (n: number) => void;
}) {
  const [ankiMsg, setAnkiMsg] = useState('');
  const [ankiBusy, setAnkiBusy] = useState(false);
  const [editingPath, setEditingPath] = useState(false);
  const [pathDraft, setPathDraft] = useState(deck.deckPath);

  async function sendToAnki() {
    setAnkiBusy(true);
    setAnkiMsg('');
    try {
      const { added, skipped } = await ankiConnect.addCards(deck.deckPath, deck.cards);
      setAnkiMsg(`✓ Added ${added} card(s) to "${deck.deckPath}" in Anki${skipped ? ` (${skipped} duplicates skipped)` : ''}. Use Anki's sync to push to AnkiWeb.`);
    } catch (e) {
      setAnkiMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setAnkiBusy(false);
    }
  }

  return (
    <div className="card">
      <div className="row spread" style={{ marginBottom: 12 }}>
        {editingPath ? (
          <div className="row" style={{ flex: 1 }}>
            <input
              type="text"
              value={pathDraft}
              style={{ maxWidth: 380 }}
              onChange={(e) => setPathDraft(e.target.value)}
            />
            <button className="btn sm primary" onClick={() => { onSave({ ...deck, deckPath: pathDraft.trim() || deck.deckPath }); setEditingPath(false); }}>Save</button>
            <button className="btn ghost sm" onClick={() => setEditingPath(false)}>Cancel</button>
          </div>
        ) : (
          <h3 style={{ margin: 0 }}>
            {deck.deckPath}{' '}
            <button className="btn ghost sm" onClick={() => { setPathDraft(deck.deckPath); setEditingPath(true); }}>✎ deck path</button>
          </h3>
        )}
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" onClick={() => setMode(mode === 'study' ? 'list' : 'study')}>
            {mode === 'study' ? '☰ Card list' : '▶ Study'}
          </button>
          <button className="btn sm" disabled={busy !== null} onClick={onQc} title="AI reviews every card for vagueness, duplicates, length and accuracy">
            {busy === 'qc' ? <><span className="spinner" /> Checking…</> : '✓ Anki QC mode'}
          </button>
          <button className="btn ghost sm" style={{ color: 'var(--danger)' }} onClick={onDelete}>Delete</button>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 14 }}>
        {deckToAnkiTxt(deck).map((f) => (
          <button key={f.name} className="btn sm" onClick={() => downloadText(f.name, f.content)}>
            ⬇ Anki .txt {f.name.includes('cloze') ? '(cloze)' : '(basic)'}
          </button>
        ))}
        <button className="btn sm" onClick={() => downloadText(`${deck.deckPath.replace(/::/g, '_')}.csv`, deckToCsv(deck), 'text/csv')}>⬇ .csv</button>
        <button className="btn sm" disabled={ankiBusy} onClick={() => void sendToAnki()}>
          {ankiBusy ? <span className="spinner" /> : '⚡'} Send to Anki (AnkiConnect)
        </button>
      </div>
      {ankiMsg && <p className={ankiMsg.startsWith('✓') ? 'ok-text' : 'error-text'} style={{ marginBottom: 12 }}>{ankiMsg}</p>}

      {deck.qcReport && (
        <div style={{ marginBottom: 14 }}>
          <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>
            <b>QC report</b> ({new Date(deck.qcReport.checkedAt).toLocaleString()}): {deck.qcReport.summary}
          </div>
          <div className="col" style={{ gap: 6 }}>
            {deck.qcReport.issues.map((iss, i) => (
              <div key={i} className="qc-issue">
                <b>Card {iss.cardIndex + 1}:</b> {iss.issue} — <i>{iss.suggestion}</i>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'study'
        ? <StudyMode cards={deck.cards} onReviewed={onReviewed} />
        : <CardList deck={deck} onSave={onSave} />}
    </div>
  );
}

function StudyMode({ cards, onReviewed }: { cards: Flashcard[]; onReviewed: (n: number) => void }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const seen = useRef(new Set<number>());

  if (cards.length === 0) return <div className="empty">Empty deck.</div>;
  const card = cards[Math.min(i, cards.length - 1)];

  function next(delta: number) {
    const ni = (i + delta + cards.length) % cards.length;
    if (!seen.current.has(i) && flipped) {
      seen.current.add(i);
      onReviewed(1);
    }
    setI(ni);
    setFlipped(false);
  }

  return (
    <div className="col" style={{ alignItems: 'center' }}>
      <div className="faint">Card {i + 1} / {cards.length} · click to flip</div>
      <div
        className={`study-card ${flipped ? 'flipped' : ''}`}
        style={{ width: 'min(620px, 100%)' }}
        onClick={() => setFlipped((f) => !f)}
      >
        <div className="inner">
          <div className="face"><Markdown source={card.front} /></div>
          <div className="face back"><Markdown source={card.back || '—'} /></div>
        </div>
      </div>
      <div className="row">
        <button className="btn sm" onClick={() => next(-1)}>← Prev</button>
        <button className="btn primary sm" onClick={() => next(1)}>Next →</button>
      </div>
      <div className="row" style={{ gap: 5 }}>
        {card.tags.map((t) => <span key={t} className="tag">{t}</span>)}
        <span className="faint">{card.type}</span>
      </div>
    </div>
  );
}

function CardList({ deck, onSave }: { deck: Deck; onSave: (d: Deck) => void }) {
  const [editing, setEditing] = useState<Flashcard | null>(null);

  return (
    <div className="col" style={{ gap: 8 }}>
      {deck.cards.map((c) => (
        <div key={c.id} className="card-row">
          <Markdown source={c.front} />
          <Markdown source={c.back || '—'} />
          <div className="col" style={{ gap: 4, alignItems: 'flex-end' }}>
            <span className="faint">{c.type}</span>
            <div className="row" style={{ gap: 4 }}>
              <button className="btn ghost sm" onClick={() => setEditing(c)}>✎</button>
              <button
                className="btn ghost sm"
                style={{ color: 'var(--danger)' }}
                onClick={() => onSave({ ...deck, cards: deck.cards.filter((x) => x.id !== c.id) })}
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      ))}

      {editing && (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginBottom: 14 }}>Edit card</h2>
            <label className="field"><span>Front</span>
              <textarea value={editing.front} onChange={(e) => setEditing({ ...editing, front: e.target.value })} />
            </label>
            <label className="field"><span>Back</span>
              <textarea value={editing.back} onChange={(e) => setEditing({ ...editing, back: e.target.value })} />
            </label>
            <label className="field"><span>Tags (comma separated)</span>
              <input
                type="text"
                value={editing.tags.join(', ')}
                onChange={(e) => setEditing({ ...editing, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })}
              />
            </label>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn ghost" onClick={() => setEditing(null)}>Cancel</button>
              <button
                className="btn primary"
                onClick={() => {
                  onSave({ ...deck, cards: deck.cards.map((x) => (x.id === editing.id ? editing : x)) });
                  setEditing(null);
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Tutor chat (teach mode) and screenshot explanation — both are conversations
// anchored to the file, with streaming responses and quick-action buttons.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { StudyFile, ChatSession, TeachLevel, ChatMsg } from '../lib/types';
import { uid } from '../lib/types';
import { chatTurn } from '../lib/ai/generate';
import { describeError } from '../lib/ai/client';
import { useStore } from '../state/store';
import { Markdown } from '../lib/markdown';

const LEVELS: { id: TeachLevel; label: string }[] = [
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
];

const TEACH_STARTER = 'Teach me this material step by step, starting from the beginning.';
const EXPLAIN_STARTER = 'Explain this screenshot clearly.';

const QUICK_ACTIONS: Record<'teach' | 'explain', string[]> = {
  teach: [
    'Make this easier',
    'Make this more detailed',
    'Give me a practice exercise',
    'Check my understanding with a question',
  ],
  explain: [
    'Make this easier',
    'Go deeper on the hardest part',
    'What should I memorise from this?',
    'Generate exam questions about this',
  ],
};

export default function ChatTab({ file, kind }: { file: StudyFile; kind: 'teach' | 'explain' }) {
  const { chats, saveChat } = useStore();
  const existing = useMemo(
    () => chats.filter((c) => c.fileId === file.id && c.kind === kind)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null,
    [chats, file.id, kind],
  );

  const [session, setSession] = useState<ChatSession>(() => existing ?? {
    id: uid(), fileId: file.id, kind, level: 'intermediate', messages: [], updatedAt: Date.now(),
  });
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [session.messages.length, streaming]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || streaming !== null) return;
    setError('');
    setInput('');

    const userMsg: ChatMsg = { role: 'user', content };
    const history = [...session.messages, userMsg];
    const draft = { ...session, messages: history, updatedAt: Date.now() };
    setSession(draft);
    setStreaming('');

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const reply = await chatTurn(file, kind, session.level, history, setStreaming, ctrl.signal);
      const finished: ChatSession = {
        ...draft,
        messages: [...history, { role: 'assistant', content: reply }],
        updatedAt: Date.now(),
      };
      setSession(finished);
      await saveChat(finished);
    } catch (e) {
      if (!ctrl.signal.aborted) setError(describeError(e));
      setSession((s) => ({ ...s, messages: s.messages.slice(0, -1) })); // drop unanswered turn
    } finally {
      setStreaming(null);
    }
  }

  const starter = kind === 'teach' ? TEACH_STARTER : EXPLAIN_STARTER;

  return (
    <div className="chat-pane">
      <div className="row spread" style={{ marginBottom: 10 }}>
        <div className="row">
          {kind === 'teach' && LEVELS.map((l) => (
            <span
              key={l.id}
              className={`chip ${session.level === l.id ? 'on' : ''}`}
              onClick={() => {
                const updated = { ...session, level: l.id };
                setSession(updated);
                if (updated.messages.length) void saveChat(updated);
              }}
            >
              {l.label}
            </span>
          ))}
        </div>
        <button
          className="btn ghost sm"
          onClick={() => setSession({ id: uid(), fileId: file.id, kind, level: session.level, messages: [], updatedAt: Date.now() })}
        >
          ↺ New session
        </button>
      </div>

      <div className="chat-scroll" ref={scrollRef}>
        {session.messages.length === 0 && streaming === null && (
          <div className="empty" style={{ margin: 'auto', maxWidth: 460 }}>
            {kind === 'teach'
              ? 'Your personal tutor for this file. It teaches step by step and checks your understanding as you go.'
              : 'Ask anything about this screenshot — notes, code, diagrams, whiteboards.'}
            <div style={{ marginTop: 14 }}>
              <button className="btn primary" onClick={() => void send(starter)}>
                {kind === 'teach' ? '🎓 Teach me this topic' : '🔍 Explain this screenshot'}
              </button>
            </div>
          </div>
        )}
        {session.messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {m.role === 'assistant' ? <Markdown source={m.content} /> : m.content}
          </div>
        ))}
        {streaming !== null && (
          <div className="bubble assistant">
            {streaming === ''
              ? <span className="muted"><span className="pulse-dot" />Thinking…</span>
              : <Markdown source={streaming} />}
          </div>
        )}
      </div>

      {error && <p className="error-text">{error}</p>}

      {session.messages.length > 0 && streaming === null && (
        <div className="row" style={{ paddingBottom: 8 }}>
          {QUICK_ACTIONS[kind].map((a) => (
            <span key={a} className="chip" onClick={() => void send(a)}>{a}</span>
          ))}
        </div>
      )}

      <div className="chat-input">
        <textarea
          value={input}
          placeholder={streaming !== null ? 'Tutor is writing…' : 'Type your answer or question… (Enter to send, Shift+Enter for newline)'}
          disabled={streaming !== null}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
        />
        {streaming !== null ? (
          <button className="btn" onClick={() => abortRef.current?.abort()}>Stop</button>
        ) : (
          <button className="btn primary" onClick={() => void send(input)}>Send</button>
        )}
      </div>
    </div>
  );
}

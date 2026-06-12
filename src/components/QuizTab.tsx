// Past-paper mode: generate exam-style questions, answer them, get harshly
// marked with per-question feedback and weak-topic tracking.

import { useEffect, useRef, useState } from 'react';
import type { StudyFile, Quiz, QuizAttempt } from '../lib/types';
import { uid } from '../lib/types';
import { generateQuiz, markQuiz } from '../lib/ai/generate';
import { describeError } from '../lib/ai/client';
import { useStore } from '../state/store';
import { Markdown } from '../lib/markdown';
import { downloadText } from '../lib/files';

export default function QuizTab({ file }: { file: StudyFile }) {
  const { quizzes, saveQuiz, removeQuiz, recordActivity } = useStore();
  const mine = quizzes.filter((q) => q.fileId === file.id).sort((a, b) => b.createdAt - a.createdAt);

  const [count, setCount] = useState(8);
  const [busy, setBusy] = useState<'gen' | 'mark' | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(mine[0]?.id ?? null);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [showResult, setShowResult] = useState<QuizAttempt | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const open = mine.find((q) => q.id === openId) ?? null;

  async function generate() {
    setBusy('gen');
    setError('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const { title, questions } = await generateQuiz(file, count, ctrl.signal);
      const quiz: Quiz = { id: uid(), fileId: file.id, title, questions, attempts: [], createdAt: Date.now() };
      await saveQuiz(quiz);
      setOpenId(quiz.id);
      setResponses({});
      setShowResult(null);
    } catch (e) {
      if (!ctrl.signal.aborted) setError(describeError(e));
    } finally {
      setBusy(null);
    }
  }

  async function submit(quiz: Quiz) {
    setBusy('mark');
    setError('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const result = await markQuiz(quiz.questions, responses, ctrl.signal);
      const attempt: QuizAttempt = {
        id: uid(),
        takenAt: Date.now(),
        answers: result.answers,
        score: result.answers.reduce((n, a) => n + a.awarded, 0),
        maxScore: quiz.questions.reduce((n, q) => n + q.marks, 0),
        weakTopics: result.weakTopics,
        overallFeedback: result.overallFeedback,
      };
      await saveQuiz({ ...quiz, attempts: [...quiz.attempts, attempt] });
      await recordActivity('quizzes');
      setShowResult(attempt);
    } catch (e) {
      if (!ctrl.signal.aborted) setError(describeError(e));
    } finally {
      setBusy(null);
    }
  }

  function quizToText(quiz: Quiz): string {
    return [
      quiz.title,
      '='.repeat(quiz.title.length),
      '',
      ...quiz.questions.flatMap((q, i) => [
        `Q${i + 1} [${q.marks} mark${q.marks === 1 ? '' : 's'}] (${q.topic})`,
        q.question,
        ...(q.options ? q.options.map((o, j) => `  ${String.fromCharCode(65 + j)}. ${o}`) : []),
        '',
      ]),
      '--- Model answers ---',
      ...quiz.questions.map((q, i) => `Q${i + 1}: ${q.answer}`),
    ].join('\n');
  }

  return (
    <div className="col">
      <div className="card">
        <h3>Generate exam questions</h3>
        <div className="row">
          <label className="row" style={{ gap: 8 }}>
            <span className="muted" style={{ fontSize: 13 }}>Questions:</span>
            <input
              type="number"
              min={3}
              max={25}
              value={count}
              style={{ width: 80 }}
              onChange={(e) => setCount(Number(e.target.value) || 8)}
            />
          </label>
          <button className="btn primary" disabled={busy !== null} onClick={() => void generate()}>
            {busy === 'gen' ? <><span className="spinner" /> Setting the paper…</> : '🔥 Test me harshly'}
          </button>
          {busy && <button className="btn ghost sm" onClick={() => abortRef.current?.abort()}>Stop</button>}
        </div>
        {error && <p className="error-text" style={{ marginTop: 10 }}>{error}</p>}
      </div>

      {mine.length > 0 && (
        <div className="row">
          {mine.map((q) => (
            <span
              key={q.id}
              className={`chip ${openId === q.id ? 'on' : ''}`}
              onClick={() => { setOpenId(q.id); setShowResult(null); setResponses({}); }}
            >
              {q.title} {q.attempts.length > 0 && `· best ${Math.max(...q.attempts.map((a) => a.score))}/${q.attempts[0].maxScore}`}
            </span>
          ))}
        </div>
      )}

      {open && !showResult && (
        <div className="card">
          <div className="row spread" style={{ marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>{open.title}</h3>
            <div className="row" style={{ gap: 6 }}>
              <button className="btn ghost sm" onClick={() => downloadText(`${open.title}.txt`, quizToText(open))}>⬇ Export paper</button>
              <button className="btn ghost sm" onClick={() => window.print()}>PDF</button>
              <button
                className="btn ghost sm"
                style={{ color: 'var(--danger)' }}
                onClick={() => { if (confirm('Delete this quiz?')) { void removeQuiz(open.id); setOpenId(null); } }}
              >
                Delete
              </button>
            </div>
          </div>

          <div className="col" style={{ gap: 18 }}>
            {open.questions.map((q, i) => (
              <div key={q.id}>
                <div className="row spread" style={{ marginBottom: 6 }}>
                  <b>Q{i + 1}.</b>
                  <span className="faint">{q.marks} mark{q.marks === 1 ? '' : 's'} · {q.topic}</span>
                </div>
                <Markdown source={q.question} />
                {q.type === 'mcq' && q.options ? (
                  <div className="col" style={{ gap: 6, marginTop: 8 }}>
                    {q.options.map((opt, j) => (
                      <div
                        key={j}
                        className={`option ${responses[q.id] === opt ? 'picked' : ''}`}
                        onClick={() => setResponses((r) => ({ ...r, [q.id]: opt }))}
                      >
                        <b>{String.fromCharCode(65 + j)}.</b> <Markdown source={opt} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <textarea
                    placeholder={q.type === 'coding' ? 'Write your code…' : 'Your answer (show your working for full method marks)…'}
                    value={responses[q.id] ?? ''}
                    style={{ marginTop: 8, fontFamily: q.type === 'coding' ? 'var(--mono)' : 'inherit' }}
                    onChange={(e) => setResponses((r) => ({ ...r, [q.id]: e.target.value }))}
                  />
                )}
              </div>
            ))}
          </div>

          <div className="row" style={{ marginTop: 18 }}>
            <button className="btn primary" disabled={busy !== null} onClick={() => void submit(open)}>
              {busy === 'mark' ? <><span className="spinner" /> Marking harshly…</> : 'Submit for marking'}
            </button>
          </div>
        </div>
      )}

      {open && showResult && (
        <div className="card">
          <div className="row spread">
            <h3>Results — {open.title}</h3>
            <button className="btn sm" onClick={() => { setShowResult(null); setResponses({}); }}>Retake</button>
          </div>
          <div className="row" style={{ margin: '12px 0', gap: 20 }}>
            <span className="score-ring">{showResult.score}/{showResult.maxScore}</span>
            <div className="muted" style={{ fontSize: 13.5, flex: 1, minWidth: 220 }}>{showResult.overallFeedback}</div>
          </div>
          {showResult.weakTopics.length > 0 && (
            <div className="row" style={{ marginBottom: 14 }}>
              <span className="muted" style={{ fontSize: 13 }}>Weak topics:</span>
              {showResult.weakTopics.map((t) => (
                <span key={t} className="chip static" style={{ borderColor: 'rgba(251,191,36,0.5)', color: 'var(--warn)' }}>▲ {t}</span>
              ))}
            </div>
          )}
          <div className="col" style={{ gap: 14 }}>
            {open.questions.map((q, i) => {
              const a = showResult.answers.find((x) => x.questionId === q.id);
              return (
                <div key={q.id} className="card" style={{ padding: 14 }}>
                  <div className="row spread" style={{ marginBottom: 6 }}>
                    <b>Q{i + 1}.</b>
                    <span style={{ color: a && a.awarded === q.marks ? 'var(--ok)' : a && a.awarded > 0 ? 'var(--warn)' : 'var(--danger)', fontWeight: 700 }}>
                      {a?.awarded ?? 0}/{q.marks}
                    </span>
                  </div>
                  <Markdown source={q.question} />
                  <div className="divider" />
                  <div style={{ fontSize: 13.5 }}>
                    <p><b className="muted">Your answer:</b> {a?.response || <i className="faint">blank</i>}</p>
                    <p><b className="muted">Feedback:</b> {a?.feedback}</p>
                    <p><b className="muted">Model answer:</b></p>
                    <Markdown source={q.answer} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mine.length === 0 && (
        <div className="empty">No quizzes yet. Questions are generated strictly from this file and marked like a strict examiner.</div>
      )}
    </div>
  );
}

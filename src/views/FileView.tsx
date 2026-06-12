// Per-file dashboard: overview + tabs for every AI feature on this file.

import { useStore, type FileTab } from '../state/store';
import SummaryTab from '../components/SummaryTab';
import FlashcardsTab from '../components/FlashcardsTab';
import QuizTab from '../components/QuizTab';
import ChatTab from '../components/ChatTab';

export default function FileView({ fileId, tab }: { fileId: string; tab: FileTab }) {
  const { files, summaries, decks, quizzes, setView } = useStore();
  const file = files.find((f) => f.id === fileId);

  if (!file) {
    return <div className="empty">This file no longer exists.</div>;
  }

  const tabs: { id: FileTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'summary', label: 'Summaries' },
    { id: 'cards', label: 'Flashcards' },
    { id: 'quiz', label: 'Quiz' },
    { id: 'tutor', label: 'Teach me' },
    ...(file.kind === 'image' ? [{ id: 'explain' as FileTab, label: 'Explain screenshot' }] : []),
  ];

  const fileSummaries = summaries.filter((s) => s.fileId === fileId);
  const fileDecks = decks.filter((d) => d.fileId === fileId);
  const fileQuizzes = quizzes.filter((q) => q.fileId === fileId);

  return (
    <div>
      <div className="page-head">
        <div>
          <div className="breadcrumb" style={{ marginBottom: 4 }}>
            <b style={{ cursor: 'pointer' }} onClick={() => setView({ name: 'library' })}>Library</b>
            {file.coursePath.map((p) => <span key={p}> › {p}</span>)}
          </div>
          <h1 style={{ wordBreak: 'break-word' }}>{file.name}</h1>
          <div className="sub">
            {(file.size / 1024).toFixed(0)} KB · added {new Date(file.addedAt).toLocaleDateString()}
            {file.tags.length > 0 && <> · {file.tags.map((t) => <span key={t} className="tag" style={{ marginRight: 4 }}>{t}</span>)}</>}
          </div>
        </div>
      </div>

      <div className="tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={`tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setView({ name: 'file', fileId, tab: t.id })}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="col">
          <div className="grid">
            <div className="card hover" onClick={() => setView({ name: 'file', fileId, tab: 'summary' })}>
              <div className="stat"><span className="num">{fileSummaries.length}</span><span className="lbl">Summaries</span></div>
            </div>
            <div className="card hover" onClick={() => setView({ name: 'file', fileId, tab: 'cards' })}>
              <div className="stat"><span className="num">{fileDecks.reduce((n, d) => n + d.cards.length, 0)}</span><span className="lbl">Flashcards</span></div>
            </div>
            <div className="card hover" onClick={() => setView({ name: 'file', fileId, tab: 'quiz' })}>
              <div className="stat"><span className="num">{fileQuizzes.length}</span><span className="lbl">Quizzes</span></div>
            </div>
          </div>

          <div className="card">
            <h3>Quick actions</h3>
            <div className="row">
              <button className="btn" onClick={() => setView({ name: 'file', fileId, tab: 'summary' })}>📋 Summarise this lecture like I missed it</button>
              <button className="btn" onClick={() => setView({ name: 'file', fileId, tab: 'cards' })}>🃏 Turn this into flashcards</button>
              <button className="btn" onClick={() => setView({ name: 'file', fileId, tab: 'tutor' })}>🎓 Teach me this topic</button>
              <button className="btn" onClick={() => setView({ name: 'file', fileId, tab: 'quiz' })}>🔥 Test me harshly</button>
              {file.kind === 'image' && (
                <button className="btn" onClick={() => setView({ name: 'file', fileId, tab: 'explain' })}>🔍 Explain this screenshot</button>
              )}
            </div>
          </div>

          <div className="card">
            <h3>Original file</h3>
            {file.kind === 'image' && file.dataBase64 && (
              <img
                src={`data:${file.mimeType};base64,${file.dataBase64}`}
                alt={file.name}
                style={{ maxWidth: '100%', borderRadius: 10, border: '1px solid var(--border)' }}
              />
            )}
            {file.kind === 'pdf' && file.dataBase64 && (
              <object
                data={`data:application/pdf;base64,${file.dataBase64}`}
                type="application/pdf"
                style={{ width: '100%', height: '60vh', borderRadius: 10 }}
              >
                <p className="muted">Your browser can’t preview PDFs inline.</p>
              </object>
            )}
            {file.textContent && (
              <pre style={{
                maxHeight: '50vh', overflow: 'auto', whiteSpace: 'pre-wrap',
                background: 'var(--bg-soft)', border: '1px solid var(--border)',
                borderRadius: 10, padding: 14, fontSize: 13, fontFamily: 'var(--mono)',
              }}>
                {file.textContent.slice(0, 20000)}
                {file.textContent.length > 20000 ? '\n… (truncated preview — the AI sees the full file)' : ''}
              </pre>
            )}
          </div>
        </div>
      )}

      {tab === 'summary' && <SummaryTab file={file} />}
      {tab === 'cards' && <FlashcardsTab file={file} />}
      {tab === 'quiz' && <QuizTab file={file} />}
      {tab === 'tutor' && <ChatTab file={file} kind="teach" />}
      {tab === 'explain' && <ChatTab file={file} kind="explain" />}
    </div>
  );
}

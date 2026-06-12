// Main dashboard: study stats + streak + heatmap + rewards, recent uploads,
// weak topics, revision suggestions.

import { useStore } from '../state/store';
import { computeStats } from '../lib/stats';
import { hasApiKey } from '../lib/ai/client';
import ProgressPanel from '../components/ProgressPanel';

export default function Dashboard() {
  const { files, decks, quizzes, summaries, activity, setView } = useStore();

  const totalCards = decks.reduce((n, d) => n + d.cards.length, 0);
  const stats = computeStats(activity);

  // Weak topics aggregated from all quiz attempts (latest first, deduped).
  const weakTopics: string[] = [];
  const attempts = quizzes
    .flatMap((q) => q.attempts.map((a) => ({ a, q })))
    .sort((x, y) => y.a.takenAt - x.a.takenAt);
  for (const { a } of attempts) {
    for (const t of a.weakTopics) {
      if (!weakTopics.includes(t)) weakTopics.push(t);
    }
  }

  const recent = files.slice(0, 6);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <div className="sub">Your study universe at a glance</div>
        </div>
        <button className="btn primary" onClick={() => setView({ name: 'library' })}>
          + Upload material
        </button>
      </div>

      {!hasApiKey() && (
        <div className="card" style={{ borderColor: 'rgba(251,191,36,0.4)', marginBottom: 16 }}>
          <b>Set your API key to unlock AI features.</b>{' '}
          <span className="muted">
            Summaries, flashcards, quizzes and tutoring need an Anthropic API key.
          </span>{' '}
          <button className="btn sm" style={{ marginLeft: 8 }} onClick={() => setView({ name: 'settings' })}>
            Open Settings
          </button>
        </div>
      )}

      <div className="grid" style={{ marginBottom: 16 }}>
        <div className="card"><div className="stat"><span className="num">{files.length}</span><span className="lbl">Files uploaded</span></div></div>
        <div className="card"><div className="stat"><span className="num">{totalCards}</span><span className="lbl">Flashcards in {decks.length} deck{decks.length === 1 ? '' : 's'}</span></div></div>
        <div className="card"><div className="stat"><span className="num">{quizzes.length}</span><span className="lbl">Quizzes generated</span></div></div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <ProgressPanel activity={activity} />
      </div>

      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <section className="card">
          <h3>Recent uploads</h3>
          {recent.length === 0 ? (
            <div className="empty">Nothing yet — upload your first notes from the Library.</div>
          ) : (
            <div className="col">
              {recent.map((f) => (
                <button
                  key={f.id}
                  className="card hover"
                  style={{ padding: '10px 14px', textAlign: 'left', width: '100%' }}
                  onClick={() => setView({ name: 'file', fileId: f.id, tab: 'overview' })}
                >
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{f.name}</div>
                  <div className="breadcrumb">
                    {f.coursePath.length ? f.coursePath.join(' › ') : 'Uncategorised'}
                    {' · '}{new Date(f.addedAt).toLocaleDateString()}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h3>Weak topics — revise these next</h3>
          {weakTopics.length === 0 ? (
            <div className="empty">
              Take a quiz on any file and your weak areas will show up here.
            </div>
          ) : (
            <ul style={{ paddingLeft: 18, margin: '6px 0' }}>
              {weakTopics.slice(0, 8).map((t) => (
                <li key={t} style={{ margin: '5px 0' }}>
                  <span style={{ color: 'var(--warn)' }}>▲</span> {t}
                </li>
              ))}
            </ul>
          )}
          <div className="divider" />
          <h3>Today</h3>
          <div className="muted" style={{ fontSize: 13.5 }}>
            {stats.streakAtRisk
              ? `Don't lose that ${stats.currentStreak}-day streak — one deck review or one quiz keeps it.`
              : stats.studiedToday
                ? `Nice work — ${stats.todayActions} study action${stats.todayActions === 1 ? '' : 's'} today.`
                : 'Start a streak: review one deck or take one quiz today.'}
            {summaries.length === 0 && files.length > 0 && (
              <> You have files with no summary yet — a lecture recap takes one click.</>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

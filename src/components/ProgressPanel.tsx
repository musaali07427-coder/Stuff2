// Anki-style study statistics: streak banner, stat tiles, activity heatmap,
// and milestone badges with a "next reward" progress bar.

import { useEffect, useMemo, useState } from 'react';
import type { ActivityDay } from '../lib/types';
import { computeStats, heatmapData, MILESTONES, nextMilestone } from '../lib/stats';

const CELEBRATED_KEY = 'milestones-celebrated';

export default function ProgressPanel({ activity }: { activity: ActivityDay[] }) {
  const stats = useMemo(() => computeStats(activity), [activity]);
  const weeks = useMemo(() => heatmapData(activity), [activity]);
  const next = nextMilestone(stats);
  const earned = MILESTONES.filter((m) => m.earned(stats));

  // Celebrate newly earned badges (once each, remembered across sessions).
  const [celebrating, setCelebrating] = useState<string | null>(null);
  useEffect(() => {
    const seen: string[] = JSON.parse(localStorage.getItem(CELEBRATED_KEY) ?? '[]');
    const fresh = earned.find((m) => !seen.includes(m.id));
    if (!fresh) return;
    localStorage.setItem(CELEBRATED_KEY, JSON.stringify([...seen, fresh.id]));
    // Only toast when it was earned through real activity, not on first paint
    // of a brand-new profile with zero history.
    if (stats.daysStudied === 0) return;
    const show = setTimeout(() => setCelebrating(`${fresh.emoji} ${fresh.label} unlocked — ${fresh.detail}!`), 50);
    const hide = setTimeout(() => setCelebrating(null), 6000);
    return () => { clearTimeout(show); clearTimeout(hide); };
  }, [earned, stats.daysStudied]);

  const hoursLeft = 24 - new Date().getHours();

  return (
    <div className="col">
      {celebrating && <div className="celebrate-toast">{celebrating}</div>}

      {stats.streakAtRisk && (
        <div className="streak-warning">
          <span style={{ fontSize: 18 }}>⏳</span>
          <span>
            <b>Your {stats.currentStreak}-day streak ends in ~{hoursLeft}h.</b>{' '}
            Review one deck or take one quiz today to keep it alive.
          </span>
        </div>
      )}
      {stats.studiedToday && stats.currentStreak > 0 && (
        <div className="streak-safe">
          ✓ Streak safe — {stats.todayActions} stud{stats.todayActions === 1 ? 'y action' : 'y actions'} today. Day {stats.currentStreak} in the bag.
        </div>
      )}

      <div className="grid">
        <div className="card"><div className="stat"><span className="num">{stats.todayReviews}</span><span className="lbl">Cards today</span></div></div>
        <div className="card"><div className="stat"><span className="num">{stats.currentStreak}🔥</span><span className="lbl">Current streak</span></div></div>
        <div className="card"><div className="stat"><span className="num">{stats.bestStreak}</span><span className="lbl">Best streak</span></div></div>
        <div className="card"><div className="stat"><span className="num">{stats.daysStudied}</span><span className="lbl">Days studied</span></div></div>
        <div className="card"><div className="stat"><span className="num">{stats.totalReviews.toLocaleString()}</span><span className="lbl">Cards all-time</span></div></div>
      </div>

      <div className="card">
        <h3>Study activity</h3>
        <div className="heatmap-wrap">
          <div className="heatmap">
            {weeks.map((col, i) => (
              <div key={i} className="hm-col">
                <div className="hm-month">{col[0].monthLabel ?? ' '}</div>
                {col.map((d) => (
                  <div
                    key={d.id}
                    className={`hm-cell l${d.level}`}
                    title={`${d.id}: ${d.count} action${d.count === 1 ? '' : 's'}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="row" style={{ gap: 4, marginTop: 8, justifyContent: 'flex-end' }}>
          <span className="faint">Less</span>
          {[0, 1, 2, 3, 4].map((l) => <span key={l} className={`hm-cell l${l}`} style={{ cursor: 'default' }} />)}
          <span className="faint">More</span>
        </div>
      </div>

      <div className="card">
        <h3>Rewards</h3>
        <div className="row" style={{ gap: 8, marginBottom: next ? 14 : 0 }}>
          {MILESTONES.map((m) => {
            const got = m.earned(stats);
            return (
              <span key={m.id} className={`badge ${got ? 'earned' : ''}`} title={m.detail}>
                <span className="badge-emoji">{m.emoji}</span>
                {m.label}
              </span>
            );
          })}
        </div>
        {next && (
          <div>
            <div className="row spread" style={{ marginBottom: 5 }}>
              <span className="muted" style={{ fontSize: 13 }}>
                Next reward: <b>{next.emoji} {next.label}</b> <span className="faint">({next.detail})</span>
              </span>
              <span className="faint">{Math.round(next.progress(stats) * 100)}%</span>
            </div>
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${Math.max(2, next.progress(stats) * 100)}%` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

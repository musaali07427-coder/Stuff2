// Anki-style study statistics derived from the daily activity log:
// per-day counts, streaks, lifetime totals, heatmap data, and milestone badges.

import type { ActivityDay } from './types';
import { todayId } from './types';

export interface StudyStats {
  todayActions: number;       // reviews + quizzes today
  todayReviews: number;
  currentStreak: number;      // consecutive days ending today or yesterday
  bestStreak: number;
  daysStudied: number;        // lifetime days with any activity
  totalReviews: number;       // lifetime cards reviewed
  totalQuizzes: number;
  studiedToday: boolean;
  /** Streak exists but today has no activity yet — it dies at midnight. */
  streakAtRisk: boolean;
}

function dateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function actions(a: ActivityDay): number {
  return a.reviews + a.quizzes;
}

export function computeStats(activity: ActivityDay[]): StudyStats {
  const active = activity.filter((a) => actions(a) > 0);
  const days = new Set(active.map((a) => a.id));
  const today = todayId();
  const todayRow = activity.find((a) => a.id === today);

  // Current streak: walk back from today (or yesterday if today is empty so far).
  const cursor = new Date();
  if (!days.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let currentStreak = 0;
  while (days.has(dateKey(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // Best streak: scan sorted active days for the longest consecutive run.
  const sorted = [...days].sort();
  let bestStreak = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const id of sorted) {
    const d = new Date(`${id}T12:00:00`); // noon avoids DST edge cases
    if (prev && (d.getTime() - prev.getTime()) < 1.5 * 86400_000) {
      run += 1;
    } else {
      run = 1;
    }
    bestStreak = Math.max(bestStreak, run);
    prev = d;
  }

  const studiedToday = Boolean(todayRow && actions(todayRow) > 0);
  return {
    todayActions: todayRow ? actions(todayRow) : 0,
    todayReviews: todayRow?.reviews ?? 0,
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    daysStudied: days.size,
    totalReviews: activity.reduce((n, a) => n + a.reviews, 0),
    totalQuizzes: activity.reduce((n, a) => n + a.quizzes, 0),
    studiedToday,
    streakAtRisk: currentStreak > 0 && !studiedToday,
  };
}

// ---------- Heatmap ----------

export interface HeatmapDay {
  id: string;       // YYYY-MM-DD
  count: number;    // reviews + quizzes
  level: 0 | 1 | 2 | 3 | 4;
  monthLabel?: string; // set on the first day of a month (for column labels)
}

/** Last `weeks` full weeks of activity, oldest first, aligned to weeks starting Monday. */
export function heatmapData(activity: ActivityDay[], weeks = 17): HeatmapDay[][] {
  const byId = new Map(activity.map((a) => [a.id, actions(a)]));
  const end = new Date();
  // Roll forward to the end of the current week (Sunday) so today is in the last column.
  const endOffset = (7 - ((end.getDay() + 6) % 7) - 1); // days until Sunday, Monday-start weeks
  end.setDate(end.getDate() + endOffset);

  const level = (count: number): HeatmapDay['level'] => {
    if (count === 0) return 0;
    if (count < 5) return 1;
    if (count < 15) return 2;
    if (count < 30) return 3;
    return 4;
  };

  const todayKey = todayId();
  const cols: HeatmapDay[][] = [];
  const cursor = new Date(end);
  cursor.setDate(cursor.getDate() - weeks * 7 + 1);
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const col: HeatmapDay[] = [];
    for (let d = 0; d < 7; d++) {
      const id = dateKey(cursor);
      const isFuture = id > todayKey;
      const count = byId.get(id) ?? 0;
      const day: HeatmapDay = { id, count, level: isFuture ? 0 : level(count) };
      if (d === 0 && cursor.getMonth() !== lastMonth) {
        lastMonth = cursor.getMonth();
        day.monthLabel = cursor.toLocaleDateString(undefined, { month: 'short' });
      }
      col.push(day);
      cursor.setDate(cursor.getDate() + 1);
    }
    cols.push(col);
  }
  return cols;
}

// ---------- Milestones / rewards ----------

export interface Milestone {
  id: string;
  emoji: string;
  label: string;
  /** What the badge rewards, shown as a tooltip. */
  detail: string;
  earned: (s: StudyStats) => boolean;
  /** 0..1 progress toward the badge, for the "next up" bar. */
  progress: (s: StudyStats) => number;
}

const streakBadge = (days: number, emoji: string, label: string): Milestone => ({
  id: `streak-${days}`,
  emoji,
  label,
  detail: `${days}-day study streak`,
  earned: (s) => Math.max(s.bestStreak, s.currentStreak) >= days,
  progress: (s) => Math.min(1, s.currentStreak / days),
});

const reviewBadge = (count: number, emoji: string, label: string): Milestone => ({
  id: `reviews-${count}`,
  emoji,
  label,
  detail: `${count.toLocaleString()} cards reviewed in total`,
  earned: (s) => s.totalReviews >= count,
  progress: (s) => Math.min(1, s.totalReviews / count),
});

export const MILESTONES: Milestone[] = [
  streakBadge(3, '✨', 'Ignition'),
  streakBadge(7, '🔥', 'One week'),
  streakBadge(14, '⚡', 'Fortnight'),
  streakBadge(30, '🌙', 'One month'),
  streakBadge(60, '💎', 'Diamond'),
  streakBadge(100, '🏆', 'Centurion'),
  streakBadge(365, '🪐', 'One year'),
  reviewBadge(50, '🃏', '50 cards'),
  reviewBadge(250, '📚', '250 cards'),
  reviewBadge(1000, '🧠', '1,000 cards'),
  reviewBadge(5000, '🚀', '5,000 cards'),
];

/** The next unearned milestone the user is closest to (for the progress bar). */
export function nextMilestone(stats: StudyStats): Milestone | null {
  const unearned = MILESTONES.filter((m) => !m.earned(stats));
  if (unearned.length === 0) return null;
  return unearned.reduce((best, m) => (m.progress(stats) > best.progress(stats) ? m : best));
}

// Streak-ending reminder: while the app is open, checks every few minutes
// whether the user's streak is at risk (no activity today) and, after the
// configured evening hour, fires one browser notification per day.

import { useEffect } from 'react';
import type { ActivityDay, Settings } from '../lib/types';
import { todayId } from '../lib/types';
import { computeStats } from '../lib/stats';

const REMINDED_KEY = 'streak-reminded-on';

export function notificationsSupported(): boolean {
  return typeof Notification !== 'undefined';
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!notificationsSupported()) return 'denied';
  return Notification.requestPermission();
}

export function useStreakReminder(activity: ActivityDay[], settings: Settings): void {
  useEffect(() => {
    if (!settings.remindersEnabled || !notificationsSupported()) return;

    const check = () => {
      if (Notification.permission !== 'granted') return;
      const today = todayId();
      if (localStorage.getItem(REMINDED_KEY) === today) return;
      if (new Date().getHours() < settings.reminderHour) return;

      const stats = computeStats(activity);
      if (!stats.streakAtRisk) return;

      localStorage.setItem(REMINDED_KEY, today);
      const hoursLeft = 24 - new Date().getHours();
      try {
        new Notification(`🔥 Your ${stats.currentStreak}-day streak ends tonight!`, {
          body: `About ${hoursLeft}h left — review one deck or take one quiz to keep it alive.`,
          icon: '/favicon.svg',
          tag: 'streak-reminder',
        });
      } catch {
        // Some platforms (e.g. Android Chrome) only allow notifications via a
        // service worker — fail silently; the in-app banner still shows.
      }
    };

    check();
    const interval = setInterval(check, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [activity, settings.remindersEnabled, settings.reminderHour]);
}

// App-wide state: loads everything from IndexedDB once, then keeps React state
// and the DB in sync through the mutation helpers below. Simple view-state
// routing (no router dependency).

/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type {
  StudyFile, Summary, Deck, Quiz, ChatSession, ActivityDay, Settings,
} from '../lib/types';
import { todayId } from '../lib/types';
import { db, loadSettings, saveSettings } from '../lib/db';

export type FileTab = 'overview' | 'summary' | 'cards' | 'quiz' | 'tutor' | 'explain';

export type View =
  | { name: 'dashboard' }
  | { name: 'library' }
  | { name: 'search' }
  | { name: 'settings' }
  | { name: 'file'; fileId: string; tab: FileTab };

interface Store {
  ready: boolean;
  files: StudyFile[];
  summaries: Summary[];
  decks: Deck[];
  quizzes: Quiz[];
  chats: ChatSession[];
  activity: ActivityDay[];
  settings: Settings;
  view: View;
  setView: (v: View) => void;

  addFile: (f: StudyFile) => Promise<void>;
  updateFile: (f: StudyFile) => Promise<void>;
  removeFile: (id: string) => Promise<void>;

  saveSummary: (s: Summary) => Promise<void>;
  removeSummary: (id: string) => Promise<void>;

  saveDeck: (d: Deck) => Promise<void>;
  removeDeck: (id: string) => Promise<void>;

  saveQuiz: (q: Quiz) => Promise<void>;
  removeQuiz: (id: string) => Promise<void>;

  saveChat: (c: ChatSession) => Promise<void>;

  recordActivity: (kind: 'reviews' | 'quizzes', n?: number) => Promise<void>;
  updateSettings: (s: Settings) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [files, setFiles] = useState<StudyFile[]>([]);
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activity, setActivity] = useState<ActivityDay[]>([]);
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [view, setView] = useState<View>({ name: 'dashboard' });

  useEffect(() => {
    void (async () => {
      const [f, s, d, q, c, a] = await Promise.all([
        db.listFiles(), db.listSummaries(), db.listDecks(),
        db.listQuizzes(), db.listChats(), db.listActivity(),
      ]);
      setFiles(f.sort((x, y) => y.addedAt - x.addedAt));
      setSummaries(s);
      setDecks(d);
      setQuizzes(q);
      setChats(c);
      setActivity(a);
      setReady(true);
    })();
  }, []);

  const store = useMemo<Store>(() => ({
    ready, files, summaries, decks, quizzes, chats, activity, settings, view, setView,

    async addFile(f) {
      await db.putFile(f);
      setFiles((prev) => [f, ...prev]);
    },
    async updateFile(f) {
      await db.putFile(f);
      setFiles((prev) => prev.map((x) => (x.id === f.id ? f : x)));
    },
    async removeFile(id) {
      // Cascade: delete everything generated from this file.
      await db.deleteFile(id);
      const deadSummaries = summaries.filter((s) => s.fileId === id);
      const deadDecks = decks.filter((d) => d.fileId === id);
      const deadQuizzes = quizzes.filter((q) => q.fileId === id);
      const deadChats = chats.filter((c) => c.fileId === id);
      await Promise.all([
        ...deadSummaries.map((s) => db.deleteSummary(s.id)),
        ...deadDecks.map((d) => db.deleteDeck(d.id)),
        ...deadQuizzes.map((q) => db.deleteQuiz(q.id)),
        ...deadChats.map((c) => db.deleteChat(c.id)),
      ]);
      setFiles((prev) => prev.filter((x) => x.id !== id));
      setSummaries((prev) => prev.filter((x) => x.fileId !== id));
      setDecks((prev) => prev.filter((x) => x.fileId !== id));
      setQuizzes((prev) => prev.filter((x) => x.fileId !== id));
      setChats((prev) => prev.filter((x) => x.fileId !== id));
      setView((v) => (v.name === 'file' && v.fileId === id ? { name: 'library' } : v));
    },

    async saveSummary(s) {
      await db.putSummary(s);
      setSummaries((prev) => {
        const i = prev.findIndex((x) => x.id === s.id);
        return i === -1 ? [s, ...prev] : prev.map((x) => (x.id === s.id ? s : x));
      });
    },
    async removeSummary(id) {
      await db.deleteSummary(id);
      setSummaries((prev) => prev.filter((x) => x.id !== id));
    },

    async saveDeck(d) {
      await db.putDeck(d);
      setDecks((prev) => {
        const i = prev.findIndex((x) => x.id === d.id);
        return i === -1 ? [d, ...prev] : prev.map((x) => (x.id === d.id ? d : x));
      });
    },
    async removeDeck(id) {
      await db.deleteDeck(id);
      setDecks((prev) => prev.filter((x) => x.id !== id));
    },

    async saveQuiz(q) {
      await db.putQuiz(q);
      setQuizzes((prev) => {
        const i = prev.findIndex((x) => x.id === q.id);
        return i === -1 ? [q, ...prev] : prev.map((x) => (x.id === q.id ? q : x));
      });
    },
    async removeQuiz(id) {
      await db.deleteQuiz(id);
      setQuizzes((prev) => prev.filter((x) => x.id !== id));
    },

    async saveChat(c) {
      await db.putChat(c);
      setChats((prev) => {
        const i = prev.findIndex((x) => x.id === c.id);
        return i === -1 ? [c, ...prev] : prev.map((x) => (x.id === c.id ? c : x));
      });
    },

    async recordActivity(kind, n = 1) {
      const id = todayId();
      const existing = activity.find((a) => a.id === id) ?? { id, reviews: 0, quizzes: 0 };
      const updated = { ...existing, [kind]: existing[kind] + n };
      await db.putActivity(updated);
      setActivity((prev) => {
        const i = prev.findIndex((a) => a.id === id);
        return i === -1 ? [...prev, updated] : prev.map((a) => (a.id === id ? updated : a));
      });
    },

    updateSettings(s) {
      saveSettings(s);
      setSettings(s);
    },
  }), [ready, files, summaries, decks, quizzes, chats, activity, settings, view]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useStore outside StoreProvider');
  return ctx;
}

/** Current streak of consecutive study days ending today or yesterday. */
export function computeStreak(activity: ActivityDay[]): number {
  const days = new Set(activity.filter((a) => a.reviews + a.quizzes > 0).map((a) => a.id));
  if (days.size === 0) return 0;
  const d = new Date();
  const key = (date: Date) => {
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${m}-${day}`;
  };
  // Streak may end today or yesterday (today's session not done yet).
  if (!days.has(key(d))) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (days.has(key(d))) {
    streak += 1;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

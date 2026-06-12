// Minimal promise-based IndexedDB wrapper. No external deps.
// Object stores: files, summaries, decks, quizzes, chats, activity, settings.

import type {
  StudyFile, Summary, Deck, Quiz, ChatSession, ActivityDay, Settings,
} from './types';
import { DEFAULT_SETTINGS } from './types';

const DB_NAME = 'study-app';
const DB_VERSION = 1;
const STORES = ['files', 'summaries', 'decks', 'quizzes', 'chats', 'activity', 'settings'] as const;
type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAll<T>(store: StoreName): Promise<T[]> {
  return tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
}

async function put<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
  await tx(store, 'readwrite', (s) => s.put(value));
}

async function del(store: StoreName, id: string): Promise<void> {
  await tx(store, 'readwrite', (s) => s.delete(id));
}

export const db = {
  // files
  listFiles: () => getAll<StudyFile>('files'),
  putFile: (f: StudyFile) => put('files', f),
  deleteFile: (id: string) => del('files', id),

  // summaries
  listSummaries: () => getAll<Summary>('summaries'),
  putSummary: (s: Summary) => put('summaries', s),
  deleteSummary: (id: string) => del('summaries', id),

  // decks
  listDecks: () => getAll<Deck>('decks'),
  putDeck: (d: Deck) => put('decks', d),
  deleteDeck: (id: string) => del('decks', id),

  // quizzes
  listQuizzes: () => getAll<Quiz>('quizzes'),
  putQuiz: (q: Quiz) => put('quizzes', q),
  deleteQuiz: (id: string) => del('quizzes', id),

  // chats
  listChats: () => getAll<ChatSession>('chats'),
  putChat: (c: ChatSession) => put('chats', c),
  deleteChat: (id: string) => del('chats', id),

  // activity
  listActivity: () => getAll<ActivityDay>('activity'),
  putActivity: (a: ActivityDay) => put('activity', a),
};

// Settings live in localStorage (tiny, synchronous, survives DB wipes).
const SETTINGS_KEY = 'study-app-settings';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch { /* fall through to defaults */ }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: Settings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

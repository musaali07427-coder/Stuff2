// Core data model for the study app.
// Everything is stored locally in IndexedDB (see db.ts). The model is kept
// flat and id-linked so cloud sync can be layered on later without migration.

export type FileKind = 'pdf' | 'image' | 'text' | 'code' | 'docx';

export interface StudyFile {
  id: string;
  name: string;
  kind: FileKind;
  mimeType: string;
  size: number;
  addedAt: number;
  /** Course hierarchy, e.g. ["Uni", "Year 1", "Physics", "E&M", "Capacitors"] */
  coursePath: string[];
  tags: string[];
  /** Extracted text for text/code/docx files */
  textContent?: string;
  /** Base64 payload for pdf/image files (sent to the API as document/image blocks) */
  dataBase64?: string;
}

export type SummaryMode =
  | 'short'
  | 'detailed'
  | 'beginner'
  | 'exam'
  | 'bullets'
  | 'lecture-recap'
  | 'mind-map';

export const SUMMARY_MODES: { id: SummaryMode; label: string; hint: string }[] = [
  { id: 'short', label: 'Short summary', hint: 'Key points only, fast revision read' },
  { id: 'detailed', label: 'Detailed summary', hint: 'Everything important, fully explained' },
  { id: 'beginner', label: 'Beginner-friendly', hint: 'Plain language, assumes no background' },
  { id: 'exam', label: 'Exam-focused', hint: 'What examiners ask, mark-scheme style' },
  { id: 'bullets', label: 'Bullet points', hint: 'Dense bullet-point breakdown' },
  { id: 'lecture-recap', label: 'Lecture recap', hint: 'Structured recap as if you missed the lecture' },
  { id: 'mind-map', label: 'Mind-map style', hint: 'Hierarchical branches from central ideas' },
];

export interface Summary {
  id: string;
  fileId: string;
  mode: SummaryMode;
  title: string;
  content: string; // markdown (LaTeX preserved)
  createdAt: number;
}

export type CardType =
  | 'basic'
  | 'definition'
  | 'formula'
  | 'cloze'
  | 'process'
  | 'comparison'
  | 'code'
  | 'mistake'
  | 'exam';

export const CARD_TYPES: { id: CardType; label: string }[] = [
  { id: 'basic', label: 'Q & A' },
  { id: 'definition', label: 'Definitions' },
  { id: 'formula', label: 'Formulas' },
  { id: 'cloze', label: 'Cloze deletion' },
  { id: 'process', label: 'Process / steps' },
  { id: 'comparison', label: 'Comparisons' },
  { id: 'code', label: 'Coding syntax' },
  { id: 'mistake', label: 'Common mistakes' },
  { id: 'exam', label: 'Exam-style recall' },
];

export interface Flashcard {
  id: string;
  type: CardType;
  front: string;
  back: string;
  tags: string[];
}

export interface QcIssue {
  cardIndex: number;
  issue: string;
  suggestion: string;
}

export interface Deck {
  id: string;
  fileId: string;
  /** Anki-style nested deck path, e.g. "Physics::Electricity::Capacitors" */
  deckPath: string;
  cards: Flashcard[];
  createdAt: number;
  qcReport?: { summary: string; issues: QcIssue[]; checkedAt: number };
}

export type QuestionType = 'mcq' | 'short' | 'calculation' | 'coding' | 'exam';

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  question: string;
  options?: string[]; // mcq only
  answer: string; // model answer / correct option
  marks: number;
  topic: string;
}

export interface QuizAttemptAnswer {
  questionId: string;
  response: string;
  awarded: number;
  feedback: string;
}

export interface QuizAttempt {
  id: string;
  takenAt: number;
  answers: QuizAttemptAnswer[];
  score: number;
  maxScore: number;
  weakTopics: string[];
  overallFeedback: string;
}

export interface Quiz {
  id: string;
  fileId: string;
  title: string;
  questions: QuizQuestion[];
  attempts: QuizAttempt[];
  createdAt: number;
}

export type ChatRole = 'user' | 'assistant';

export interface ChatMsg {
  role: ChatRole;
  content: string;
}

export type TeachLevel = 'beginner' | 'intermediate' | 'advanced';

export interface ChatSession {
  id: string;
  fileId: string;
  kind: 'teach' | 'explain';
  level: TeachLevel;
  messages: ChatMsg[];
  updatedAt: number;
}

/** One row per day with study activity — drives the streak counter. */
export interface ActivityDay {
  /** YYYY-MM-DD (local) */
  id: string;
  reviews: number;
  quizzes: number;
}

export interface Settings {
  apiKey: string;
  ankiConnectUrl: string;
  /** Fire a browser notification when a streak is about to end. */
  remindersEnabled: boolean;
  /** Local hour (0-23) after which the streak reminder may fire. */
  reminderHour: number;
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  ankiConnectUrl: 'http://127.0.0.1:8765',
  remindersEnabled: false,
  reminderHour: 18,
};

export function uid(): string {
  return crypto.randomUUID();
}

export function todayId(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

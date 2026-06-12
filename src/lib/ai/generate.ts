// All Claude API calls: summaries, flashcards (+QC), quizzes, marking,
// teaching chat, and screenshot explanation.

import type Anthropic from '@anthropic-ai/sdk';
import { getClient, MODEL } from './client';
import {
  summaryPrompt, FLASHCARD_GEN, FLASHCARD_QC, teachPrompt,
  EXPLAIN_SCREENSHOT, QUIZ_GEN, QUIZ_MARK,
} from './prompts';
import type {
  StudyFile, SummaryMode, CardType, Flashcard, QcIssue,
  QuizQuestion, QuizAttemptAnswer, TeachLevel, ChatMsg,
} from '../types';
import { uid } from '../types';

type ImageMediaType = 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';

/** Represent a stored file as API content blocks (PDF document, image, or text). */
export function fileToBlocks(file: StudyFile): Anthropic.ContentBlockParam[] {
  if (file.kind === 'pdf' && file.dataBase64) {
    return [{
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: file.dataBase64 },
      title: file.name,
    }];
  }
  if (file.kind === 'image' && file.dataBase64) {
    return [{
      type: 'image',
      source: { type: 'base64', media_type: file.mimeType as ImageMediaType, data: file.dataBase64 },
    }];
  }
  return [{ type: 'text', text: `=== Uploaded file: ${file.name} ===\n\n${file.textContent ?? ''}` }];
}

interface StreamOpts {
  system: string;
  messages: Anthropic.MessageParam[];
  onText?: (fullText: string) => void;
  signal?: AbortSignal;
}

/** Stream a completion, invoking onText with the accumulated text, and return the final text. */
async function streamText({ system, messages, onText, signal }: StreamOpts): Promise<string> {
  const client = getClient();
  const stream = client.messages.stream(
    {
      model: MODEL,
      max_tokens: 32000,
      thinking: { type: 'adaptive' },
      system,
      messages,
    },
    { signal },
  );
  let acc = '';
  stream.on('text', (delta) => {
    acc += delta;
    onText?.(acc);
  });
  const final = await stream.finalMessage();
  const text = final.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  return text || acc;
}

/** Run a request constrained to a JSON schema and return the parsed object. */
async function structured<T>(
  system: string,
  messages: Anthropic.MessageParam[],
  schema: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  const client = getClient();
  const stream = client.messages.stream(
    {
      model: MODEL,
      max_tokens: 32000,
      thinking: { type: 'adaptive' },
      system,
      messages,
      output_config: { format: { type: 'json_schema', schema } },
    },
    { signal },
  );
  const final = await stream.finalMessage();
  if (final.stop_reason === 'max_tokens') {
    throw new Error('The response was too long and got cut off. Try a smaller file or fewer items.');
  }
  const text = final.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  return JSON.parse(text) as T;
}

// ---------- Summaries ----------

export async function generateSummary(
  file: StudyFile,
  mode: SummaryMode,
  onText: (t: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  return streamText({
    system: summaryPrompt(mode),
    messages: [{
      role: 'user',
      content: [
        ...fileToBlocks(file),
        { type: 'text', text: 'Summarise this material now.' },
      ],
    }],
    onText,
    signal,
  });
}

// ---------- Flashcards ----------

const CARD_SCHEMA = {
  type: 'object',
  properties: {
    cards: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: ['basic', 'definition', 'formula', 'cloze', 'process', 'comparison', 'code', 'mistake', 'exam'],
          },
          front: { type: 'string' },
          back: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
        },
        required: ['type', 'front', 'back', 'tags'],
        additionalProperties: false,
      },
    },
  },
  required: ['cards'],
  additionalProperties: false,
} as const;

interface RawCard { type: CardType; front: string; back: string; tags: string[] }

export async function generateFlashcards(
  file: StudyFile,
  types: CardType[],
  signal?: AbortSignal,
): Promise<Flashcard[]> {
  const askedTypes = types.length ? types.join(', ') : 'whichever types fit the material best';
  const result = await structured<{ cards: RawCard[] }>(
    FLASHCARD_GEN,
    [{
      role: 'user',
      content: [
        ...fileToBlocks(file),
        { type: 'text', text: `Generate flashcards from this material. Card types to use: ${askedTypes}. Generate as many high-quality cards as the material supports — quality over quantity.` },
      ],
    }],
    CARD_SCHEMA as unknown as Record<string, unknown>,
    signal,
  );
  return result.cards.map((c) => ({ id: uid(), ...c }));
}

const QC_SCHEMA = {
  type: 'object',
  properties: {
    cards: (CARD_SCHEMA as { properties: { cards: unknown } }).properties.cards,
    issues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          cardIndex: { type: 'integer' },
          issue: { type: 'string' },
          suggestion: { type: 'string' },
        },
        required: ['cardIndex', 'issue', 'suggestion'],
        additionalProperties: false,
      },
    },
    summary: { type: 'string' },
  },
  required: ['cards', 'issues', 'summary'],
  additionalProperties: false,
};

export interface QcResult { cards: Flashcard[]; issues: QcIssue[]; summary: string }

export async function qualityCheckFlashcards(
  file: StudyFile,
  cards: Flashcard[],
  signal?: AbortSignal,
): Promise<QcResult> {
  const plain = cards.map(({ type, front, back, tags }) => ({ type, front, back, tags }));
  const result = await structured<{ cards: RawCard[]; issues: QcIssue[]; summary: string }>(
    FLASHCARD_QC,
    [{
      role: 'user',
      content: [
        ...fileToBlocks(file),
        { type: 'text', text: `Cards to review (JSON):\n${JSON.stringify(plain, null, 2)}` },
      ],
    }],
    QC_SCHEMA,
    signal,
  );
  return {
    cards: result.cards.map((c) => ({ id: uid(), ...c })),
    issues: result.issues,
    summary: result.summary,
  };
}

// ---------- Quizzes ----------

const QUIZ_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['mcq', 'short', 'calculation', 'coding', 'exam'] },
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          answer: { type: 'string' },
          marks: { type: 'integer' },
          topic: { type: 'string' },
        },
        required: ['type', 'question', 'answer', 'marks', 'topic'],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'questions'],
  additionalProperties: false,
};

interface RawQuestion {
  type: QuizQuestion['type']; question: string; options?: string[];
  answer: string; marks: number; topic: string;
}

export async function generateQuiz(
  file: StudyFile,
  count: number,
  signal?: AbortSignal,
): Promise<{ title: string; questions: QuizQuestion[] }> {
  const result = await structured<{ title: string; questions: RawQuestion[] }>(
    QUIZ_GEN,
    [{
      role: 'user',
      content: [
        ...fileToBlocks(file),
        { type: 'text', text: `Generate a quiz of about ${count} questions from this material.` },
      ],
    }],
    QUIZ_SCHEMA,
    signal,
  );
  return {
    title: result.title,
    questions: result.questions.map((q) => ({ id: uid(), ...q })),
  };
}

const MARK_SCHEMA = {
  type: 'object',
  properties: {
    perQuestion: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionId: { type: 'string' },
          awarded: { type: 'number' },
          feedback: { type: 'string' },
        },
        required: ['questionId', 'awarded', 'feedback'],
        additionalProperties: false,
      },
    },
    overallFeedback: { type: 'string' },
    weakTopics: { type: 'array', items: { type: 'string' } },
  },
  required: ['perQuestion', 'overallFeedback', 'weakTopics'],
  additionalProperties: false,
};

export interface MarkResult {
  answers: QuizAttemptAnswer[];
  overallFeedback: string;
  weakTopics: string[];
}

export async function markQuiz(
  questions: QuizQuestion[],
  responses: Record<string, string>,
  signal?: AbortSignal,
): Promise<MarkResult> {
  const payload = questions.map((q) => ({
    questionId: q.id,
    type: q.type,
    question: q.question,
    options: q.options,
    modelAnswer: q.answer,
    marks: q.marks,
    topic: q.topic,
    studentAnswer: responses[q.id] ?? '(no answer given)',
  }));
  const result = await structured<{
    perQuestion: { questionId: string; awarded: number; feedback: string }[];
    overallFeedback: string;
    weakTopics: string[];
  }>(
    QUIZ_MARK,
    [{ role: 'user', content: `Mark these answers (JSON):\n${JSON.stringify(payload, null, 2)}` }],
    MARK_SCHEMA,
    signal,
  );
  const byId = new Map(result.perQuestion.map((p) => [p.questionId, p]));
  return {
    answers: questions.map((q) => {
      const m = byId.get(q.id);
      return {
        questionId: q.id,
        response: responses[q.id] ?? '',
        awarded: Math.min(m?.awarded ?? 0, q.marks),
        feedback: m?.feedback ?? 'Not marked.',
      };
    }),
    overallFeedback: result.overallFeedback,
    weakTopics: result.weakTopics,
  };
}

// ---------- Teaching & screenshot chat ----------

export async function chatTurn(
  file: StudyFile,
  kind: 'teach' | 'explain',
  level: TeachLevel,
  history: ChatMsg[],
  onText: (t: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const system = kind === 'teach' ? teachPrompt(level) : EXPLAIN_SCREENSHOT;
  // File content rides in the first user turn; the rest is plain conversation.
  const messages: Anthropic.MessageParam[] = history.map((m, i) =>
    i === 0 && m.role === 'user'
      ? { role: 'user', content: [...fileToBlocks(file), { type: 'text', text: m.content }] }
      : { role: m.role, content: m.content },
  );
  return streamText({ system, messages, onText, signal });
}

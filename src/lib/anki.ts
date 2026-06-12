// Anki integration: tab-separated .txt / .csv export (with nested subdecks via
// "::" paths) and a local AnkiConnect client for pushing cards straight into Anki.

import type { Deck, Flashcard } from './types';
import { loadSettings } from './db';

// ---------- Export files ----------

function sanitizeField(s: string): string {
  // Anki TSV import: newlines inside a field must be encoded as <br> when html is on.
  return s.replace(/\t/g, '    ').replace(/\r?\n/g, '<br>').trim();
}

function tagsField(card: Flashcard): string {
  return card.tags.map((t) => t.replace(/\s+/g, '-')).join(' ');
}

function splitByCloze(cards: Flashcard[]): { basic: Flashcard[]; cloze: Flashcard[] } {
  const cloze = cards.filter((c) => c.type === 'cloze' || /\{\{c\d+::/.test(c.front));
  const basic = cards.filter((c) => !cloze.includes(c));
  return { basic, cloze };
}

/**
 * Anki-importable .txt (tab-separated, with file headers Anki understands).
 * Returns one file for Basic cards and, if needed, one for Cloze cards
 * (they use a different notetype so Anki imports them separately).
 */
export function deckToAnkiTxt(deck: Deck): { name: string; content: string }[] {
  const { basic, cloze } = splitByCloze(deck.cards);
  const files: { name: string; content: string }[] = [];
  const stem = deck.deckPath.replace(/::/g, '_').replace(/[^\w-]+/g, '_');

  if (basic.length) {
    const lines = [
      '#separator:tab',
      '#html:true',
      '#notetype:Basic',
      '#deck column:1',
      '#tags column:4',
      ...basic.map((c) =>
        [deck.deckPath, sanitizeField(c.front), sanitizeField(c.back), tagsField(c)].join('\t'),
      ),
    ];
    files.push({ name: `${stem}_basic.txt`, content: lines.join('\n') });
  }
  if (cloze.length) {
    const lines = [
      '#separator:tab',
      '#html:true',
      '#notetype:Cloze',
      '#deck column:1',
      '#tags column:4',
      ...cloze.map((c) =>
        [deck.deckPath, sanitizeField(c.front), sanitizeField(c.back), tagsField(c)].join('\t'),
      ),
    ];
    files.push({ name: `${stem}_cloze.txt`, content: lines.join('\n') });
  }
  return files;
}

export function deckToCsv(deck: Deck): string {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [
    ['deck', 'front', 'back', 'tags'].join(','),
    ...deck.cards.map((c) =>
      [esc(deck.deckPath), esc(c.front), esc(c.back), esc(tagsField(c))].join(','),
    ),
  ];
  return rows.join('\n');
}

// ---------- AnkiConnect ----------
// Requires the AnkiConnect add-on (code 2055492159) and Anki running locally.
// The app's origin must be allowed in AnkiConnect's webCorsOriginList config.

interface AnkiConnectResponse<T> { result: T; error: string | null }

async function invoke<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const { ankiConnectUrl } = loadSettings();
  let res: Response;
  try {
    res = await fetch(ankiConnectUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, version: 6, params }),
    });
  } catch {
    throw new Error(
      'Could not reach AnkiConnect. Make sure Anki is open with the AnkiConnect add-on installed, ' +
      `and that "${window.location.origin}" is listed in AnkiConnect’s webCorsOriginList config.`,
    );
  }
  const data = (await res.json()) as AnkiConnectResponse<T>;
  if (data.error) throw new Error(`AnkiConnect: ${data.error}`);
  return data.result;
}

export const ankiConnect = {
  /** Returns the AnkiConnect version, or throws if unreachable. */
  ping: () => invoke<number>('version'),

  deckNames: () => invoke<string[]>('deckNames'),

  createDeck: (name: string) => invoke<number>('createDeck', { deck: name }),

  /** Add cards to a (possibly nested) deck. Returns the number added. */
  async addCards(deckName: string, cards: Flashcard[]): Promise<{ added: number; skipped: number }> {
    await invoke('createDeck', { deck: deckName });
    const { basic, cloze } = splitByCloze(cards);
    const notes = [
      ...basic.map((c) => ({
        deckName,
        modelName: 'Basic',
        fields: { Front: c.front, Back: c.back },
        tags: c.tags.map((t) => t.replace(/\s+/g, '-')),
        options: { allowDuplicate: false },
      })),
      ...cloze.map((c) => ({
        deckName,
        modelName: 'Cloze',
        fields: { Text: c.front, 'Back Extra': c.back },
        tags: c.tags.map((t) => t.replace(/\s+/g, '-')),
        options: { allowDuplicate: false },
      })),
    ];
    const results = await invoke<(number | null)[]>('addNotes', { notes });
    const added = results.filter((r) => r !== null).length;
    return { added, skipped: results.length - added };
  },

  /** Trigger an AnkiWeb sync from the local Anki client. */
  sync: () => invoke<null>('sync'),
};

// Note on direct AnkiWeb integration: AnkiWeb has no public API, so a browser
// app cannot talk to an AnkiWeb account directly. The supported paths are
// (1) AnkiConnect against the local Anki client (above) — which can then sync
// to AnkiWeb via ankiConnect.sync() — and (2) .txt/.csv file import.

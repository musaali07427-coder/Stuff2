// Turn an uploaded browser File into a StudyFile record.
// PDFs and images are stored as base64 and sent to the API natively;
// .docx is converted to text with mammoth; everything text-like is read as text.

import mammoth from 'mammoth';
import type { FileKind, StudyFile } from './types';
import { uid } from './types';

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

const CODE_EXTENSIONS = new Set([
  'js', 'jsx', 'ts', 'tsx', 'py', 'java', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs',
  'rb', 'php', 'swift', 'kt', 'scala', 'sql', 'sh', 'bash', 'r', 'm', 'jl', 'hs',
  'css', 'html', 'json', 'yaml', 'yml', 'toml', 'xml', 'ipynb',
]);

export const ACCEPTED_HINT =
  'PDF, images/screenshots (PNG, JPG, GIF, WebP), Word (.docx), text/Markdown, and code files. For PowerPoint, export to PDF first.';

function ext(name: string): string {
  return name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
}

export function detectKind(file: File): FileKind | null {
  if (file.type === 'application/pdf' || ext(file.name) === 'pdf') return 'pdf';
  if (IMAGE_TYPES.has(file.type)) return 'image';
  if (
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext(file.name) === 'docx'
  ) return 'docx';
  if (CODE_EXTENSIONS.has(ext(file.name))) return 'code';
  if (file.type.startsWith('text/') || ['txt', 'md', 'markdown', 'csv', 'tex'].includes(ext(file.name))) return 'text';
  return null;
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

const MAX_BINARY_BYTES = 30 * 1024 * 1024; // API request limit headroom

export async function importFile(file: File, coursePath: string[]): Promise<StudyFile> {
  const kind = detectKind(file);
  if (!kind) {
    throw new Error(`Unsupported file type: ${file.name}. Supported: ${ACCEPTED_HINT}`);
  }

  const base: StudyFile = {
    id: uid(),
    name: file.name,
    kind,
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    addedAt: Date.now(),
    coursePath,
    tags: [],
  };

  if (kind === 'pdf' || kind === 'image') {
    if (file.size > MAX_BINARY_BYTES) {
      throw new Error(`${file.name} is over 30 MB. Split it or compress it first.`);
    }
    base.dataBase64 = toBase64(await file.arrayBuffer());
    return base;
  }

  if (kind === 'docx') {
    const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    if (!result.value.trim()) throw new Error(`Could not extract any text from ${file.name}.`);
    base.textContent = result.value;
    return base;
  }

  base.textContent = await file.text();
  if (!base.textContent.trim()) throw new Error(`${file.name} appears to be empty.`);
  return base;
}

/** Import a pasted image (e.g. a screenshot from the clipboard). */
export async function importPastedImage(blob: Blob, coursePath: string[]): Promise<StudyFile> {
  const name = `screenshot-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`;
  const file = new File([blob], name, { type: blob.type || 'image/png' });
  return importFile(file, coursePath);
}

export function downloadText(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

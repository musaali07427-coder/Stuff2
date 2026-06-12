// Markdown + LaTeX renderer. Math segments ($...$, $$...$$) are extracted
// before markdown parsing (so marked doesn't mangle them), rendered with
// KaTeX, and substituted back in.

/* eslint-disable react-refresh/only-export-components */
import { useMemo } from 'react';
import { marked } from 'marked';
import katex from 'katex';
import 'katex/dist/katex.min.css';

marked.setOptions({ gfm: true, breaks: true });

// Private-use-area sentinel: never occurs in real notes and passes through marked untouched.
const SENTINEL = '\uE000';
const PLACEHOLDER_RE = new RegExp(`${SENTINEL}(\\d+)${SENTINEL}`, 'g');

function renderMath(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, { displayMode, throwOnError: false });
  } catch {
    return `<code>${escapeHtml(tex)}</code>`;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function markdownToHtml(src: string): string {
  const math: string[] = [];
  const stash = (html: string) => {
    math.push(html);
    return `${SENTINEL}${math.length - 1}${SENTINEL}`;
  };

  let text = src;
  // Display math first ($$...$$ and \[...\]), then inline ($...$ and \(...\)).
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) => stash(renderMath(tex, true)));
  text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex: string) => stash(renderMath(tex, true)));
  text = text.replace(/\\\((.+?)\\\)/g, (_, tex: string) => stash(renderMath(tex, false)));
  // Inline $...$ — skip currency-like "$5" by leaving pure numbers alone.
  text = text.replace(/\$([^\s$][^$\n]*?[^\s$]|[^\s$])\$/g, (m, tex: string) =>
    /^\d+(\.\d+)?$/.test(tex) ? m : stash(renderMath(tex, false)),
  );

  let html = marked.parse(text, { async: false });
  html = html.replace(PLACEHOLDER_RE, (_, i: string) => math[Number(i)]);
  return html;
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const html = useMemo(() => markdownToHtml(source), [source]);
  return <div className={`md ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
}

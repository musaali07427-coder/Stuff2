// Anthropic API access. The app is local-first: the user supplies their own
// API key (Settings) and the browser talks to the API directly.

import Anthropic from '@anthropic-ai/sdk';
import { loadSettings } from '../db';

export const MODEL = 'claude-opus-4-8';

export function getClient(): Anthropic {
  const { apiKey } = loadSettings();
  if (!apiKey) {
    throw new Error('No API key set. Add your Anthropic API key in Settings.');
  }
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

export function hasApiKey(): boolean {
  return Boolean(loadSettings().apiKey);
}

/** Convert an SDK/API error into a user-readable message. */
export function describeError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) {
    return 'Invalid API key. Check it in Settings.';
  }
  if (err instanceof Anthropic.RateLimitError) {
    return 'Rate limited by the API. Wait a moment and try again.';
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return 'Could not reach the Anthropic API. Check your internet connection.';
  }
  if (err instanceof Anthropic.APIError) {
    if (err.status === 413) {
      return 'This file is too large for a single request. Try splitting it into smaller files.';
    }
    return `API error (${err.status}): ${err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}

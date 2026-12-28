// Asks the site's own server function for the AI opinion.
import { cleanResult } from './ai-shared.js';

export const AI_NOTE = 'This sends the message to an AI model on Cloudflare. Remove names and account numbers first.';

export async function askAI({ text, sender }) {
  const response = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, sender }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'The AI isn’t available right now.');
  return cleanResult(data, text);
}

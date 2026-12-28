// Runs on Cloudflare, not in the visitor's browser. Handles POST /api/analyze.
import { INSTRUCTIONS, MAX_LENGTH, SCHEMA, cleanResult, packMessage } from '../../public/ai-shared.js';

const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  // Only accept calls from this site's own page.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return reply({ error: 'Not allowed.' }, 403);

  const body = await request.json().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  const sender = typeof body?.sender === 'string' ? body.sender.slice(0, 200) : '';
  if (!text) return reply({ error: 'Paste a message first.' }, 400);
  if (text.length > MAX_LENGTH) return reply({ error: `Keep it under ${MAX_LENGTH} characters.` }, 413);

  try {
    const result = await env.AI.run(MODEL, {
      messages: [
        { role: 'system', content: INSTRUCTIONS },
        { role: 'user', content: packMessage({ text, sender }) },
      ],
      response_format: { type: 'json_schema', json_schema: SCHEMA },
      max_tokens: 600,
      temperature: 0.1,
    });
    return reply(cleanResult(result.response, text));
  } catch (error) {
    // Log the reason, never the message: it may hold private details.
    console.error('AI check failed:', error?.message);
    return reply({ error: 'The AI couldn’t check this one. The score above still counts.' }, 502);
  }
}

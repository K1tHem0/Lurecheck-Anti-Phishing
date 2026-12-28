// Runs on Cloudflare. The files in /public are served automatically, so this
// only has to pass POST /api/analyze to the code that asks the AI.
import { onRequestPost } from '../functions/api/analyze.js';

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/api/analyze') return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return Response.json({ error: 'Use POST.' }, { status: 405 });
    return onRequestPost({ request, env });
  },
};

import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { ClaudeClient } from '../ai/claudeClient';
import { TmdbRepository } from '../ai/tmdbRepository';
import { TasteService } from '../ai/tasteService';
import { tasteController } from '../ai/tasteController';
import { createApp, supabaseTokenVerifier, UnavailableAiClient } from './app';

// Entry point of the API container. The public VITE_ values are built into this bundle by
// scripts/build-api.mjs, the same values the browser bundle already carries.
// The Anthropic key is never built in: it is read from a file the server mounts at runtime.

const PORT = 3000;
const KEY_FILE = process.env.ANTHROPIC_API_KEY_FILE || '/run/secrets/anthropic_api_key';

const key = existsSync(KEY_FILE) ? readFileSync(KEY_FILE, 'utf8').trim() : '';
if (key) process.env.ANTHROPIC_API_KEY = key;

const ai = key ? new ClaudeClient() : new UnavailableAiClient();
const tmdb = new TmdbRepository(process.env.VITE_TMDB_BASE_URL ?? '', process.env.VITE_TMDB_API_KEY ?? '');
const app = createApp({
  taste: tasteController(new TasteService(ai, tmdb)),
  verifyToken: supabaseTokenVerifier(
    process.env.VITE_SUPABASE_URL ?? '',
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
  ),
});

const server = createServer((req, res) => {
  Promise.resolve(app(req, res)).catch((err) => {
    console.error('[api] request failed:', err instanceof Error ? err.message : err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end();
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[api] listening on ${PORT} (AI: ${key ? 'claude' : 'not configured'})`);
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}

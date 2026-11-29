import type { IncomingMessage, ServerResponse } from 'node:http';
import { HttpError } from '../ai/tasteController';
import type { AiClient } from '../ai/aiClient';

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void> | void;

/** Looks up the signed-in user for a Supabase access token; null when the token is not valid. */
export type VerifyToken = (token: string) => Promise<string | null>;

export interface AppOptions {
  /** The taste routes (tasteController), mounted at /api/taste. */
  taste: Handler;
  verifyToken: VerifyToken;
  /** AI calls (hunches + recommendations) one user may make per window. */
  aiCallsPerWindow?: number;
  windowMs?: number;
  now?: () => number;
}

const TASTE_PREFIX = '/api/taste';
const AI_ROUTES = new Set(['/hunches', '/recommendations']);

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function bearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  const match = typeof header === 'string' ? /^Bearer (\S+)$/.exec(header) : null;
  return match ? match[1] : null;
}

/**
 * The deployed API. Only signed-in users reach the taste routes, because every AI call
 * spends money on the Anthropic key; each user also has an hourly cap on AI calls.
 */
export function createApp({
  taste, verifyToken, aiCallsPerWindow = 30, windowMs = 60 * 60 * 1000, now = Date.now,
}: AppOptions): Handler {
  const usage = new Map<string, number[]>();

  function overLimit(userId: string): boolean {
    const since = now() - windowMs;
    const calls = (usage.get(userId) ?? []).filter((t) => t > since);
    if (calls.length >= aiCallsPerWindow) {
      usage.set(userId, calls);
      return true;
    }
    calls.push(now());
    usage.set(userId, calls);
    return false;
  }

  return async (req, res) => {
    const path = req.url?.split('?')[0] ?? '';

    if (req.method === 'GET' && path === '/api/health') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain');
      res.end('OK\n');
      return;
    }

    if (path !== TASTE_PREFIX && !path.startsWith(`${TASTE_PREFIX}/`)) {
      return sendJson(res, 404, { error: 'Not found' });
    }

    const token = bearer(req);
    const userId = token ? await verifyToken(token).catch(() => null) : null;
    if (!userId) return sendJson(res, 401, { error: 'Log in to use Suggest now' });

    const route = path.slice(TASTE_PREFIX.length) || '/';
    if (AI_ROUTES.has(route) && overLimit(userId)) {
      return sendJson(res, 429, { error: 'Too many suggestions for now. Try again in an hour.' });
    }

    // tasteController routes on the path below /api/taste, as Vite's middleware mount gives it.
    req.url = req.url!.slice(TASTE_PREFIX.length) || '/';
    await taste(req, res);
  };
}

/**
 * Verifies a token against Supabase Auth (GET /auth/v1/user) and caches the answer briefly,
 * so a round of suggestions does not ask Supabase on every request.
 */
export function supabaseTokenVerifier(
  supabaseUrl: string, publishableKey: string, cacheMs = 60_000, now = Date.now,
): VerifyToken {
  const base = supabaseUrl.replace(/\/$/, '');
  const cache = new Map<string, { userId: string; until: number }>();
  return async (token) => {
    const hit = cache.get(token);
    if (hit && hit.until > now()) return hit.userId;
    const res = await fetch(`${base}/auth/v1/user`, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: unknown };
    if (typeof user.id !== 'string') return null;
    if (cache.size > 1000) cache.clear();
    cache.set(token, { userId: user.id, until: now() + cacheMs });
    return user.id;
  };
}

/** Used when the server has no Anthropic key: anchors still work, AI routes answer 503. */
export class UnavailableAiClient implements AiClient {
  readonly mode = 'claude' as const;
  async proposeHunches(): Promise<never> {
    throw new HttpError(503, 'Suggest now is not set up on this server yet');
  }
  async recommend(): Promise<never> {
    throw new HttpError(503, 'Suggest now is not set up on this server yet');
  }
}

import type {
  AnchorsResponse, HunchesRequest, HunchesResponse, RecommendationsRequest, RecommendationsResponse,
} from '@/models/taste';
import { supabase } from '@/models/supabase';

// Talks to the taste API: the Vite dev server locally (server/ai), the API service when deployed
// (server/api). The deployed API only answers signed-in users, so the login token goes along.
const BASE = '/api/taste';

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * How long the browser waits for an answer, so the spinner always ends. Just above the
 * proxy's own limit (nginx: 180 s), which normally answers first.
 */
export const TASTE_TIMEOUT_MS = 190_000;
/** Relay mode: a Claude Code session answers by hand, and the server waits up to 5 minutes. */
export const RELAY_TIMEOUT_MS = 310_000;

async function call<T>(path: string, body?: unknown, timeoutMs = TASTE_TIMEOUT_MS): Promise<T> {
  const headers = await authHeaders();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response | null = null;
  let failure: unknown;
  try {
    res = await fetch(`${BASE}/${path}`, body === undefined ? { headers, signal: controller.signal } : {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    failure = err;
  } finally {
    clearTimeout(timer);
  }
  if (!res) {
    if (controller.signal.aborted) throw new Error('Suggest now took too long to answer. Please try again.');
    throw failure;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Taste API failed (${res.status})`);
  return data as T;
}

export const fetchAnchors = () => call<AnchorsResponse>('anchors');
export const fetchHunches = (req: HunchesRequest, timeoutMs?: number) =>
  call<HunchesResponse>('hunches', req, timeoutMs);
export const fetchRecommendations = (req: RecommendationsRequest, timeoutMs?: number) =>
  call<RecommendationsResponse>('recommendations', req, timeoutMs);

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

async function call<T>(path: string, body?: unknown): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(`${BASE}/${path}`, body === undefined ? { headers } : {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Taste API failed (${res.status})`);
  return data as T;
}

export const fetchAnchors = () => call<AnchorsResponse>('anchors');
export const fetchHunches = (req: HunchesRequest) => call<HunchesResponse>('hunches', req);
export const fetchRecommendations = (req: RecommendationsRequest) =>
  call<RecommendationsResponse>('recommendations', req);

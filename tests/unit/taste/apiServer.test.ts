import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, supabaseTokenVerifier, UnavailableAiClient } from '../../../server/api/app';

function request(method: string, url: string, headers: Record<string, string> = {}) {
  const req = Readable.from([]) as IncomingMessage;
  req.method = method;
  req.url = url;
  req.headers = headers;
  return req;
}

function response() {
  const res = { statusCode: 0, headers: {} as Record<string, string>, body: '' };
  return Object.assign(res, {
    setHeader: (k: string, v: string) => { res.headers[k] = v; },
    end: (b = '') => { res.body = b; },
    headersSent: false,
  });
}

function setup(options: { limit?: number; now?: () => number } = {}) {
  const taste = vi.fn(async (req: IncomingMessage, res: ServerResponse) => {
    res.statusCode = 200;
    res.end(JSON.stringify({ seen: req.url }));
  });
  const verifyToken = vi.fn(async (token: string) => (token === 'good' ? 'user-1' : null));
  const app = createApp({ taste, verifyToken, aiCallsPerWindow: options.limit, now: options.now });
  async function send(method: string, url: string, token?: string) {
    const res = response();
    await app(request(method, url, token ? { authorization: `Bearer ${token}` } : {}), res as unknown as ServerResponse);
    return res;
  }
  return { taste, verifyToken, send };
}

describe('API app', () => {
  it('answers health without a login, as plain text', async () => {
    const { send, verifyToken } = setup();
    const res = await send('GET', '/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('OK\n');
    expect(res.headers['Content-Type']).toBe('text/plain');
    expect(verifyToken).not.toHaveBeenCalled();
  });

  it('rejects taste routes without a valid login', async () => {
    const { send, taste } = setup();
    expect((await send('GET', '/api/taste/anchors')).statusCode).toBe(401);
    expect((await send('GET', '/api/taste/anchors', 'bad')).statusCode).toBe(401);
    expect(taste).not.toHaveBeenCalled();
  });

  it('passes signed-in requests on with the path below /api/taste', async () => {
    const { send } = setup();
    const res = await send('GET', '/api/taste/anchors?x=1', 'good');
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ seen: '/anchors?x=1' });
  });

  it('answers 404 outside /api/taste', async () => {
    const { send } = setup();
    expect((await send('GET', '/api/tasteless', 'good')).statusCode).toBe(404);
    expect((await send('GET', '/', 'good')).statusCode).toBe(404);
  });

  it('caps AI calls per user per hour, but not anchors', async () => {
    let time = 0;
    const { send } = setup({ limit: 2, now: () => time });
    expect((await send('POST', '/api/taste/hunches', 'good')).statusCode).toBe(200);
    expect((await send('POST', '/api/taste/recommendations', 'good')).statusCode).toBe(200);
    expect((await send('POST', '/api/taste/hunches', 'good')).statusCode).toBe(429);
    expect((await send('GET', '/api/taste/anchors', 'good')).statusCode).toBe(200);
    time = 60 * 60 * 1000 + 1;
    expect((await send('POST', '/api/taste/hunches', 'good')).statusCode).toBe(200);
  });
});

describe('supabaseTokenVerifier', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks Supabase Auth once and caches the user briefly', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'user-9' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    let time = 0;
    const verify = supabaseTokenVerifier('https://project.supabase.co/', 'pk', 1000, () => time);
    expect(await verify('tok')).toBe('user-9');
    expect(await verify('tok')).toBe('user-9');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('https://project.supabase.co/auth/v1/user', {
      headers: { apikey: 'pk', Authorization: 'Bearer tok' },
    });
    time = 1001;
    await verify('tok');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns null for tokens Supabase rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    expect(await supabaseTokenVerifier('https://p.supabase.co', 'pk')('expired')).toBeNull();
  });
});

describe('UnavailableAiClient', () => {
  it('answers AI calls with 503 when the server has no key', async () => {
    const ai = new UnavailableAiClient();
    await expect(ai.proposeHunches()).rejects.toMatchObject({ status: 503 });
    await expect(ai.recommend()).rejects.toMatchObject({ status: 503 });
  });
});

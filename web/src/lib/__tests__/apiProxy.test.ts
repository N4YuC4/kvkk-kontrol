import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../../../api/index';

describe('Vercel same-origin /api/* proxy (web/api/index.ts)', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.API_BASE_URL = 'https://example.invalid/';
    process.env.API_INTERNAL_KEY = 'secret-test-key';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it('returns 500 when API_BASE_URL is missing', async () => {
    delete process.env.API_BASE_URL;
    const req = new Request('https://kvkk-kontrol.vercel.app/api/index?path=health', {
      method: 'GET',
    });

    const res = await GET(req);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ detail: 'API proxy yapılandırılmadı.' });
  });

  it('returns 404 for disallowed GET and POST paths', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const badGet = await GET(
      new Request('https://kvkk-kontrol.vercel.app/api/index?path=predict', { method: 'GET' }),
    );
    expect(badGet.status).toBe(404);
    expect(await badGet.json()).toEqual({ detail: 'Not Found' });

    const badPost = await POST(
      new Request('https://kvkk-kontrol.vercel.app/api/index?path=admin/secret', {
        method: 'POST',
        body: '{}',
      }),
    );
    expect(badPost.status).toBe(404);
    expect(await badPost.json()).toEqual({ detail: 'Not Found' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('forwards allowlisted GET requests with X-Internal-Key and no-store cache control', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'ok', model_loaded: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await GET(
      new Request('https://kvkk-kontrol.vercel.app/api/index?path=health', { method: 'GET' }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ status: 'ok', model_loaded: true });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.invalid/health',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-Internal-Key': 'secret-test-key',
        }),
      }),
    );
  });

  it('forwards allowlisted POST requests using pathname fallback when query param is absent', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ summary: { risk_level: 'clean' }, segments: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const payload = JSON.stringify({ text: 'Merhaba dünya.' });
    const res = await POST(
      new Request('https://kvkk-kontrol.vercel.app/api/analyze-document', {
        method: 'POST',
        body: payload,
      }),
    );

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://example.invalid/analyze-document',
      expect.objectContaining({
        method: 'POST',
        body: payload,
        headers: expect.objectContaining({
          'X-Internal-Key': 'secret-test-key',
        }),
      }),
    );
  });

  it('returns 502 when upstream fetch rejects', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('network error'));
    vi.stubGlobal('fetch', fetchMock);

    const res = await GET(
      new Request('https://kvkk-kontrol.vercel.app/api/index?path=metadata', { method: 'GET' }),
    );

    expect(res.status).toBe(502);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ detail: 'Çıkarım servisine ulaşılamadı.' });
  });
});

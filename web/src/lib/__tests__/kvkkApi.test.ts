import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  analyzeDocument,
  checkHealth,
  fetchMetadata,
  getApiBaseUrl,
  KvkkApiError,
  predictBatch,
  predictText,
} from '../../services/kvkkApi';
import type { PredictResponse } from '../../types/kvkk';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makePredictItem(text: string, detected: string[] = [], special = false): PredictResponse {
  return {
    text,
    has_kvkk: detected.length > 0,
    has_special_category: special,
    risk_level: special ? 'critical' : detected.length > 0 ? 'medium' : 'clean',
    detected,
    scores: detected.map((key, idx) => ({
      id: idx,
      key,
      label_tr: key === 'saglik' ? 'Sağlık Bilgisi' : key,
      tier: special ? 'ozel_nitelikli' : 'genel',
      probability: 0.9,
      threshold: 0.5,
      detected: true,
    })),
    latency_ms: 4,
  };
}

describe('kvkkApi service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes API base URL override and strips trailing slashes', () => {
    expect(getApiBaseUrl('https://kvkk-kontrol-api.vercel.app///')).toBe('https://kvkk-kontrol-api.vercel.app');
  });

  it('fetches health and metadata endpoints', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 'ok',
          model_loaded: true,
          model_name: 'kvkk-distilbert-int8',
          quantization: 'int8',
          num_labels: 24,
          max_length: 512,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          model: {
            name: 'kvkk-distilbert-int8',
            quantization: 'int8',
            size_mib: 65.41,
            max_length: 512,
            benchmark: { micro_f1: 0.8162, macro_f1: 0.7918, exact_match: 0.6211, binary_accuracy: 0.9281 },
          },
          profiles: ['optimized', 'strict', 'lenient'],
          categories: [],
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const health = await checkHealth({ baseUrl: 'https://api.example.com/' });
    expect(health.model_loaded).toBe(true);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://api.example.com/health',
      expect.objectContaining({ method: 'GET' }),
    );

    const meta = await fetchMetadata({ baseUrl: 'https://api.example.com' });
    expect(meta.profiles).toContain('optimized');
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://api.example.com/metadata',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('retries on transient 502/503 cold-start errors and succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ detail: 'Cold start' }, 503))
      .mockResolvedValueOnce(jsonResponse({ detail: 'Bad gateway' }, 502))
      .mockResolvedValueOnce(jsonResponse(makePredictItem('Merhaba', ['kimlik'])));
    vi.stubGlobal('fetch', fetchMock);

    const res = await predictText(
      { text: 'Merhaba', profile: 'strict' },
      { baseUrl: 'https://api.example.com', retries: 2, retryDelayMs: 1 },
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(res.detected).toEqual(['kimlik']);
  });

  it('does not retry on 4xx client errors and throws KvkkApiError', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ detail: 'Bad payload' }, 422));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      predictText(
        { text: '' },
        { baseUrl: 'https://api.example.com', retries: 2, retryDelayMs: 1 },
      ),
    ).rejects.toBeInstanceOf(KvkkApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('auto-chunks predictBatch requests when texts exceed 64 items', async () => {
    const texts = Array.from({ length: 130 }, (_, i) => `Cümle ${i}`);
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { texts: string[] };
      return jsonResponse({
        results: body.texts.map((t) => makePredictItem(t)),
        total_latency_ms: 10,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await predictBatch({ texts }, { baseUrl: 'https://api.example.com' });
    expect(fetchMock).toHaveBeenCalledTimes(3); // 64 + 64 + 2
    expect(res.results).toHaveLength(130);
    expect(res.total_latency_ms).toBe(30);
  });

  it('uses /analyze-document for texts <= 50000 chars and falls back to chunked predictBatch for > 50000 chars', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url, init) => {
      if (String(url).endsWith('/analyze-document')) {
        return jsonResponse({
          summary: {
            segment_count: 1,
            flagged_segment_count: 0,
            special_segment_count: 0,
            has_kvkk: false,
            has_special_category: false,
            risk_level: 'clean',
            risk_score: 0,
            detected_categories: [],
            profile: 'optimized',
            latency_ms: 8,
          },
          segments: [],
        });
      }
      const body = JSON.parse(String(init?.body)) as { texts: string[] };
      return jsonResponse({
        results: body.texts.map((t, idx) =>
          makePredictItem(t, idx === 0 ? ['saglik'] : [], idx === 0),
        ),
        total_latency_ms: 15,
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const shortRes = await analyzeDocument(
      { text: 'Kısa belge metni.' },
      { baseUrl: 'https://api.example.com' },
    );
    expect(shortRes.summary.risk_level).toBe('clean');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockClear();
    const sentence = 'Bu cümle uzun doküman testi için oluşturulmuştur. ';
    const longText = sentence.repeat(1100); // > 50,000 chars
    expect(longText.length).toBeGreaterThan(50000);

    const longRes = await analyzeDocument(
      { text: longText, profile: 'optimized' },
      { baseUrl: 'https://api.example.com' },
    );
    expect(fetchMock.mock.calls.every(([url]) => String(url).endsWith('/predict/batch'))).toBe(true);
    expect(longRes.summary.segment_count).toBeGreaterThan(100);
    expect(longRes.summary.has_special_category).toBe(true);
    expect(longRes.summary.risk_level).toBe('critical');
    expect(longRes.segments[0].text.length).toBeGreaterThan(0);
    expect(longText.slice(longRes.segments[0].start, longRes.segments[0].end)).toBe(
      longRes.segments[0].text,
    );
  });

  it('aborts request when timeoutMs expires', async () => {
    const fetchMock = vi.fn().mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal as AbortSignal | undefined;
          signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      checkHealth({ baseUrl: 'https://api.example.com', timeoutMs: 15, retries: 0 }),
    ).rejects.toBeInstanceOf(KvkkApiError);
  });
});

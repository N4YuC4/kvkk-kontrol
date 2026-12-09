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

function makePredictItem(
  text: string,
  detected: string[] = [],
  special = false,
  probability = 0.9,
): PredictResponse {
  const specialSet = new Set(['saglik', 'biyometrik', 'genetik']);
  const hasSpecial = special || detected.some((k) => specialSet.has(k));
  return {
    text,
    has_kvkk: detected.length > 0,
    has_special_category: hasSpecial,
    risk_level: hasSpecial ? 'critical' : detected.length >= 3 ? 'high' : detected.length > 0 ? 'medium' : 'clean',
    detected,
    scores: detected.map((key, idx) => {
      const isSpecialKey = special || specialSet.has(key);
      return {
        id: idx,
        key,
        label_tr: key === 'saglik' ? 'Sağlık Bilgisi' : key,
        tier: isSpecialKey ? 'ozel_nitelikli' : 'genel',
        probability,
        threshold: 0.5,
        detected: true,
      };
    }),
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
    expect(getApiBaseUrl('https://example.invalid///')).toBe('https://example.invalid');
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
            benchmark: { micro_f1: 0.8162, macro_f1: 0.7918, exact_match: 0.6211, binary_accuracy: 0.9230 },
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

  it('computes chunked risk_score matching backend _compute_document_risk_score across tiers', async () => {
    const sentence = 'Bu cümle uzun doküman testi için oluşturulmuştur. ';
    const longText = sentence.repeat(1100); // > 50,000 chars, 1100 segments

    // Case 1: medium (1 genel category on all segments, prob=0.9)
    // Backend: min(54, 22 + 1*10 + round(1.0*10) + round(0.9*5)) = 22 + 10 + 10 + 4 = 46
    const mediumFetch = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { texts: string[] };
      return jsonResponse({
        results: body.texts.map((t) => makePredictItem(t, ['kimlik'], false, 0.9)),
        total_latency_ms: 10,
      });
    });
    vi.stubGlobal('fetch', mediumFetch);
    const medRes = await analyzeDocument({ text: longText }, { baseUrl: 'https://api.example.com' });
    expect(medRes.summary.risk_level).toBe('medium');
    expect(medRes.summary.risk_score).toBe(46);

    // Case 2: high (3 genel categories across half of segments, prob=0.9)
    // Backend: min(79, 55 + min(3,6)*3 + round(0.5*6)) = 55 + 9 + 3 = 67
    let globalIdx = 0;
    const highFetch = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { texts: string[] };
      return jsonResponse({
        results: body.texts.map((t) => {
          const flagged = globalIdx++ % 2 === 0;
          return makePredictItem(t, flagged ? ['kimlik', 'iletisim', 'finans'] : [], false, 0.9);
        }),
        total_latency_ms: 10,
      });
    });
    vi.stubGlobal('fetch', highFetch);
    const highRes = await analyzeDocument({ text: longText }, { baseUrl: 'https://api.example.com' });
    expect(highRes.summary.risk_level).toBe('high');
    expect(highRes.summary.risk_score).toBe(67);

    // Case 3: critical (1 special + 2 genel categories, max_special_prob=0.9)
    // Backend: min(100, 75 + min(1,4)*5 + min(2,5) + round(0.9*4)) = 75 + 5 + 2 + 4 = 86
    let critSeen = false;
    const critFetch = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { texts: string[] };
      return jsonResponse({
        results: body.texts.map((t) => {
          if (!critSeen) {
            critSeen = true;
            return makePredictItem(t, ['saglik', 'kimlik', 'iletisim'], false, 0.9);
          }
          return makePredictItem(t, [], false, 0.9);
        }),
        total_latency_ms: 10,
      });
    });
    vi.stubGlobal('fetch', critFetch);
    const critRes = await analyzeDocument({ text: longText }, { baseUrl: 'https://api.example.com' });
    expect(critRes.summary.risk_level).toBe('critical');
    expect(critRes.summary.risk_score).toBe(86);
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

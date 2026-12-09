import { segmentTurkishText } from '../lib/segmenter';
import type {
  AnalyzeDocumentResponse,
  CategoryTier,
  DetectedCategorySummary,
  DocumentSegmentResult,
  HealthResponse,
  MetadataResponse,
  PredictResponse,
  RiskLevel,
  SensitivityProfile,
} from '../types/kvkk';

const DEFAULT_API_BASE_URL = '/api';
const MAX_BATCH_SIZE = 64;
const MAX_ANALYZE_CHARS = 50000;
const DEFAULT_TIMEOUT_MS = 25000;
const DEFAULT_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 350;
const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);

export interface ApiRequestOptions {
  baseUrl?: string;
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
}

export interface PredictPayload {
  text: string;
  profile?: SensitivityProfile;
  thresholds?: Record<string, number>;
}

export interface BatchPredictPayload {
  texts: string[];
  profile?: SensitivityProfile;
  thresholds?: Record<string, number>;
}

export interface BatchPredictResponse {
  results: PredictResponse[];
  total_latency_ms: number;
}

export class KvkkApiError extends Error {
  status?: number;
  isTimeout: boolean;

  constructor(message: string, options?: { status?: number; isTimeout?: boolean }) {
    super(message);
    this.name = 'KvkkApiError';
    this.status = options?.status;
    this.isTimeout = options?.isTimeout ?? false;
  }
}

export function getApiBaseUrl(override?: string): string {
  const raw = override ?? import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  return String(raw).trim().replace(/\/+$/, '');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestJson<T>(
  path: string,
  init: RequestInit,
  options: ApiRequestOptions = {},
): Promise<T> {
  const baseUrl = getApiBaseUrl(options.baseUrl);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options.retries ?? DEFAULT_RETRIES;
  const baseDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw new KvkkApiError('İstek kullanıcı tarafından iptal edildi.');
    }

    const controller = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(init.headers ?? {}),
        },
      });

      if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try {
          const errorJson = (await response.json()) as { detail?: string };
          if (errorJson?.detail) {
            detail = String(errorJson.detail);
          }
        } catch {
          // Ignore non-JSON error body
        }

        const err = new KvkkApiError(detail, { status: response.status });
        if (RETRYABLE_STATUS_CODES.has(response.status) && attempt < maxRetries) {
          lastError = err;
          await sleep(baseDelayMs * (attempt + 1));
          continue;
        }
        throw err;
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof KvkkApiError) {
        throw error;
      }

      const isAbort =
        error instanceof DOMException
          ? error.name === 'AbortError'
          : (error as { name?: string })?.name === 'AbortError';

      if (isAbort && options.signal?.aborted && !timedOut) {
        throw new KvkkApiError('İstek iptal edildi.');
      }

      const wrapped = new KvkkApiError(
        timedOut
          ? `Sunucu ${timeoutMs} ms içinde yanıt vermedi (zaman aşımı).`
          : error instanceof Error
            ? error.message
            : 'Ağ hatası oluştu.',
        { isTimeout: timedOut },
      );

      if (attempt < maxRetries && !options.signal?.aborted) {
        lastError = wrapped;
        await sleep(baseDelayMs * (attempt + 1));
        continue;
      }
      throw wrapped;
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  throw lastError instanceof KvkkApiError
    ? lastError
    : new KvkkApiError('Beklenmeyen API hatası.');
}

export function checkHealth(options?: ApiRequestOptions): Promise<HealthResponse> {
  return requestJson<HealthResponse>('/health', { method: 'GET' }, options);
}

export function fetchMetadata(options?: ApiRequestOptions): Promise<MetadataResponse> {
  return requestJson<MetadataResponse>('/metadata', { method: 'GET' }, options);
}

export function predictText(
  payload: PredictPayload,
  options?: ApiRequestOptions,
): Promise<PredictResponse> {
  return requestJson<PredictResponse>(
    '/predict',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    options,
  );
}

export async function predictBatch(
  payload: BatchPredictPayload,
  options?: ApiRequestOptions,
): Promise<BatchPredictResponse> {
  if (payload.texts.length === 0) {
    return { results: [], total_latency_ms: 0 };
  }

  if (payload.texts.length <= MAX_BATCH_SIZE) {
    return requestJson<BatchPredictResponse>(
      '/predict/batch',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      options,
    );
  }

  const allResults: PredictResponse[] = [];
  let totalLatency = 0;

  for (let i = 0; i < payload.texts.length; i += MAX_BATCH_SIZE) {
    const chunk = payload.texts.slice(i, i + MAX_BATCH_SIZE);
    const res = await requestJson<BatchPredictResponse>(
      '/predict/batch',
      {
        method: 'POST',
        body: JSON.stringify({
          texts: chunk,
          profile: payload.profile,
          thresholds: payload.thresholds,
        }),
      },
      options,
    );
    allResults.push(...res.results);
    totalLatency += res.total_latency_ms;
  }

  return {
    results: allResults,
    total_latency_ms: Math.round(totalLatency * 100) / 100,
  };
}

function roundHalfToEven(value: number): number {
  const floored = Math.floor(value);
  const frac = value - floored;
  if (Math.abs(frac - 0.5) < 1e-9) {
    return floored % 2 === 0 ? floored : floored + 1;
  }
  return Math.round(value);
}

/** Match backend `_compute_document_risk_score` for >50,000-char chunked fallback. */
function computeChunkedRiskScore(
  riskLevel: RiskLevel,
  segmentCount: number,
  flaggedCount: number,
  uniqueSpecialCount: number,
  uniqueGenelCount: number,
  maxProb: number,
  maxSpecialProb: number,
): number {
  if (riskLevel === 'clean' || flaggedCount === 0 || segmentCount === 0) {
    return 0;
  }
  const flaggedRatio = flaggedCount / Math.max(1, segmentCount);
  if (riskLevel === 'critical') {
    const effectiveSpecialProb = uniqueSpecialCount > 0 ? maxSpecialProb : maxProb;
    const score =
      75 +
      Math.min(uniqueSpecialCount, 4) * 5 +
      Math.min(uniqueGenelCount, 5) +
      roundHalfToEven(effectiveSpecialProb * 4);
    return Math.min(100, score);
  }
  if (riskLevel === 'high') {
    const score =
      55 + Math.min(uniqueGenelCount, 6) * 3 + roundHalfToEven(flaggedRatio * 6);
    return Math.min(79, score);
  }
  const score =
    22 +
    uniqueGenelCount * 10 +
    roundHalfToEven(flaggedRatio * 10) +
    roundHalfToEven(maxProb * 5);
  return Math.min(54, score);
}

export async function analyzeDocument(
  payload: PredictPayload,
  options?: ApiRequestOptions,
): Promise<AnalyzeDocumentResponse> {
  const profile: SensitivityProfile = payload.profile ?? 'optimized';

  if (payload.text.length <= MAX_ANALYZE_CHARS) {
    return requestJson<AnalyzeDocumentResponse>(
      '/analyze-document',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      options,
    );
  }

  // Fallback for documents > 50,000 chars: segment locally and call chunked /predict/batch
  const segments = segmentTurkishText(payload.text);
  if (segments.length === 0) {
    return {
      summary: {
        segment_count: 0,
        flagged_segment_count: 0,
        special_segment_count: 0,
        has_kvkk: false,
        has_special_category: false,
        risk_level: 'clean',
        risk_score: 0,
        detected_categories: [],
        profile,
        latency_ms: 0,
      },
      segments: [],
    };
  }

  const batchResponse = await predictBatch(
    {
      texts: segments.map((s) => s.text),
      profile,
      thresholds: payload.thresholds,
    },
    options,
  );

  let flaggedCount = 0;
  let specialCount = 0;
  let hasSpecial = false;
  let maxProb = 0;
  let maxSpecialProb = 0;

  const categoryAgg = new Map<
    string,
    { label_tr: string; tier: CategoryTier; count: number; max_probability: number }
  >();

  const segmentResults: DocumentSegmentResult[] = segments.map((seg, idx) => {
    const pred = batchResponse.results[idx];
    if (pred.has_kvkk) flaggedCount++;
    if (pred.has_special_category) {
      specialCount++;
      hasSpecial = true;
    }

    for (const score of pred.scores) {
      if (score.detected) {
        if (score.probability > maxProb) {
          maxProb = score.probability;
        }
        if (score.tier === 'ozel_nitelikli' && score.probability > maxSpecialProb) {
          maxSpecialProb = score.probability;
        }
        const existing = categoryAgg.get(score.key);
        if (existing) {
          existing.count += 1;
          existing.max_probability = Math.max(existing.max_probability, score.probability);
        } else {
          categoryAgg.set(score.key, {
            label_tr: score.label_tr,
            tier: score.tier,
            count: 1,
            max_probability: score.probability,
          });
        }
      }
    }

    return {
      index: seg.index,
      text: seg.text,
      start: seg.start,
      end: seg.end,
      has_kvkk: pred.has_kvkk,
      has_special_category: pred.has_special_category,
      risk_level: pred.risk_level,
      detected: pred.detected,
      scores: pred.scores,
    };
  });

  const detectedCategories: DetectedCategorySummary[] = Array.from(categoryAgg.entries())
    .map(([key, info]) => ({
      key,
      label_tr: info.label_tr,
      tier: info.tier,
      count: info.count,
      max_probability: Math.round(info.max_probability * 10000) / 10000,
    }))
    .sort((a, b) => {
      if (a.tier !== b.tier) return a.tier === 'ozel_nitelikli' ? -1 : 1;
      if (a.count !== b.count) return b.count - a.count;
      return b.max_probability - a.max_probability;
    });

  const docRisk: RiskLevel =
    categoryAgg.size === 0
      ? 'clean'
      : hasSpecial
        ? 'critical'
        : categoryAgg.size >= 3
          ? 'high'
          : 'medium';

  const uniqueSpecialCount = detectedCategories.filter(
    (c) => c.tier === 'ozel_nitelikli',
  ).length;
  const uniqueGenelCount = detectedCategories.length - uniqueSpecialCount;

  return {
    summary: {
      segment_count: segmentResults.length,
      flagged_segment_count: flaggedCount,
      special_segment_count: specialCount,
      has_kvkk: flaggedCount > 0,
      has_special_category: hasSpecial,
      risk_level: docRisk,
      risk_score: computeChunkedRiskScore(
        docRisk,
        segmentResults.length,
        flaggedCount,
        uniqueSpecialCount,
        uniqueGenelCount,
        maxProb,
        maxSpecialProb,
      ),
      detected_categories: detectedCategories,
      profile,
      latency_ms: batchResponse.total_latency_ms,
    },
    segments: segmentResults,
  };
}

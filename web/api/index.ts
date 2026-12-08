const ALLOWED_GET_PATHS = new Set(['health', 'metadata']);
const ALLOWED_POST_PATHS = new Set(['predict', 'predict/batch', 'analyze-document']);
const UPSTREAM_TIMEOUT_MS = 55000;

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function extractSubpath(request: Request): string {
  const url = new URL(request.url);
  const queryPath = url.searchParams.get('path');
  const raw = queryPath !== null ? queryPath : url.pathname.replace(/^\/api\/?/, '');
  return raw.replace(/^\/+|\/+$/g, '');
}

async function handleProxy(
  request: Request,
  method: 'GET' | 'POST',
  allowedPaths: Set<string>,
): Promise<Response> {
  const apiBaseUrl = (process.env.API_BASE_URL ?? '').trim().replace(/\/+$/, '');
  if (!apiBaseUrl) {
    return jsonResponse({ detail: 'API proxy yapılandırılmadı.' }, 500);
  }

  const subpath = extractSubpath(request);
  if (!allowedPaths.has(subpath)) {
    return jsonResponse({ detail: 'Not Found' }, 404);
  }

  const apiInternalKey = (process.env.API_INTERNAL_KEY ?? '').trim();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiInternalKey) {
    headers['X-Internal-Key'] = apiInternalKey;
  }

  try {
    const upstream = await fetch(`${apiBaseUrl}/${subpath}`, {
      method,
      headers,
      body: method === 'POST' ? await request.text() : undefined,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    const responseBody = await upstream.text();
    const contentType = upstream.headers.get('content-type') ?? 'application/json';

    return new Response(responseBody, {
      status: upstream.status,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return jsonResponse({ detail: 'Çıkarım servisine ulaşılamadı.' }, 502);
  }
}

export async function GET(request: Request): Promise<Response> {
  return handleProxy(request, 'GET', ALLOWED_GET_PATHS);
}

export async function POST(request: Request): Promise<Response> {
  return handleProxy(request, 'POST', ALLOWED_POST_PATHS);
}

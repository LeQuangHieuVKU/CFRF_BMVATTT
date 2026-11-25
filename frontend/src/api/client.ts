import type { ApiErrorPayload, CsrfTokenResponse } from '../types/api';

export class ApiError extends Error {
  status: number;
  error: string;
  reasonCode: string;
  path: string;
  correlationId: string;
  timestamp: string;

  constructor(payload: Partial<ApiErrorPayload> & { status: number; message: string }) {
    super(payload.message);
    this.name = 'ApiError';
    this.status = payload.status;
    this.error = payload.error ?? 'Request Failed';
    this.reasonCode = payload.reasonCode ?? `HTTP_${payload.status}`;
    this.path = payload.path ?? '';
    this.correlationId = payload.correlationId ?? '';
    this.timestamp = payload.timestamp ?? new Date().toISOString();
  }
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

let cachedCsrf: CsrfTokenResponse | null = null;
let csrfInFlight: Promise<CsrfTokenResponse> | null = null;

export function clearCsrfCache(): void {
  cachedCsrf = null;
  csrfInFlight = null;
}

export async function fetchCsrfToken(forceRefresh = false): Promise<CsrfTokenResponse> {
  if (cachedCsrf && !forceRefresh) {
    return cachedCsrf;
  }
  if (csrfInFlight && !forceRefresh) {
    return csrfInFlight;
  }

  const req = fetch('/api/auth/csrf', {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
    .then(async (res) => {
      if (!res.ok) {
        throw await buildApiError(res);
      }
      const data = (await res.json()) as CsrfTokenResponse;
      cachedCsrf = data;
      return data;
    })
    .finally(() => {
      csrfInFlight = null;
    });

  csrfInFlight = req;
  return req;
}

async function buildApiError(res: Response): Promise<ApiError> {
  const ct = res.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) {
    try {
      const payload = (await res.json()) as Partial<ApiErrorPayload>;
      return new ApiError({
        status: payload.status ?? res.status,
        error: payload.error ?? res.statusText,
        reasonCode: payload.reasonCode ?? `HTTP_${res.status}`,
        message: payload.message ?? `Request failed with HTTP ${res.status}`,
        path: payload.path ?? res.url,
        correlationId: payload.correlationId ?? '',
        timestamp: payload.timestamp ?? new Date().toISOString(),
      });
    } catch {
      // fall through to text handling
    }
  }
  let text = '';
  try {
    text = await res.text();
  } catch {
    text = '';
  }
  return new ApiError({
    status: res.status,
    error: res.statusText || 'Error',
    reasonCode: `HTTP_${res.status}`,
    message: text || `Request failed with HTTP ${res.status}`,
    path: res.url,
  });
}

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  skipCsrf?: boolean;
  retryOnCsrfFailure?: boolean;
  responseType?: 'json' | 'text';
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isMutating = MUTATING_METHODS.has(method);
  const shouldAttachCsrf = isMutating && !options.skipCsrf;
  const allowRetry =
    options.retryOnCsrfFailure ?? (shouldAttachCsrf && !path.startsWith('/api/lab/'));

  const execute = async (forceCsrfRefresh: boolean): Promise<Response> => {
    const headers: Record<string, string> = {
      Accept: options.responseType === 'text' ? 'text/plain, text/markdown, */*' : 'application/json',
      ...(options.headers ?? {}),
    };

    if (shouldAttachCsrf) {
      const csrf = await fetchCsrfToken(forceCsrfRefresh);
      const headerName = csrf.headerName || 'X-CSRF-TOKEN';
      if (!headers[headerName]) {
        headers[headerName] = csrf.token;
      }
    }

    let requestBody: BodyInit | undefined;
    if (options.body !== undefined) {
      if (
        typeof options.body === 'string' ||
        options.body instanceof URLSearchParams ||
        options.body instanceof FormData
      ) {
        requestBody = options.body;
      } else {
        if (!headers['Content-Type']) {
          headers['Content-Type'] = 'application/json';
        }
        requestBody = JSON.stringify(options.body);
      }
    }

    return fetch(path, {
      method,
      credentials: 'include',
      headers,
      body: requestBody,
    });
  };

  let res = await execute(false);

  if (res.status === 403 && allowRetry) {
    const cloned = res.clone();
    try {
      const errBody = (await cloned.json()) as Partial<ApiErrorPayload>;
      if (
        errBody.reasonCode === 'CSRF_TOKEN_INVALID' ||
        errBody.reasonCode === 'CSRF_TOKEN_MISMATCH' ||
        errBody.reasonCode === 'CSRF_TOKEN_MISSING'
      ) {
        clearCsrfCache();
        res = await execute(true);
      }
    } catch {
      // keep original 403
    }
  }

  if (!res.ok) {
    throw await buildApiError(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  if (options.responseType === 'text') {
    return (await res.text()) as T;
  }

  return (await res.json()) as T;
}

export interface RawProbeResult {
  status: number;
  ok: boolean;
  durationMs: number;
  data: Record<string, unknown> | null;
  error: ApiErrorPayload | null;
  rawText: string;
}

export async function rawLabProbe(
  path: string,
  options: {
    method?: string;
    headers?: Record<string, string>;
    body?: BodyInit;
  } = {},
): Promise<RawProbeResult> {
  const started = performance.now();
  const res = await fetch(path, {
    method: options.method ?? 'POST',
    credentials: 'include',
    headers: options.headers,
    body: options.body,
  });
  const durationMs = Math.round(performance.now() - started);
  const rawText = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }

  return {
    status: res.status,
    ok: res.ok,
    durationMs,
    data: res.ok ? parsed : null,
    error: !res.ok && parsed ? (parsed as unknown as ApiErrorPayload) : null,
    rawText,
  };
}

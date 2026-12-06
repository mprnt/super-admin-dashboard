'use client';

/**
 * The browser's only route to the platform API: /api/proxy/*, on this origin.
 * It carries no credential. The httpOnly cookies go with it automatically, and
 * the proxy attaches the token on the server.
 */

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type Scalar = string | number | boolean | null | undefined;

/** A query string from the defined parameters only. Empty values are left out. */
export function qs(params: Record<string, Scalar>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') continue;
    sp.set(key, String(value));
  }
  const out = sp.toString();
  return out ? `?${out}` : '';
}

/** Path segment safe for an id. */
export function seg(value: string): string {
  return encodeURIComponent(value);
}

/** Identical GETs started together share one request, so a page and the shell do not both ask. */
const inflight = new Map<string, Promise<unknown>>();

const BUSY = new Set([429, 502, 503, 504]);
const RETRY_DELAYS_MS = [900, 2200, 4500];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function send<T>(method: string, path: string, body: unknown): Promise<T> {
  const hasBody = body !== undefined;
  // Only a read is repeated. A change is sent once: repeating it could do it twice.
  const attempts = method === 'GET' ? RETRY_DELAYS_MS.length + 1 : 1;

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`/api/proxy/${path}`, {
      method,
      headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
      body: hasBody ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (BUSY.has(res.status) && attempt < attempts - 1) {
      const retryAfter = Number(res.headers.get('retry-after'));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 8000) : (RETRY_DELAYS_MS[attempt] ?? 4500);
      await sleep(wait + Math.round(Math.random() * 300));
      continue;
    }
    return readResponse<T>(res);
  }
}

export function call<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  if (method !== 'GET') return send<T>(method, path, body);
  const pending = inflight.get(path) as Promise<T> | undefined;
  if (pending) return pending;
  const request = send<T>(method, path, undefined).finally(() => inflight.delete(path));
  inflight.set(path, request);
  return request;
}

/**
 * Sends a file as a form. The browser sets the multipart boundary itself, so no
 * Content-Type header is passed; the proxy forwards the one the browser chose.
 */
export async function upload<T = unknown>(path: string, form: FormData): Promise<T> {
  const res = await fetch(`/api/proxy/${path}`, {
    method: 'POST',
    body: form,
    credentials: 'same-origin',
    cache: 'no-store',
  });

  return readResponse<T>(res);
}

async function readResponse<T>(res: Response): Promise<T> {
  const json = (await res.json().catch(() => ({}))) as {
    data?: T;
    message?: string;
    code?: string;
  };

  if (!res.ok) {
    if (res.status === 401 && res.headers.get('x-mprnt-session-expired') === '1') {
      window.location.assign('/login?notice=expired');
      throw new ApiError('Your session has ended', 401);
    }
    if (
      res.status === 403 &&
      json.code === 'PASSWORD_CHANGE_REQUIRED' &&
      !window.location.pathname.startsWith('/account')
    ) {
      window.location.assign('/account?first=1');
    }
    throw new ApiError(json.message || plainStatus(res.status), res.status, json.code);
  }

  return (json.data ?? json) as T;
}

/** Downloads a non-JSON response (a CSV export) through the proxy. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const res = await fetch(`/api/proxy/${path}`, { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { message?: string };
    throw new ApiError(json.message || `Download failed (${res.status})`, res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** What a status means to an operator, instead of the number alone. */
function plainStatus(status: number): string {
  if (status === 429) return 'The server is busy right now. Wait a few seconds and try again.';
  if (status === 502 || status === 503 || status === 504) return 'The platform API is not answering. Try again in a moment.';
  if (status === 404) return 'That was not found. It may have been removed.';
  if (status === 403) return 'Your account is not allowed to do that.';
  return `Something went wrong (error ${status}).`;
}

export function messageOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong';
}

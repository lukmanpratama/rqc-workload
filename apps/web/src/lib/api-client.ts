import { type ApiFailure, type ApiSuccess, CSRF_HEADER_VALUE, type ErrorCode } from '@rqc/shared';

const nextApiBaseUrl =
  typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_API_BASE_URL : undefined;
const API_BASE_URL = nextApiBaseUrl ?? import.meta.env.VITE_API_BASE_URL;
const DEFAULT_TIMEOUT_MS = 15_000;

/** URL untuk elemen yang dimuat browser sendiri, misalnya <img>. */
export function apiUrl(endpoint: string): string {
  return `${API_BASE_URL}${endpoint}`;
}

/** Pesan yang layak ditampilkan; detail validasi lebih jelas daripada pesan umumnya. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Respons server tidak dikenali.';
  if (error.code === 'PAYLOAD_TOO_LARGE') return 'Ukuran file terlalu besar.';
  const detail = error.details[0] as { message?: unknown } | undefined;
  return typeof detail?.message === 'string' ? detail.message : error.message;
}

export type ApiErrorKind =
  | 'network'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'validation'
  | 'server'
  | 'request';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly code: ErrorCode | null;
  readonly details: unknown[];

  constructor(
    kind: ApiErrorKind,
    message: string,
    options: { status?: number; code?: ErrorCode; details?: unknown[] } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = options.status ?? null;
    this.code = options.code ?? null;
    this.details = options.details ?? [];
  }
}

let unauthorizedHandler: (() => void) | null = null;

/** Dipasang oleh modul auth untuk mengarahkan ke halaman login. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function kindFromStatus(status: number): ApiErrorKind {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 400 || status === 422) return 'validation';
  if (status >= 500) return 'server';
  return 'request';
}

export interface ApiRequestOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiRequestOptions = {},
): Promise<ApiSuccess<T>> {
  if (!API_BASE_URL) {
    throw new Error('API base URL belum diisi. Atur VITE_API_BASE_URL atau NEXT_PUBLIC_API_BASE_URL.');
  }

  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal, headers, ...init } = options;
  const requestHeaders = new Headers(headers);
  requestHeaders.set('X-Requested-With', CSRF_HEADER_VALUE);
  // FormData dibiarkan: browser yang menentukan multipart boundary.
  if (typeof init.body === 'string' && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  const timeout = AbortSignal.timeout(timeoutMs);
  let response: Response;
  let body: ApiSuccess<T> | ApiFailure | null;

  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...init,
      headers: requestHeaders,
      credentials: 'include',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    body = (await response.json().catch(() => null)) as ApiSuccess<T> | ApiFailure | null;
  } catch (error) {
    // Pembatalan dari pemanggil diteruskan apa adanya (dipakai TanStack Query).
    if (signal?.aborted) throw error;
    if (timeout.aborted) {
      throw new ApiError('timeout', 'Server terlalu lama merespons');
    }
    throw new ApiError('network', 'Server tidak dapat dihubungi. Periksa koneksi jaringan.');
  }

  if (response.ok && body?.success) return body;

  if (response.status === 401) unauthorizedHandler?.();

  const failure = body && !body.success ? body : null;
  throw new ApiError(
    response.ok ? 'server' : kindFromStatus(response.status),
    failure?.message ?? 'Terjadi kesalahan pada server',
    { status: response.status, code: failure?.error.code, details: failure?.error.details },
  );
}

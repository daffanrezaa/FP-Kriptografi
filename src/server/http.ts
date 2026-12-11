import { CryptoError } from '../lib/errors';

export type ApiErrorCode = string;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message?: string,
    readonly headers?: Record<string, string>,
  ) {
    super(message ?? code);
    this.name = 'ApiError';
  }
}

export function json(data: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(data, { status, headers });
}

export function noContent(headers?: HeadersInit): Response {
  return new Response(null, { status: 204, headers });
}

function errorResponse(status: number, code: string, message: string, headers?: HeadersInit): Response {
  return json({ error: { code, message } }, status, headers);
}

/** Wraps a handler: ApiError -> its status, CryptoError -> 422, anything else -> 500 (no details leaked). */
export function route(fn: (req: Request) => Promise<Response> | Response): (req: Request) => Promise<Response> {
  return async (req) => {
    void req.url; // reading the request makes the handler dynamic under Cache Components
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof ApiError) return errorResponse(e.status, e.code, e.message, e.headers);
      if (e instanceof CryptoError) return errorResponse(422, e.code, e.message);
      console.error('unhandled API error:', e instanceof Error ? e.message : 'unknown');
      return errorResponse(500, 'INTERNAL', 'Internal server error');
    }
  };
}

const MAX_BODY_CHARS = 64 * 1024;

/** Parses a JSON object body; empty body = {}. Throws 400 BAD_REQUEST otherwise. */
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > MAX_BODY_CHARS) throw new ApiError(400, 'BAD_REQUEST', 'body too large');
  if (!text.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ApiError(400, 'BAD_REQUEST', 'body is not valid JSON');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new ApiError(400, 'BAD_REQUEST', 'body must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}

export function reqString(body: Record<string, unknown>, key: string): string {
  const v = body[key];
  if (typeof v !== 'string' || v === '') throw new ApiError(400, 'BAD_REQUEST', `"${key}" must be a non-empty string`);
  return v;
}

export function reqInt(body: Record<string, unknown>, key: string): number {
  const v = body[key];
  if (typeof v !== 'number' || !Number.isSafeInteger(v)) throw new ApiError(400, 'BAD_REQUEST', `"${key}" must be an integer`);
  return v;
}

/** `?periodId=` as an integer, else 400 BAD_REQUEST. */
export function queryPeriodId(req: Request): number {
  const v = new URL(req.url).searchParams.get('periodId');
  if (v === null || !/^\d+$/.test(v)) throw new ApiError(400, 'BAD_REQUEST', 'periodId query parameter must be an integer');
  return Number(v);
}

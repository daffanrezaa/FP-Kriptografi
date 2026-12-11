import * as login from '@/app/api/auth/login/route';
import * as logout from '@/app/api/auth/logout/route';
import * as me from '@/app/api/auth/me/route';
import * as periods from '@/app/api/periods/route';
import * as tokenSession from '@/app/api/token/session/route';
import * as tokenSign from '@/app/api/token/sign/route';
import * as evaluations from '@/app/api/evaluations/route';
import * as summary from '@/app/api/panitia/summary/route';
import * as issuance from '@/app/api/panitia/issuance/route';
import * as panitiaEvals from '@/app/api/panitia/evaluations/route';
import * as nullifiers from '@/app/api/panitia/nullifiers/route';
import * as labConfig from '@/app/api/lab/config/route';
import * as labSession from '@/app/api/lab/session/route';
import * as labSign from '@/app/api/lab/sign/route';
import * as labReset from '@/app/api/lab/reset/route';

type Handler = (req: Request) => Promise<Response>;
const routes: Record<string, Partial<Record<string, Handler>>> = {
  '/api/auth/login': login, '/api/auth/logout': logout, '/api/auth/me': me, '/api/periods': periods,
  '/api/token/session': tokenSession, '/api/token/sign': tokenSign, '/api/evaluations': evaluations,
  '/api/panitia/summary': summary, '/api/panitia/issuance': issuance, '/api/panitia/evaluations': panitiaEvals,
  '/api/panitia/nullifiers': nullifiers, '/api/lab/config': labConfig, '/api/lab/session': labSession,
  '/api/lab/sign': labSign, '/api/lab/reset': labReset,
};

/** A `fetch` that calls the route handlers in-process and keeps a tiny cookie jar. For tests only. */
export function handlerFetch(): typeof fetch & { cookie: () => string | null } {
  let jar: string | null = null;
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://test');
    const handler = routes[url.pathname]?.[(init?.method ?? 'GET').toUpperCase()];
    if (!handler) return new Response(null, { status: 404 });
    const headers = new Headers(init?.headers);
    if (jar && init?.credentials !== 'omit') headers.set('cookie', jar);
    const res = await handler(new Request(url, { ...init, headers }));
    const set = res.headers.get('set-cookie');
    if (set) jar = set.startsWith('edom_sid=;') ? null : set.split(';')[0]!;
    return res;
  }) as typeof fetch & { cookie: () => string | null };
  f.cookie = () => jar;
  return f;
}

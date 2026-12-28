import createClient, { type Middleware } from "openapi-fetch";
import type { paths } from "@/lib/api/schema";
import { API_URL } from "@/lib/api/mode";
import { CONNECTION_PROBLEM, isReadable, SOMETHING_WENT_WRONG } from "@/lib/errors";

/** The server's error envelope (BACKEND_PLAN.md section 8.2). */
export class ApiError extends Error {
  // Plain fields, not constructor parameter properties, so `node --test` can strip the types.
  readonly status: number;
  readonly code: string;
  readonly details: { field?: string; messages?: string[] }[];

  constructor(status: number, code: string, message: string, details: { field?: string; messages?: string[] }[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** The first message for each field, keyed by the server's field name (e.g. "codes.waec"). */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const d of this.details) if (d.field && d.messages?.[0] && !(d.field in out)) out[d.field] = d.messages[0];
    return out;
  }
}

/** What to say when the server's answer has no message written for people (a proxy's error page, a lost connection). */
const BY_STATUS: Record<number, [string, string]> = {
  0: ["NETWORK", CONNECTION_PROBLEM],
  401: ["UNAUTHENTICATED", "Your session has ended. Sign in again."],
  403: ["FORBIDDEN", "You are not allowed to do that."],
  404: ["NOT_FOUND", "That could not be found. It may have been removed."],
  408: ["TIMEOUT", "That took too long. Try again."],
  413: ["TOO_LARGE", "That is too large to send. Choose a smaller file."],
  419: ["PAGE_EXPIRED", "This page has expired. Reload it and try again."],
  429: ["RATE_LIMITED", "Too many requests. Wait a moment and try again."],
  502: ["UNAVAILABLE", "Katon360 Classroom is not answering just now. Try again in a few minutes."],
  503: ["UNAVAILABLE", "Katon360 Classroom is being updated. Try again in a few minutes."],
  504: ["TIMEOUT", "Katon360 Classroom took too long to answer. Try again."],
};

export function toApiError(status: number, body: unknown): ApiError {
  const e = (body as { error?: { code?: string; message?: string; details?: ApiError["details"] } } | null)?.error;
  const [code, said] = BY_STATUS[status] ?? (status >= 500 ? ["SERVER_ERROR", "Something went wrong on our side. Try again in a moment."] : ["UNEXPECTED", SOMETHING_WENT_WRONG]);
  // The server words its errors for people; anything else (an old server, a proxy) gets ours.
  if (e?.code) return new ApiError(status, e.code, isReadable(e.message) ? e.message : said, Array.isArray(e.details) ? e.details : []);
  return new ApiError(status, code, said);
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
}

let csrf: Promise<void> | null = null;
/** Sanctum's CSRF cookie, fetched once before the first write. */
function ensureCsrfCookie(): Promise<void> {
  if (readCookie("XSRF-TOKEN")) return Promise.resolve();
  csrf ??= fetch(`${API_URL}/sanctum/csrf-cookie`, { credentials: "include" }).then(
    () => undefined,
    () => undefined,
  );
  return csrf.finally(() => (csrf = null));
}

let scopeInAddress = false;
/** The server said (by answering GET me/start) that reads may name their school and session in the address. */
export function sendScopeInAddress(): void {
  scopeInAddress = true;
}

/**
 * A read's school and session, moved from its headers into its address. With
 * headers of our own the browser first asks the server's permission, an extra
 * round trip for every address it hasn't asked lately; without them it doesn't.
 */
export function withScopeInAddress(request: Request): Request {
  const url = new URL(request.url);
  const names = { "X-Workspace": "_workspace", "X-Academic-Session": "_session" };
  const present = Object.entries(names).filter(([header]) => request.headers.get(header));
  if (present.length === 0) return request;
  for (const [header, name] of present) url.searchParams.set(name, request.headers.get(header)!);
  const moved = new Request(url, request);
  for (const [header] of present) moved.headers.delete(header);
  return moved;
}

/** The web app signs in with the session cookie (cpback BACKEND_PLAN.md section 7), so every write carries the CSRF token. */
const session: Middleware = {
  async onRequest({ request }) {
    request.headers.set("Accept", "application/json");
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      await ensureCsrfCookie();
      const token = readCookie("XSRF-TOKEN");
      if (token) request.headers.set("X-XSRF-TOKEN", token);
    }
    return request.method === "GET" && scopeInAddress ? withScopeInAddress(request) : request;
  },
};

export const api = createClient<paths>({ baseUrl: `${API_URL}/api`, credentials: "include" });
api.use(session);

/** The data of a call, or its error envelope thrown as an ApiError. */
export async function unwrap<T>(call: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  let res: { data?: T; error?: unknown; response: Response };
  try {
    res = await call;
  } catch {
    throw toApiError(0, null);
  }
  if (!res.response.ok) throw toApiError(res.response.status, res.error);
  return res.data as T;
}

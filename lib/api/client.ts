import createClient, { type Middleware } from "openapi-fetch";
import type { paths } from "@/lib/api/schema";
import { API_URL } from "@/lib/api/mode";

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

export function toApiError(status: number, body: unknown): ApiError {
  const e = (body as { error?: { code?: string; message?: string; details?: ApiError["details"] } } | null)?.error;
  if (e?.code) return new ApiError(status, e.code, e.message ?? "Something went wrong.", Array.isArray(e.details) ? e.details : []);
  return new ApiError(status, status === 0 ? "NETWORK" : "UNEXPECTED", status === 0 ? "Can't reach the server. Check your connection and try again." : "Something went wrong. Try again.");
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

/** The web app signs in with the session cookie (cpback BACKEND_PLAN.md section 7), so every write carries the CSRF token. */
const session: Middleware = {
  async onRequest({ request }) {
    request.headers.set("Accept", "application/json");
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      await ensureCsrfCookie();
      const token = readCookie("XSRF-TOKEN");
      if (token) request.headers.set("X-XSRF-TOKEN", token);
    }
    return request;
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

// Browser calls go to this site's own origin under /api/*. next.config.ts rewrites them to the
// FastAPI service (API_INTERNAL_URL), so the workspace cookie `bd_ws` stays first-party.
// Forwards the page's ?simulate= flag so demo flags reach the API.
// `seeded` is sticky for the tab (sessionStorage), so it survives in-app navigation that drops
// the query string; clearing sessionStorage ends it.

function simulateFlag(): string | null {
  const sim = new URLSearchParams(window.location.search).get("simulate");
  if (sim === "seeded") sessionStorage.setItem("simulate", "seeded");
  return sim ?? sessionStorage.getItem("simulate");
}

export function apiUrl(path: string, simulate?: string | null): string {
  const url = new URL(`/api${path}`, window.location.origin);
  const sim = simulate ?? simulateFlag();
  if (sim) url.searchParams.set("simulate", sim);
  return url.pathname + url.search;
}

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; message: string; errors: Record<string, string> };

// The first request of a new visitor creates the workspace and sets the cookie. Requests that
// start before that cookie exists wait for the first one, so one visitor never gets two workspaces.
let firstCall: Promise<unknown> | null = null;

function hasWorkspaceCookie(): boolean {
  return document.cookie.split(";").some((c) => c.trim().startsWith("bd_ws="));
}

export async function api<T>(
  path: string,
  init: RequestInit & { simulate?: string | null; fallback?: string } = {},
): Promise<ApiResult<T>> {
  const { simulate, fallback, ...rest } = init;
  const fallbackMessage = fallback ?? "Something went wrong. Please try again.";
  if (!hasWorkspaceCookie() && firstCall) {
    await firstCall.catch(() => undefined);
  }
  const isForm = typeof FormData !== "undefined" && rest.body instanceof FormData;
  const headers = new Headers(rest.headers);
  if (rest.body && !isForm && !headers.has("content-type")) headers.set("content-type", "application/json");
  const request = fetch(apiUrl(path, simulate), { cache: "no-store", credentials: "same-origin", ...rest, headers });
  if (!hasWorkspaceCookie() && !firstCall) firstCall = request;
  try {
    const res = await request;
    const body: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, status: res.status, data: body as T };
    const obj = (body && typeof body === "object" ? body : {}) as { message?: unknown; errors?: unknown; detail?: unknown };
    const message =
      (typeof obj.message === "string" && obj.message) || (typeof obj.detail === "string" && obj.detail) || fallbackMessage;
    const errors = obj.errors && typeof obj.errors === "object" ? (obj.errors as Record<string, string>) : {};
    return { ok: false, status: res.status, message, errors };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "Can't reach the server. Check your connection and try again.",
      errors: {},
    };
  }
}

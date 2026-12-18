import { NextResponse, type NextRequest } from "next/server";

// A brief or project page for an unknown ID answers HTTP 404 (not a 200 "soft 404").
// With Cache Components the page shell streams before the page can check the ID, so the check
// runs here, before the response starts. It asks the api, with the visitor's workspace cookie.
const API_INTERNAL_URL = (process.env.API_INTERNAL_URL ?? "http://localhost:8000").replace(/\/+$/, "");

export async function proxy(req: NextRequest) {
  const [, kind, rawId, extra] = req.nextUrl.pathname.split("/");
  let id = "";
  try {
    id = decodeURIComponent(rawId ?? "");
  } catch {
    // Malformed %-sequence: no record can have this ID.
    return NextResponse.rewrite(new URL("/record-not-found", req.url), { status: 404 });
  }
  if (!id || id === "new" || extra !== undefined) return NextResponse.next();
  try {
    const res = await fetch(`${API_INTERNAL_URL}/api/exists/${kind}/${encodeURIComponent(id)}`, {
      headers: { cookie: req.headers.get("cookie") ?? "" },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (res.status === 404) {
      // Rewrite to a path no route matches: Next renders app/not-found.tsx with status 404.
      return NextResponse.rewrite(new URL("/record-not-found", req.url), { status: 404 });
    }
  } catch {
    // api unreachable: let the page load; it shows its own error state.
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/briefs/:id", "/projects/:id"],
};

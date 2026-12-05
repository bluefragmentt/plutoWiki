import { NextResponse } from "next/server";

export function json(
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return NextResponse.json(data, {
    status,
    headers: { "cache-control": "no-store", ...headers },
  });
}

export function badRequest(message: string) {
  return json({ error: message }, 400);
}

export function unauthorized() {
  return json({ error: "Unauthorized" }, 401);
}

export function forbidden(message = "Forbidden") {
  return json({ error: message }, 403);
}

export function notFound(message = "Not found") {
  return json({ error: message }, 404);
}

export function serverError(message = "Something went wrong") {
  return json({ error: message }, 500);
}

/** Cheap CSRF defence for cookie-authenticated mutations. */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const allowed = new Set<string>();
  const host = req.headers.get("host");
  if (host) allowed.add(host);
  // Behind a reverse proxy the browser's Origin carries the public host, while
  // the request Host may be the internal one.
  const forwarded = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwarded) allowed.add(forwarded);
  for (const key of ["AUTH_URL", "NEXTAUTH_URL"]) {
    const value = process.env[key];
    if (!value) continue;
    try {
      allowed.add(new URL(value).host);
    } catch {
      // ignore malformed configuration
    }
  }
  return allowed.has(originHost);
}

export async function readJson<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

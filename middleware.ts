import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { getAuthSecret, getSettings } from "@/lib/config";
import { setupRequired } from "@/lib/setup";

export const config = {
  runtime: "nodejs",
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/auth|api/favicon|api/health|media/branding).*)",
  ],
};

/**
 * Build the public origin for redirects. Next's internal request URL reports
 * the container's own host (localhost), which would send browsers to the wrong
 * place behind a reverse proxy or in a container.
 */
function requestOrigin(req: NextRequest): string {
  const configured = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fall through to the request headers
    }
  }
  const proto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
    req.nextUrl.protocol.replace(":", "") ||
    "http";
  const host =
    req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    req.headers.get("host");
  if (host && /^[a-zA-Z0-9.\-:\[\]]+$/.test(host)) {
    return `${proto}://${host}`;
  }
  return req.nextUrl.origin;
}

function redirectTo(req: NextRequest, pathname: string, search = "") {
  return NextResponse.redirect(
    new URL(`${pathname}${search}`, requestOrigin(req)),
  );
}

async function readSession(req: NextRequest) {
  const secret = await getAuthSecret();
  const candidates = ["authjs.session-token", "__Secure-authjs.session-token"];
  for (const cookieName of candidates) {
    if (!req.cookies.get(cookieName)?.value) continue;
    try {
      const token = await getToken({
        req,
        secret,
        cookieName,
        salt: cookieName,
        secureCookie: cookieName.startsWith("__Secure-"),
      });
      if (token) return token;
    } catch {
      // try the next cookie name
    }
  }
  return null;
}

export default async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  let publicAccess = false;
  let firstRun = true;
  try {
    const [settings, needsSetup] = await Promise.all([
      getSettings(),
      setupRequired(),
    ]);
    publicAccess = settings.access.publicAccess;
    firstRun = needsSetup;
  } catch {
    // Fail closed: without configuration we cannot tell whether this route
    // needs a session, so refuse the request instead of exposing pages.
    return new NextResponse("Configuration unavailable", { status: 503 });
  }

  if (firstRun) {
    const setupPaths = [
      "/setup",
      "/api/setup",
      "/api/upload",
      "/login",
      "/signup",
    ];
    if (setupPaths.includes(pathname) || pathname.startsWith("/api/auth")) {
      return NextResponse.next();
    }
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Setup required" }, { status: 503 });
    }
    return redirectTo(req, "/setup");
  }

  if (pathname === "/setup") {
    return redirectTo(req, "/");
  }

  // The admin API authenticates its own bearer tokens. Browser sessions and
  // cookies never authorize it, so it is skipped here and checked in the route.
  if (pathname === "/api/admin" || pathname.startsWith("/api/admin/")) {
    return NextResponse.next();
  }

  const isAuthPage = pathname === "/login" || pathname === "/signup";
  if (publicAccess && !isAuthPage) return NextResponse.next();

  const token = await readSession(req);

  if (token) {
    if (isAuthPage) {
      const next = req.nextUrl.searchParams.get("next");
      const target =
        next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      return redirectTo(req, target);
    }
    return NextResponse.next();
  }

  if (isAuthPage) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const next = `${pathname}${search}`;
  const login = new URL("/login", requestOrigin(req));
  if (next && next !== "/") login.searchParams.set("next", next);
  return NextResponse.redirect(login);
}

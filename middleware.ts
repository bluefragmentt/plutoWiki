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
    // If configuration cannot be read, let the server guards decide.
    return NextResponse.next();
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
    const url = req.nextUrl.clone();
    url.pathname = "/setup";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (pathname === "/setup") {
    return NextResponse.redirect(new URL("/", req.url));
  }

  const isAuthPage = pathname === "/login" || pathname === "/signup";
  if (publicAccess && !isAuthPage) return NextResponse.next();

  const token = await readSession(req);

  if (token) {
    if (isAuthPage) {
      const next = req.nextUrl.searchParams.get("next");
      const target = next && next.startsWith("/") ? next : "/";
      return NextResponse.redirect(new URL(target, req.url));
    }
    return NextResponse.next();
  }

  if (isAuthPage) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const next = `${pathname}${search}`;
  if (next && next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

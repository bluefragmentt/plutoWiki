import NextAuth, { type NextAuthConfig, type NextAuthResult } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import type { Provider } from "next-auth/providers";
import { getAuthSecret, getSettings } from "./config";
import {
  findUserById,
  findUserByUsername,
  markLogin,
  upsertOidcUser,
  verifyPassword,
} from "./users";
import type { SessionUser } from "./types";

type AuthInstance = NextAuthResult;

let cached: { key: string; instance: AuthInstance } | null = null;

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_TRACKED_ATTEMPTS = 5000;

/** Keep the throttle map bounded so failed logins cannot grow it forever. */
function pruneLoginAttempts(now: number): void {
  if (loginAttempts.size < MAX_TRACKED_ATTEMPTS) return;
  for (const [key, entry] of loginAttempts) {
    if (entry.resetAt < now) loginAttempts.delete(key);
  }
  for (const key of loginAttempts.keys()) {
    if (loginAttempts.size < MAX_TRACKED_ATTEMPTS) break;
    loginAttempts.delete(key);
  }
}

function throttleLogin(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    pruneLoginAttempts(now);
    loginAttempts.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return true;
  }
  entry.count += 1;
  if (entry.count > 20) return false;
  return true;
}

function buildOidcProvider(settings: Awaited<ReturnType<typeof getSettings>>): Provider {
  const scopes = settings.oidc.scopes
    .split(/[\s,]+/)
    .filter(Boolean)
    .join(" ");
  return {
    id: "oidc",
    name: settings.oidc.name || "Single sign-on",
    type: "oidc",
    issuer: settings.oidc.issuer,
    clientId: settings.oidc.clientId,
    clientSecret: settings.oidc.clientSecret,
    authorization: { params: { scope: scopes || "openid profile email" } },
    checks: ["pkce", "state"],
    client: { token_endpoint_auth_method: "client_secret_post" },
  } as Provider;
}

async function buildAuthInstance(): Promise<AuthInstance> {
  const settings = await getSettings();
  const secret = await getAuthSecret();
  const key = JSON.stringify({ oidc: settings.oidc, secret });
  if (cached && cached.key === key) return cached.instance;

  const providers: Provider[] = [
    Credentials({
      id: "credentials",
      name: "Username and password",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const username = String(credentials?.username ?? "").trim();
        const password = String(credentials?.password ?? "");
        if (!username || !password) return null;
        if (!throttleLogin(username.toLowerCase())) return null;
        const user = await findUserByUsername(username);
        if (!user) return null;
        if (!(await verifyPassword(user, password))) return null;
        await markLogin(user.id);
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        };
      },
    }),
  ];

  if (
    settings.oidc.enabled &&
    settings.oidc.issuer &&
    settings.oidc.clientId &&
    settings.oidc.clientSecret
  ) {
    providers.push(buildOidcProvider(settings));
  }

  const config: NextAuthConfig = {
    secret,
    trustHost: true,
    providers,
    session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
    pages: { signIn: "/login" },
    callbacks: {
      async jwt({ token, user, account, profile }) {
        if (account?.provider === "oidc") {
          const subject = String(
            (profile as { sub?: string } | undefined)?.sub ?? user?.id ?? token.sub ?? "",
          );
          if (subject) {
            const stored = await upsertOidcUser({
              subject,
              email: user?.email ?? null,
              name: user?.name ?? null,
            });
            token.uid = stored.id;
          }
        } else if (user) {
          token.uid = user.id;
        }
        if (token.uid) {
          const stored = await findUserById(String(token.uid));
          if (!stored) return null;
          token.role = stored.role;
          token.username = stored.username;
          token.name = stored.name;
          token.avatar = stored.avatar;
          token.email = stored.email;
        }
        return token;
      },
      async session({ session, token }) {
        if (session.user && token.uid) {
          session.user.id = String(token.uid);
          session.user.role = token.role === "admin" ? "admin" : "user";
          session.user.username = token.username ?? null;
          session.user.avatar = token.avatar ?? "";
        }
        return session;
      },
      async redirect({ url, baseUrl }) {
        if (url.startsWith("/")) return `${baseUrl}${url}`;
        try {
          if (new URL(url).origin === baseUrl) return url;
        } catch {
          return baseUrl;
        }
        return baseUrl;
      },
    },
  };

  const instance = NextAuth(config);
  cached = { key, instance };
  return instance;
}

export async function getAuth(): Promise<AuthInstance> {
  return buildAuthInstance();
}

export async function getSession() {
  const { auth } = await getAuth();
  return auth();
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getSession();
  if (!session?.user?.id) return null;
  return {
    id: session.user.id,
    name: session.user.name ?? session.user.username ?? "User",
    avatar: session.user.avatar ?? "",
    email: session.user.email ?? null,
    username: session.user.username ?? null,
    role: session.user.role === "admin" ? "admin" : "user",
  };
}

/** Clears the module level auth cache (used after changing OIDC settings). */
export function resetAuthCache(): void {
  cached = null;
}

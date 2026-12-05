import { json } from "./api";
import { verifyApiToken } from "./api-tokens";
import { findUserByHandle, findUserById } from "./users";
import type { ApiToken } from "./types";

export type ApiAuth =
  | { ok: true; token: ApiToken }
  | { ok: false; response: Response };

/**
 * Authenticate an `/api/admin` request. Only bearer tokens are accepted:
 * a browser session (cookie) never authorises the admin API, so a token is
 * required even for an admin, and a stolen page render grants nothing.
 */
export async function apiAuth(req: Request): Promise<ApiAuth> {
  const header = req.headers.get("authorization")?.trim() ?? "";
  const bearer = /^Bearer\s+(\S+)$/i.exec(header);
  if (!bearer) {
    return {
      ok: false,
      response: json(
        {
          error:
            "A bearer API token is required. Send Authorization: Bearer <token>.",
        },
        401,
        { "www-authenticate": "Bearer" },
      ),
    };
  }

  const token = await verifyApiToken(bearer[1]);
  if (!token) {
    return {
      ok: false,
      response: json(
        { error: "That API token is invalid or has been revoked." },
        401,
        { "www-authenticate": "Bearer" },
      ),
    };
  }

  return { ok: true, token };
}

/** Who to credit in page history for a change made through the API. */
export function apiActor(token: ApiToken): string {
  return `API: ${token.name}`;
}

/**
 * The account behind an API token, used for page authorship. Tokens made
 * before ids were stored fall back to the recorded username.
 */
export async function apiAuthor(
  token: ApiToken,
): Promise<{ id: string; name: string } | null> {
  const user = token.createdById
    ? await findUserById(token.createdById)
    : token.createdBy
      ? await findUserByHandle(token.createdBy)
      : null;
  return user ? { id: user.id, name: user.name } : null;
}

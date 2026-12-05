import { json } from "./api";
import { verifyApiToken } from "./api-tokens";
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

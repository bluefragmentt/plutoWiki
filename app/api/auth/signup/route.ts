import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
} from "@/lib/api";
import { countUsers, createCredentialsUser } from "@/lib/users";
import { getSettings } from "@/lib/config";
import { setupRequired } from "@/lib/setup";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  if (await setupRequired()) {
    return forbidden("Finish the initial setup first");
  }
  const settings = await getSettings();
  if (!settings.access.allowSignup && (await countUsers()) > 0) {
    return forbidden("Sign-ups are disabled. Ask an administrator for an account.");
  }

  const body = await readJson<{
    username?: string;
    password?: string;
    name?: string;
    email?: string;
  }>(req);
  if (!body) return badRequest("Invalid request body");

  try {
    const user = await createCredentialsUser({
      username: String(body.username ?? ""),
      password: String(body.password ?? ""),
      name: body.name ? String(body.name) : undefined,
      email: body.email ? String(body.email) : undefined,
    });
    return json({
      ok: true,
      user: { id: user.id, username: user.username, role: user.role },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create account";
    return json({ error: message }, 400);
  }
}

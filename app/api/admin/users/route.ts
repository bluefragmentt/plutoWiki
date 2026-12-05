import { badRequest, json, readJson } from "@/lib/api";
import { apiAuth } from "@/lib/admin-api";
import { createCredentialsUser, listUsers, toSafeUser } from "@/lib/users";
import type { UserRole } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;
  return json({ users: await listUsers() });
}

export async function POST(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const body = await readJson<{
    username?: string;
    password?: string;
    name?: string;
    email?: string;
    role?: string;
  }>(req);
  if (!body || typeof body.username !== "string") {
    return badRequest("A username is required");
  }
  const role: UserRole = body.role === "admin" ? "admin" : "user";

  try {
    const user = await createCredentialsUser(
      {
        username: body.username,
        password: String(body.password ?? ""),
        name: typeof body.name === "string" ? body.name : undefined,
        email: typeof body.email === "string" ? body.email : undefined,
      },
      role,
    );
    return json({ ok: true, user: toSafeUser(user) }, 201);
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not create the account",
    );
  }
}

import { badRequest, json, readJson } from "@/lib/api";
import { apiAuth } from "@/lib/admin-api";
import { deleteUser, updateUser } from "@/lib/users";
import type { UserRole } from "@/lib/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await readJson<{
    username?: string;
    name?: string;
    email?: string | null;
    role?: string;
    password?: string;
  }>(req);
  if (!body) return badRequest("Nothing to change");

  const role: UserRole | undefined =
    body.role === undefined
      ? undefined
      : body.role === "admin"
        ? "admin"
        : "user";

  try {
    const user = await updateUser(id, {
      username:
        typeof body.username === "string" ? body.username : undefined,
      name: typeof body.name === "string" ? body.name : undefined,
      email:
        body.email === undefined
          ? undefined
          : typeof body.email === "string"
            ? body.email
            : null,
      role,
      password:
        typeof body.password === "string" ? body.password : undefined,
    });
    return json({ ok: true, user });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not update the account",
    );
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  try {
    await deleteUser(id);
    return json({ ok: true });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not delete the account",
    );
  }
}

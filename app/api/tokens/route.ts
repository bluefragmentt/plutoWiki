import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import {
  createApiToken,
  listApiTokens,
  revokeApiToken,
} from "@/lib/api-tokens";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return null;
  return user;
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return unauthorized();
  return json({ tokens: await listApiTokens() });
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const admin = await requireAdmin();
  if (!admin) return unauthorized();

  const body = await readJson<{ name?: string }>(req);
  if (!body || typeof body.name !== "string" || !body.name.trim()) {
    return badRequest("A token name is required");
  }
  try {
    const { token, apiToken } = await createApiToken({
      name: body.name,
      createdBy: admin.username ?? admin.name,
      createdById: admin.id,
    });
    return json({ ok: true, token, apiToken });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not create the token",
    );
  }
}

export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const admin = await requireAdmin();
  if (!admin) return unauthorized();

  const id = new URL(req.url).searchParams.get("id");
  if (!id) return badRequest("A token id is required");
  if (!(await revokeApiToken(id))) {
    return badRequest("That API token does not exist");
  }
  return json({ ok: true });
}

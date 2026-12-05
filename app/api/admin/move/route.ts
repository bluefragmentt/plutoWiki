import { badRequest, json, readJson } from "@/lib/api";
import { apiActor, apiAuth } from "@/lib/admin-api";
import { movePath } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const body = await readJson<{ from?: string; to?: string }>(req);
  if (!body || typeof body.from !== "string" || typeof body.to !== "string") {
    return badRequest("Source and destination are required");
  }
  try {
    const path = await movePath(
      body.from,
      body.to,
      apiActor(auth.token),
    );
    return json({ ok: true, path });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not move the path",
    );
  }
}

import pkg from "@/package.json";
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
  isUpdateAction,
  readAvailableChangelog,
  readPendingUpdate,
  readUpdateStatus,
  requestUpdate,
  updaterInstalled,
} from "@/lib/updater";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return unauthorized();

  const [installed, status, pending] = await Promise.all([
    updaterInstalled(),
    readUpdateStatus(),
    readPendingUpdate(),
  ]);
  const changelog = await readAvailableChangelog(status);
  return json({ installed, currentVersion: pkg.version, status, pending, changelog });
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return unauthorized();

  const body = await readJson<{ action?: unknown }>(req);
  if (!body || !isUpdateAction(body.action)) {
    return badRequest("Choose check, update or rollback");
  }
  if (!(await updaterInstalled())) {
    return json({ error: "Web updates are not set up on this host yet" }, 409);
  }
  const result = await requestUpdate(body.action, user.id);
  if (!result.ok) return json({ error: result.error }, 409);
  return json({ ok: true, action: body.action }, 202);
}

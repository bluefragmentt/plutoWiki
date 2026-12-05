import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser, resetAuthCache } from "@/lib/auth";
import { getSettings } from "@/lib/config";
import { adminSettingsView, applySettingsPatch } from "@/lib/settings-save";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return unauthorized();
  return json({ settings: adminSettingsView(await getSettings()) });
}

export async function PUT(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return unauthorized();

  const body = await readJson<Record<string, unknown>>(req);
  if (!body) return badRequest("Invalid body");

  const saved = await applySettingsPatch(body);
  resetAuthCache();
  return json({ ok: true, settings: adminSettingsView(saved) });
}

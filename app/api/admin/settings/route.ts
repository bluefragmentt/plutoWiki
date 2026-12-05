import { badRequest, json, readJson } from "@/lib/api";
import { apiAuth } from "@/lib/admin-api";
import { resetAuthCache } from "@/lib/auth";
import { getSettings } from "@/lib/config";
import { adminSettingsView, applySettingsPatch } from "@/lib/settings-save";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;
  return json({ settings: adminSettingsView(await getSettings()) });
}

export async function PUT(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const body = await readJson<Record<string, unknown>>(req);
  if (!body) return badRequest("Invalid body");

  const saved = await applySettingsPatch(body);
  resetAuthCache();
  return json({ ok: true, settings: adminSettingsView(saved) });
}

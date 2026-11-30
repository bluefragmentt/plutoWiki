import { json, unauthorized } from "@/lib/api";
import { getSettings } from "@/lib/config";
import { getSessionUser } from "@/lib/auth";
import { searchPages } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const settings = await getSettings();
  const user = await getSessionUser();
  if (!user && !settings.access.publicAccess) return unauthorized();

  const query = new URL(req.url).searchParams.get("q") ?? "";
  if (!query.trim()) return json({ results: [] });
  const results = await searchPages(query.slice(0, 120));
  return json({ results });
}

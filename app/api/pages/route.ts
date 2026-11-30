import { json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/config";
import { getHomePage, getTree, listPages } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getSettings();
  const user = await getSessionUser();
  if (!user && !settings.access.publicAccess) return unauthorized();

  const [tree, home, pages] = await Promise.all([
    getTree(),
    getHomePage(),
    listPages(),
  ]);
  return json({ tree, home, pages, canEdit: Boolean(user) });
}

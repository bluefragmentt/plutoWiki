import { forbidden, isSameOrigin, json, readJson, unauthorized } from "@/lib/api";
import { getSessionUser, resetAuthCache } from "@/lib/auth";
import { getSettings, saveSettings } from "@/lib/config";
import { getPage, savePage } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return unauthorized();
  const settings = await getSettings();
  return json({
    settings: {
      ...settings,
      oidc: {
        ...settings.oidc,
        clientSecret: "",
        hasClientSecret: Boolean(settings.oidc.clientSecret),
      },
    },
  });
}

export async function PUT(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return unauthorized();

  const body = await readJson<Record<string, unknown>>(req);
  if (!body) return json({ error: "Invalid body" }, 400);

  const current = await getSettings();
  const patch = body as {
    site?: Record<string, unknown>;
    theme?: Record<string, unknown>;
    access?: Record<string, unknown>;
    oidc?: Record<string, unknown>;
  };

  // An empty secret field means "keep the stored secret".
  if (patch.oidc && typeof patch.oidc === "object") {
    if (!patch.oidc.clientSecret) {
      patch.oidc.clientSecret = current.oidc.clientSecret;
    }
  }

  const saved = await saveSettings({
    ...current,
    ...patch,
    site: { ...current.site, ...patch.site },
    theme: { ...current.theme, ...patch.theme },
    access: { ...current.access, ...patch.access },
    oidc: { ...current.oidc, ...patch.oidc },
  });
  // Keep frontmatter in sync when the home page is chosen here.
  if (saved.site.homePage) {
    const page = await getPage(saved.site.homePage);
    if (page && !page.pinned) {
      await savePage(page.slug, { content: page.content, pinned: true });
    }
  }

  resetAuthCache();
  return json({
    ok: true,
    settings: {
      ...saved,
      oidc: { ...saved.oidc, clientSecret: "", hasClientSecret: Boolean(saved.oidc.clientSecret) },
    },
  });
}

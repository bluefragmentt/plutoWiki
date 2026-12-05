import { badRequest, forbidden, isSameOrigin, json, readJson } from "@/lib/api";
import { getSettings, saveSettings } from "@/lib/config";
import { setupRequired, setupTokenValid } from "@/lib/setup";
import { createCredentialsUser } from "@/lib/users";

export const dynamic = "force-dynamic";

let creating = false;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  if (creating) return json({ error: "Setup is already running" }, 409);

  creating = true;
  try {
    if (!(await setupRequired())) {
      return json({ error: "Setup is already complete" }, 409);
    }

    const body = await readJson<{
      username?: string;
      password?: string;
      name?: string;
      siteName?: string;
      icon?: string;
      header?: string;
      accent?: string;
      link?: string;
      publicAccess?: boolean;
      allowSignup?: boolean;
      setupToken?: string;
    }>(req);
    if (!body) return badRequest("Invalid request body");
    if (!setupTokenValid(body.setupToken)) {
      return forbidden("Invalid setup token");
    }

    const user = await createCredentialsUser(
      {
        username: String(body.username ?? ""),
        password: String(body.password ?? ""),
        name: body.name ? String(body.name) : undefined,
      },
      "admin",
    );

    const current = await getSettings();
    await saveSettings({
      site: {
        name: body.siteName?.trim() || current.site.name,
        icon: typeof body.icon === "string" ? body.icon : current.site.icon,
        header: typeof body.header === "string" ? body.header : current.site.header,
      },
      theme: {
        accent: typeof body.accent === "string" ? body.accent : current.theme.accent,
        link: typeof body.link === "string" ? body.link : current.theme.link,
      },
      access: {
        publicAccess: Boolean(body.publicAccess),
        allowSignup: Boolean(body.allowSignup),
      },
    });

    return json({ ok: true, username: user.username });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not complete setup",
    );
  } finally {
    creating = false;
  }
}

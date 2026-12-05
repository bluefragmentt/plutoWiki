import { getSettings, saveSettings } from "./config";
import { getPage, savePage } from "./pages";
import type { Settings } from "./types";

type SettingsPatch = {
  site?: Record<string, unknown>;
  theme?: Record<string, unknown>;
  access?: Record<string, unknown>;
  oidc?: Record<string, unknown>;
};

/**
 * Merge a settings patch into what is stored and keep the pinned home page in
 * sync. An empty OIDC secret means "keep the stored secret".
 */
export async function applySettingsPatch(patch: unknown): Promise<Settings> {
  const current = await getSettings();
  const input = (patch ?? {}) as SettingsPatch;
  const oidc = { ...current.oidc, ...(input.oidc ?? {}) };
  if (!oidc.clientSecret) oidc.clientSecret = current.oidc.clientSecret;

  const saved = await saveSettings({
    ...current,
    ...input,
    site: { ...current.site, ...(input.site ?? {}) },
    theme: { ...current.theme, ...(input.theme ?? {}) },
    access: { ...current.access, ...(input.access ?? {}) },
    oidc,
  });

  // Keep frontmatter in sync when the home page is chosen here.
  if (saved.site.homePage) {
    const page = await getPage(saved.site.homePage);
    if (page && !page.pinned) {
      await savePage(page.slug, { content: page.content, pinned: true });
    }
  }
  return saved;
}

/** Settings as the admin UI and API return them: the secret stays hidden. */
export function adminSettingsView(settings: Settings) {
  return {
    ...settings,
    oidc: {
      ...settings.oidc,
      clientSecret: "",
      hasClientSecret: Boolean(settings.oidc.clientSecret),
    },
  };
}

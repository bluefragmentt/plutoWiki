import Link from "next/link";
import { redirect } from "next/navigation";
import pkg from "@/package.json";
import SettingsPanel from "@/components/SettingsPanel";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/config";
import { getHomePage, listPages } from "@/lib/pages";
import { setupRequired } from "@/lib/setup";
import { listUsers } from "@/lib/users";
import { listApiTokens } from "@/lib/api-tokens";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  if (await setupRequired()) redirect("/setup");

  const user = await getSessionUser();
  if (!user) redirect("/login?next=/settings");

  if (user.role !== "admin") {
    return (
      <div className="settings-page">
        <header className="settings-topbar">
          <Link href="/" className="settings-back" aria-label="Back" title="Back">
            ←
          </Link>
          <h1>Settings</h1>
        </header>
        <div className="settings-body">
          <div className="settings-inner">
            <p>Admins only.</p>
          </div>
        </div>
      </div>
    );
  }

  const [settings, users, pages, tokens, home] = await Promise.all([
    getSettings(),
    listUsers(),
    listPages(),
    listApiTokens(),
    getHomePage(),
  ]);

  return (
    <SettingsPanel
      initial={{
        ...settings,
        oidc: { ...settings.oidc, clientSecret: "" },
      }}
      hasSecret={Boolean(settings.oidc.clientSecret)}
      users={users}
      tokens={tokens}
      pages={pages.map((page) => ({
        slug: page.slug,
        title: page.title,
        template: page.template,
      }))}
      homeSlug={home?.slug ?? ""}
      currentUserId={user.id}
      version={pkg.version}
    />
  );
}

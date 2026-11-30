import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { getSessionUser } from "@/lib/auth";
import { getSettings, publicSettings } from "@/lib/config";
import { getHomePage, getTree } from "@/lib/pages";

export const dynamic = "force-dynamic";

export default async function DocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const settings = await getSettings();
  const user = await getSessionUser();

  if (!settings.access.publicAccess && !user) {
    redirect("/login");
  }

  const [tree, home] = await Promise.all([getTree(), getHomePage()]);

  return (
    <AppShell
      settings={publicSettings(settings)}
      tree={tree}
      home={home ? { slug: home.slug, title: home.title } : null}
      user={user}
    >
      {children}
    </AppShell>
  );
}

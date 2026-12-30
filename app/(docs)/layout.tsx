import { redirect } from "next/navigation";
import AppShell from "@/components/AppShell";
import { getSessionUser } from "@/lib/auth";
import { getSettings, publicSettings } from "@/lib/config";
import { getHomePage, getTree, listPages } from "@/lib/pages";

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

  const [tree, home, pages] = await Promise.all([
    getTree(),
    getHomePage(),
    listPages(),
  ]);
  const templates = pages
    .filter((page) => page.template)
    .map((page) => ({ slug: page.slug, title: page.title }));

  return (
    <AppShell
      settings={publicSettings(settings)}
      tree={tree}
      home={home ? { slug: home.slug, title: home.title } : null}
      templates={templates}
      user={user}
    >
      {children}
    </AppShell>
  );
}

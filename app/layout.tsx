import type { Metadata } from "next";
import "./globals.css";
import { getSettings } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const settings = await getSettings();
    return {
      title: {
        default: settings.site.name,
        template: `%s · ${settings.site.name}`,
      },
      description: settings.site.description,
      applicationName: settings.site.name,
      icons: { icon: "/api/favicon", apple: "/api/favicon" },
    };
  } catch {
    return { title: "Wiki" };
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let theme: Record<string, string> = {};
  try {
    const settings = await getSettings();
    theme = {
      "--sidebar-bg": settings.theme.sidebarBg,
      "--sidebar-text": settings.theme.sidebarText,
      "--topbar-bg": settings.theme.topbarBg,
      "--topbar-text": settings.theme.topbarText,
      "--content-bg": settings.theme.contentBg,
      "--content-text": settings.theme.contentText,
      "--editor-bg": settings.theme.editorBg,
      "--accent": settings.theme.accent,
      "--login-overlay": String(settings.theme.loginOverlay / 100),
    };
  } catch {
    // defaults from the stylesheet
  }

  const css = `:root{${Object.entries(theme)
    .map(([key, value]) => `${key}:${value};`)
    .join("")}}`;

  return (
    <html lang="en">
      <head>
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

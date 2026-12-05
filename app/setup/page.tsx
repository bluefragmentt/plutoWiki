import { redirect } from "next/navigation";
import SetupWizard from "@/components/SetupWizard";
import { getSettings } from "@/lib/config";
import { setupRequired, setupTokenRequired } from "@/lib/setup";

export const dynamic = "force-dynamic";
export const metadata = { title: "Setup" };

export default async function SetupPage() {
  if (!(await setupRequired())) redirect("/");
  const settings = await getSettings();

  return (
    <SetupWizard
      defaultSiteName={settings.site.name}
      defaultAccent={settings.theme.accent}
      defaultLink={settings.theme.link}
      requiresToken={setupTokenRequired()}
    />
  );
}

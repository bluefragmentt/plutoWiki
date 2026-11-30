import { redirect } from "next/navigation";
import AuthLayout from "@/components/AuthLayout";
import LoginForm from "@/components/LoginForm";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/config";
import { setupRequired } from "@/lib/setup";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const [settings, user, params, needsSetup] = await Promise.all([
    getSettings(),
    getSessionUser(),
    searchParams,
    setupRequired(),
  ]);
  if (needsSetup) redirect("/setup");
  if (user) redirect("/");

  return (
    <AuthLayout settings={settings}>
      <LoginForm
        oidcEnabled={
          settings.oidc.enabled &&
          Boolean(settings.oidc.issuer && settings.oidc.clientId && settings.oidc.clientSecret)
        }
        oidcName={settings.oidc.name || "Single sign-on"}
        allowSignup={settings.access.allowSignup}
        next={params.next ?? null}
      />
    </AuthLayout>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import AuthLayout from "@/components/AuthLayout";
import SignupForm from "@/components/SignupForm";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/config";
import { setupRequired } from "@/lib/setup";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create account" };

export default async function SignupPage() {
  const [settings, user, needsSetup] = await Promise.all([
    getSettings(),
    getSessionUser(),
    setupRequired(),
  ]);
  if (needsSetup) redirect("/setup");
  if (user) redirect("/");

  return (
    <AuthLayout settings={settings}>
      {settings.access.allowSignup ? (
        <SignupForm />
      ) : (
        <div className="login-card">
          <p style={{ marginTop: 0 }}>Sign-ups are closed.</p>
          <p className="login-alt" style={{ marginBottom: 0 }}>
            <Link href="/login">Back to sign in</Link>
          </p>
        </div>
      )}
    </AuthLayout>
  );
}

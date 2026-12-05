import { redirect } from "next/navigation";
import ProfileEditor from "@/components/ProfileEditor";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your profile" };

export default async function ProfileSettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/profile");

  return (
    <>
      <header className="page-header">
        <div className="breadcrumbs">Profile</div>
        <div className="page-title-row">
          <h1>Your profile</h1>
        </div>
      </header>
      <ProfileEditor user={user} />
    </>
  );
}

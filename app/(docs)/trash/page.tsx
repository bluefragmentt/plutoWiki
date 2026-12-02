import { redirect } from "next/navigation";
import TrashList from "@/components/TrashList";
import { getSessionUser } from "@/lib/auth";
import { listTrash } from "@/lib/trash";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deleted pages" };

export default async function TrashPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/trash");

  const entries = await listTrash();

  return (
    <>
      <header className="page-header">
        <div className="breadcrumbs">Deleted pages</div>
        <div className="page-title-row">
          <h1>Deleted pages</h1>
        </div>
      </header>

      {entries.length === 0 ? (
        <p className="empty-text">Deleted pages appear here and can be restored.</p>
      ) : (
        <TrashList entries={entries} admin={user.role === "admin"} />
      )}
    </>
  );
}

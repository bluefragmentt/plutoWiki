import Link from "next/link";
import { parentOfSlug } from "@/lib/paths";
import { listPages } from "@/lib/pages";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recent changes" };

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 16).replace("T", " ");
}

export default async function RecentChangesPage() {
  const pages = await listPages();
  const recent = [...pages]
    .sort((a, b) => b.updated.localeCompare(a.updated))
    .slice(0, 100);

  return (
    <>
      <header className="page-header">
        <div className="breadcrumbs">Recent changes</div>
        <div className="page-title-row">
          <h1>Recent changes</h1>
        </div>
        <div className="page-meta">
          <span>{pages.length} pages, newest first</span>
        </div>
      </header>

      {recent.length === 0 ? (
        <p className="empty-text">No pages yet.</p>
      ) : (
        <ul className="recent-list">
          {recent.map((page) => {
            const folder = parentOfSlug(page.slug);
            return (
              <li key={page.slug}>
                <Link href={`/p/${page.slug}`}>{page.title}</Link>
                <span className="recent-meta">
                  {[folder, formatDate(page.updated)].filter(Boolean).join(" · ")}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

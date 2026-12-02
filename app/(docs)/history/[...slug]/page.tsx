import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import RestoreVersion from "@/components/RestoreVersion";
import { getSessionUser } from "@/lib/auth";
import { fileDiff, historyReady, pageHistory } from "@/lib/history";
import { getPage } from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  return { title: `History · ${slug.join("/")}` };
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 16).replace("T", " ");
}

export default async function HistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<{ commit?: string }>;
}) {
  const { slug } = await params;
  const { commit } = await searchParams;
  const pageSlug = slug.join("/");

  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/history/${pageSlug}`)}`);
  }

  const page = await getPage(pageSlug);
  if (!page) notFound();

  const available = await historyReady();
  const entries = available ? await pageHistory(page.slug, 20) : [];
  const selected =
    entries.find((entry) => entry.sha === commit)?.sha ??
    entries[0]?.sha ??
    "";
  const diff = selected ? await fileDiff(page.slug, selected) : "";

  return (
    <>
      <header className="page-header">
        <div className="breadcrumbs">History</div>
        <div className="page-title-row">
          <h1>{page.title}</h1>
          <Link className="btn" href={`/p/${page.slug}`}>
            View page
          </Link>
        </div>
        <div className="page-meta">
          <span>
            {entries.length === 0
              ? "No recorded changes"
              : `${entries.length} recent change${entries.length === 1 ? "" : "s"}`}
          </span>
        </div>
      </header>

      {!available ? (
        <p className="empty-text">
          Page history needs git on the server. Saves still work without it.
        </p>
      ) : entries.length === 0 ? (
        <p className="empty-text">
          Nothing recorded yet. Changes are kept from now on.
        </p>
      ) : (
        <div className="history">
          <ul className="history-list">
            {entries.map((entry) => (
              <li key={entry.sha}>
                <Link
                  href={`/history/${page.slug}?commit=${entry.sha}`}
                  className={entry.sha === selected ? "active" : ""}
                >
                  <strong>{entry.message}</strong>
                  <span className="history-meta">
                    {entry.author} · {formatDate(entry.date)} ·{" "}
                    {entry.sha.slice(0, 7)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="history-diff">
            {diff ? (
              <pre className="diff">
                {diff.split("\n").map((line, index) => {
                  const className =
                    line.startsWith("+++") || line.startsWith("---")
                      ? undefined
                      : line.startsWith("+")
                        ? "diff-add"
                        : line.startsWith("-")
                          ? "diff-del"
                          : line.startsWith("@@")
                            ? "diff-hunk"
                            : undefined;
                  return (
                    <span key={index} className={className}>
                      {line}
                      {"\n"}
                    </span>
                  );
                })}
              </pre>
            ) : (
              <p className="empty-text">No diff to show for this change.</p>
            )}
            {selected && (
              <RestoreVersion slug={page.slug} sha={selected} />
            )}
          </div>
        </div>
      )}
    </>
  );
}

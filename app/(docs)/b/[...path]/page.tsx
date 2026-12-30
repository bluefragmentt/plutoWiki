import Link from "next/link";
import { notFound } from "next/navigation";
import BranchDescription from "@/components/BranchDescription";
import BranchNewPage from "@/components/BranchNewPage";
import { getSessionUser } from "@/lib/auth";
import { readBranchDescription } from "@/lib/branches";
import { listPages, pathKind } from "@/lib/pages";
import { titleFromSlug } from "@/lib/paths";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  return { title: titleFromSlug(path.join("/")) };
}

export default async function BranchPage({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  const branchPath = path.map((part) => decodeURIComponent(part)).join("/");

  const [kind, user] = await Promise.all([pathKind(branchPath), getSessionUser()]);
  if (kind !== "folder") notFound();

  const [description, pages] = await Promise.all([
    readBranchDescription(branchPath),
    listPages(),
  ]);
  const inBranch = pages
    .filter((page) => page.slug.startsWith(branchPath + "/"))
    .sort((a, b) => a.slug.localeCompare(b.slug));
  const templates = pages
    .filter((page) => page.template)
    .map((page) => ({ slug: page.slug, title: page.title }));

  const segments = branchPath.split("/");

  return (
    <>
      <header className="page-header">
        <div className="breadcrumbs">
          {segments.map((segment, index) => {
            const target = segments.slice(0, index + 1).join("/");
            return (
              <span key={target}>
                {index > 0 && <span className="sep">/ </span>}
                {index === segments.length - 1 ? (
                  titleFromSlug(segment)
                ) : (
                  <Link href={`/b/${target}`}>{titleFromSlug(segment)}</Link>
                )}
              </span>
            );
          })}
        </div>
        <div className="page-title-row">
          <h1>{titleFromSlug(segments[segments.length - 1] ?? branchPath)}</h1>
        </div>
      </header>

      <BranchDescription
        path={branchPath}
        initial={description}
        canEdit={Boolean(user)}
      />

      <div className="branch-pages">
        <div className="branch-pages-head">
          {inBranch.length === 0 && (
            <p className="empty-text">No pages in this branch yet.</p>
          )}
          {user && <BranchNewPage branch={branchPath} templates={templates} />}
        </div>
        {inBranch.length > 0 && (
          <ul>
            {inBranch.map((page) => (
              <li key={page.slug}>
                <Link href={`/p/${page.slug}`}>{page.title}</Link>
                {page.slug.slice(branchPath.length + 1).includes("/") && (
                  <span className="branch-page-path">
                    {page.slug.slice(branchPath.length + 1)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

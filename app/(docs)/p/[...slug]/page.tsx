import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "@/components/Markdown";
import RecentsTracker from "@/components/RecentsTracker";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/config";
import { getPage } from "@/lib/pages";
import { EditIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const page = await getPage(slug.join("/"));
  return { title: page?.title ?? "Page not found" };
}

function labelFor(segment: string) {
  return segment
    .replace(/[-_]+/g, " ")
    .replace(/\b\p{L}/gu, (character) => character.toUpperCase());
}

export default async function PageRoute({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const pageSlug = slug.join("/");
  const [page, user, settings] = await Promise.all([
    getPage(pageSlug),
    getSessionUser(),
    getSettings(),
  ]);

  if (!page) notFound();
  if (!user && !settings.access.publicAccess) notFound();

  const segments = page.slug.split("/");
  const updated = new Date(page.updated);
  const updatedLabel = Number.isNaN(updated.getTime())
    ? page.updated
    : updated.toISOString().slice(0, 10);

  return (
    <>
      <RecentsTracker slug={page.slug} title={page.title} />
      <header className="page-header">
        <div className="breadcrumbs">
          {segments.map((segment, index) => (
            <span key={`${segment}-${index}`}>
              {index > 0 && <span className="sep">/ </span>}
              {index === segments.length - 1
                ? page.title
                : labelFor(segment)}
            </span>
          ))}
        </div>
        <div className="page-title-row">
          <h1>{page.title}</h1>
          {user && (
            <Link className="btn" href={`/edit/${page.slug}`}>
              <EditIcon size={13} /> Edit
            </Link>
          )}
        </div>
        <div className="page-meta">
          <span>Updated {updatedLabel}</span>
          {page.tags.map((tag) => (
            <span className="chip" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      </header>

      <Markdown content={page.content} pageSlug={page.slug} />

      {settings.site.footer && (
        <footer className="page-footer">{settings.site.footer}</footer>
      )}
    </>
  );
}

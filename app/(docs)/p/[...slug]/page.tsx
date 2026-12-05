import Link from "next/link";
import { notFound } from "next/navigation";
import Avatar from "@/components/Avatar";
import Markdown from "@/components/Markdown";
import RecentsTracker from "@/components/RecentsTracker";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/config";
import { getBacklinks, getPage, listPages } from "@/lib/pages";
import { findUserByHandle, findUserById } from "@/lib/users";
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
  const [page, user, settings, pages] = await Promise.all([
    getPage(pageSlug),
    getSessionUser(),
    getSettings(),
    listPages(),
  ]);

  if (!page) notFound();
  if (!user && !settings.access.publicAccess) notFound();

  const [backlinks, authorUser] = await Promise.all([
    getBacklinks(page.slug, pages),
    page.authorId
      ? findUserById(page.authorId)
      : page.author
        ? findUserByHandle(page.author)
        : Promise.resolve(null),
  ]);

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
        {page.author && (
          <div className="page-byline">
            <Avatar
              name={authorUser?.name ?? page.author}
              src={authorUser?.avatar}
              size={20}
            />
            <span>
              by{" "}
              {authorUser ? (
                <Link href={`/u/${encodeURIComponent(authorUser.id)}`}>
                  {authorUser.name}
                </Link>
              ) : (
                page.author
              )}
            </span>
          </div>
        )}
        <div className="page-meta">
          <span>Updated {updatedLabel}</span>
          {user && (
            <Link className="meta-link" href={`/history/${page.slug}`}>
              History
            </Link>
          )}
          {page.tags.map((tag) => (
            <span className="chip" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      </header>

      <Markdown content={page.content} pageSlug={page.slug} pages={pages} />

      {backlinks.length > 0 && (
        <section className="backlinks">
          <h2>Linked from</h2>
          <ul>
            {backlinks.map((entry) => (
              <li key={entry.slug}>
                <Link href={`/p/${entry.slug}`}>{entry.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {settings.site.footer && (
        <footer className="page-footer">{settings.site.footer}</footer>
      )}
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import Avatar from "@/components/Avatar";
import { getSessionUser } from "@/lib/auth";
import { listPages } from "@/lib/pages";
import { findUserByHandle } from "@/lib/users";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Params) {
  const handle = decodeURIComponent((await params).username);
  const person = await findUserByHandle(handle);
  return { title: person?.name ?? "Profile" };
}

function shortDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
}

export default async function ProfilePage({ params }: Params) {
  const handle = decodeURIComponent((await params).username);
  const [person, viewer] = await Promise.all([
    findUserByHandle(handle),
    getSessionUser(),
  ]);
  if (!person) notFound();

  const pages = await listPages();
  const handles = new Set(
    [person.username, person.name]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.toLowerCase()),
  );
  const authored = pages
    .filter(
      (page) =>
        page.authorId === person.id ||
        (!page.authorId &&
          page.author &&
          handles.has(page.author.toLowerCase())),
    )
    .sort((a, b) => b.updated.localeCompare(a.updated));

  const profileHandle =
    person.provider === "oidc"
      ? "Single sign-on account"
      : person.username
        ? `@${person.username}`
        : "";

  return (
    <>
      <header className="profile-head">
        <Avatar name={person.name} src={person.avatar} size={88} />
        <div className="profile-head-body">
          <h1>{person.name}</h1>
          {profileHandle && <p className="profile-handle">{profileHandle}</p>}
          <div className="profile-facts">
            <span className="chip">
              {person.role === "admin" ? "Admin" : "Member"}
            </span>
            <span>Joined {shortDate(person.createdAt)}</span>
            <span>
              {authored.length} {authored.length === 1 ? "page" : "pages"}
            </span>
          </div>
        </div>
        {viewer?.id === person.id && (
          <Link className="btn" href="/profile">
            Edit profile
          </Link>
        )}
      </header>

      <section className="profile-pages">
        <h2>Pages by {person.name}</h2>
        {authored.length === 0 ? (
          <p className="profile-empty">No pages yet.</p>
        ) : (
          <ul className="profile-page-list">
            {authored.map((page) => (
              <li key={page.slug}>
                <Link href={`/p/${page.slug}`}>{page.title}</Link>
                <span className="profile-page-path">{page.slug}</span>
                <span className="profile-page-date">{shortDate(page.updated)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

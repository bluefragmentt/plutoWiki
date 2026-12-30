import { notFound, redirect } from "next/navigation";
import PageEditor from "@/components/PageEditor";
import { getSessionUser } from "@/lib/auth";
import { createPage, getExplicitHomePage, getPage } from "@/lib/pages";
import { titleFromSlug } from "@/lib/paths";

export const dynamic = "force-dynamic";

export default async function EditPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { slug } = await params;
  const { new: isNew } = await searchParams;
  const pageSlug = slug.join("/");
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/edit/${pageSlug}`)}`);
  }

  let page = await getPage(pageSlug);
  // Arriving from a [[link]] to a page that does not exist yet.
  if (!page && isNew === "1") {
    page = await createPage(
      { slug: pageSlug, title: titleFromSlug(pageSlug) },
      {
        actor: user.username ?? user.name,
        author: { id: user.id, name: user.name },
      },
    );
    redirect(`/edit/${page.slug}`);
  }
  if (!page) notFound();
  const home = await getExplicitHomePage();

  return <PageEditor page={page} homeSlug={home?.slug ?? ""} />;
}

import { notFound, redirect } from "next/navigation";
import PageEditor from "@/components/PageEditor";
import { getSessionUser } from "@/lib/auth";
import { getPage } from "@/lib/pages";

export const dynamic = "force-dynamic";

export default async function EditPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const pageSlug = slug.join("/");
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/edit/${pageSlug}`)}`);
  }

  const page = await getPage(pageSlug);
  if (!page) notFound();

  return <PageEditor page={page} />;
}

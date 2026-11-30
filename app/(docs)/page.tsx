import StartRedirect from "@/components/StartRedirect";
import { getHomePage, listPages } from "@/lib/pages";

export const dynamic = "force-dynamic";

export default async function StartPage() {
  const [home, pages] = await Promise.all([getHomePage(), listPages()]);

  return (
    <StartRedirect
      homeSlug={home?.slug ?? ""}
      knownSlugs={pages.map((page) => page.slug)}
    />
  );
}

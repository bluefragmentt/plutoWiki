"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getRecents, openHomeOnStart } from "@/lib/client-prefs";

export default function StartRedirect({
  homeSlug,
  knownSlugs,
}: {
  homeSlug: string;
  knownSlugs: string[];
}) {
  const router = useRouter();

  useEffect(() => {
    const has = (slug: string) => knownSlugs.includes(slug);
    const recents = getRecents().filter((entry) => has(entry.slug));
    let target = "";

    if (openHomeOnStart() && homeSlug && has(homeSlug)) {
      target = homeSlug;
    } else if (recents.length > 0) {
      target = recents[0].slug;
    } else if (homeSlug && has(homeSlug)) {
      target = homeSlug;
    } else if (knownSlugs.length > 0) {
      target = knownSlugs[0];
    }

    if (target) router.replace(`/p/${target}`);
  }, [homeSlug, knownSlugs, router]);

  return (
    <div className="centered-note">
      <span className="spinner" />
      Opening your wiki…
    </div>
  );
}

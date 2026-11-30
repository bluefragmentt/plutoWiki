"use client";

import { useEffect } from "react";
import { pushRecent } from "@/lib/client-prefs";

export default function RecentsTracker({
  slug,
  title,
}: {
  slug: string;
  title: string;
}) {
  useEffect(() => {
    pushRecent({ slug, title });
  }, [slug, title]);

  return null;
}

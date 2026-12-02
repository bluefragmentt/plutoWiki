import { parentOfSlug, slugifyTitle } from "./paths";

export type WikiPageRef = {
  slug: string;
  title: string;
};

export type WikiTarget = {
  slug: string;
  exists: boolean;
};

/** The `[[target]]` or `[[target|label]]` pattern, shared with the remark plugin. */
export const WIKI_LINK = /\[\[([^[\]\n]{1,200})\]\]/g;

/** Lookup table keyed by lowercased slug and page title. */
export function wikiIndex(pages: WikiPageRef[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const page of pages) {
    index.set(page.slug.toLowerCase(), page.slug);
    const title = page.title.trim().toLowerCase();
    if (title) index.set(title, page.slug);
  }
  return index;
}

/**
 * Resolve the target of a [[wiki link]] the way a reader would expect:
 * an exact title, then a relative path, then the wiki root.
 */
export function resolveWikiTarget(
  raw: string,
  sourceSlug: string,
  index: Map<string, string>,
): WikiTarget | null {
  const name = raw.trim();
  if (!name) return null;

  const byTitle = index.get(name.toLowerCase());
  if (byTitle) return { slug: byTitle, exists: true };

  // [[Some page]] and [[folder/Some page]] both become slug-style paths.
  const slug = name
    .replace(/\.md$/i, "")
    .split("/")
    .map((part) => (part.trim() ? slugifyTitle(part) : ""))
    .filter(Boolean)
    .join("/");
  if (!slug) return null;

  const parent = parentOfSlug(sourceSlug);
  for (const candidate of parent ? [`${parent}/${slug}`, slug] : [slug]) {
    const hit = index.get(candidate.toLowerCase());
    if (hit) return { slug: hit, exists: true };
  }
  return { slug, exists: false };
}

/** True when the Markdown body of `sourceSlug` points at `targetSlug`. */
export function pageLinksTo(
  content: string,
  sourceSlug: string,
  targetSlug: string,
  index: Map<string, string>,
): boolean {
  // Code blocks hold examples, not references.
  const text = content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, " ");

  for (const [, raw] of text.matchAll(WIKI_LINK)) {
    const [name] = raw.split("|");
    if (resolveWikiTarget(name, sourceSlug, index)?.slug === targetSlug) {
      return true;
    }
  }

  // Ordinary links to a page: Markdown destinations and raw HTML hrefs.
  const parent = parentOfSlug(sourceSlug);
  for (const [, href] of text.matchAll(/(?:\]\(|href=["'])([^)\s"']+)/g)) {
    const [rawPath] = href.split("#");
    if (!rawPath || /^[a-z][a-z0-9+.-]*:/i.test(rawPath)) continue;
    const path = rawPath.replace(/^\/?p\//, "").replace(/^\//, "");
    const target = rawPath.startsWith("/")
      ? path
      : parent
        ? `${parent}/${path}`
        : path;
    if (target.toLowerCase() === targetSlug.toLowerCase()) return true;
  }

  return false;
}

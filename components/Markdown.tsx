import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import Link from "next/link";
import { normalizeSlug, parentOfSlug } from "@/lib/paths";
import remarkCallouts from "@/lib/remark-callouts";
import remarkWikiLinks from "@/lib/remark-wiki-links";
import { wikiIndex, type WikiPageRef } from "@/lib/wiki-links";

// The default schema pins className on links to the footnote value, so drop
// that tuple before allowing the wiki-link classes through.
const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    a: [
      ...(defaultSchema.attributes?.a ?? []).filter(
        (attribute) => !Array.isArray(attribute) || attribute[0] !== "className",
      ),
      "className",
    ],
    div: [...(defaultSchema.attributes?.div ?? []), "className"],
    span: [...(defaultSchema.attributes?.span ?? []), "className"],
    p: [...(defaultSchema.attributes?.p ?? []), "className"],
    summary: [...(defaultSchema.attributes?.summary ?? []), "className"],
    details: [...(defaultSchema.attributes?.details ?? []), "className", "open"],
  },
};

function internalHref(href: string, pageSlug: string): string | null {
  if (!href) return null;
  if (href.startsWith("#")) return href;
  // Protocol-relative URLs (//evil.example) would leave the wiki.
  if (href.startsWith("//")) return null;
  if (href.startsWith("/")) return href;
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return null;
  if (/\.md(#.*)?$/i.test(href)) {
    const [rawPath, hash] = href.split("#");
    const base = parentOfSlug(pageSlug);
    const target = rawPath.startsWith("/")
      ? normalizeSlug(rawPath.slice(1))
      : normalizeSlug(base ? `${base}/${rawPath}` : rawPath);
    return `/p/${target}${hash ? `#${hash}` : ""}`;
  }
  return null;
}

export default function Markdown({
  content,
  pageSlug,
  pages = [],
}: {
  content: string;
  pageSlug: string;
  pages?: WikiPageRef[];
}) {
  const index = wikiIndex(pages);

  const components: Components = {
    a({ href, children, title, className }) {
      const classes = typeof className === "string" ? className : "";
      // A [[link]] to a page that does not exist yet: offer to create it.
      if (classes.includes("wikilink-new")) {
        const target = href?.startsWith("/p/") ? href.slice(3) : null;
        if (target) {
          return (
            <Link
              href={`/edit/${target}?new=1`}
              className={classes}
              title={title ?? "Create this page"}
            >
              {children}
            </Link>
          );
        }
        return (
          <span
            className={classes}
            title={title ?? "No page with this title yet"}
          >
            {children}
          </span>
        );
      }
      const internal = href ? internalHref(href, pageSlug) : null;
      if (internal) {
        return (
          <Link href={internal} title={title} className={classes || undefined}>
            {children}
          </Link>
        );
      }
      return (
        <a
          href={href}
          title={title}
          className={classes || undefined}
          target="_blank"
          rel="noreferrer noopener"
        >
          {children}
        </a>
      );
    },
    img({ src, alt, title, width, height }) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={typeof src === "string" ? src : undefined}
          alt={alt ?? ""}
          title={title ?? undefined}
          width={typeof width === "number" ? width : undefined}
          height={typeof height === "number" ? height : undefined}
          loading="lazy"
        />
      );
    },
  };

  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[
          remarkGfm,
          remarkCallouts,
          [remarkWikiLinks, { pageSlug, index }],
        ]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import Link from "next/link";
import { normalizeSlug, parentOfSlug } from "@/lib/paths";

function internalHref(href: string, pageSlug: string): string | null {
  if (!href) return null;
  if (href.startsWith("#")) return href;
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
}: {
  content: string;
  pageSlug: string;
}) {
  const components: Components = {
    a({ href, children, title }) {
      const internal = href ? internalHref(href, pageSlug) : null;
      if (internal) {
        return (
          <Link href={internal} title={title}>
            {children}
          </Link>
        );
      }
      return (
        <a href={href} title={title} target="_blank" rel="noreferrer noopener">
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
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

import { resolveWikiTarget, WIKI_LINK } from "./wiki-links";

type Options = {
  pageSlug?: string;
  index?: Map<string, string>;
};

type MdNode = {
  type: string;
  value?: string;
  children?: MdNode[];
  [key: string]: unknown;
};

function toNodes(
  value: string,
  pageSlug: string,
  index: Map<string, string>,
): MdNode[] {
  const nodes: MdNode[] = [];
  let cursor = 0;

  for (const match of value.matchAll(WIKI_LINK)) {
    if (match.index > cursor) {
      nodes.push({ type: "text", value: value.slice(cursor, match.index) });
    }
    const [rawTarget, rawLabel] = match[1].split("|");
    const target = resolveWikiTarget(rawTarget, pageSlug, index);
    const label = (rawLabel ?? rawTarget).trim() || rawTarget.trim();

    if (target) {
      nodes.push({
        type: "link",
        url: `/p/${target.slug}`,
        title: target.exists ? undefined : "No page with this title yet",
        children: [{ type: "text", value: label }],
        data: {
          hProperties: {
            className: target.exists ? "wikilink" : "wikilink wikilink-new",
          },
        },
      });
    } else {
      nodes.push({ type: "text", value: match[0] });
    }
    cursor = match.index + match[0].length;
  }

  if (cursor < value.length) {
    nodes.push({ type: "text", value: value.slice(cursor) });
  }
  return nodes;
}

function rewrite(node: MdNode, pageSlug: string, index: Map<string, string>) {
  if (!Array.isArray(node.children)) return;
  node.children = node.children.flatMap((child) => {
    if (child.type === "text") {
      return toNodes(child.value ?? "", pageSlug, index);
    }
    if (
      child.type === "link" ||
      child.type === "image" ||
      child.type === "inlineCode"
    ) {
      return [child];
    }
    rewrite(child, pageSlug, index);
    return [child];
  });
}

export default function remarkWikiLinks(options: Options = {}) {
  const pageSlug = options.pageSlug ?? "";
  const index = options.index ?? new Map<string, string>();
  return (tree: MdNode) => {
    rewrite(tree, pageSlug, index);
  };
}

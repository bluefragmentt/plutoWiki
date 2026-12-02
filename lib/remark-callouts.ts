type MdNode = {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: { hName?: string; hProperties?: Record<string, unknown> };
  [key: string]: unknown;
};

/** `> [!NOTE]`, `> [!warning] Custom title`, `> [!tip]-` (folded). */
const MARKER = /^\[!([a-z][a-z0-9_-]*)\]([+-]?)[ \t]*/i;

/** GitHub's five types plus the rest of Obsidian's set. */
const TYPES = new Set([
  "note",
  "info",
  "todo",
  "tip",
  "hint",
  "success",
  "important",
  "abstract",
  "example",
  "question",
  "warning",
  "caution",
  "danger",
  "failure",
  "error",
  "bug",
  "quote",
]);

function applyCallout(node: MdNode): boolean {
  const children = node.children ?? [];
  const paragraph = children[0];
  if (!paragraph || paragraph.type !== "paragraph") return false;

  const [first, ...inline] = paragraph.children ?? [];
  if (!first || first.type !== "text") return false;

  const match = MARKER.exec(first.value ?? "");
  if (!match) return false;

  const type = match[1].toLowerCase();
  if (!TYPES.has(type)) return false;

  // The marker sits on the first line; a soft line break starts the body.
  const after = (first.value ?? "").slice(match[0].length);
  const lineBreak = after.indexOf("\n");
  const custom = (lineBreak === -1 ? after : after.slice(0, lineBreak)).trim();
  const body = lineBreak === -1 ? "" : after.slice(lineBreak + 1);
  const folded = match[2];

  node.children = [
    {
      type: "paragraph",
      data: {
        hName: folded ? "summary" : "span",
        hProperties: { className: "callout-title" },
      },
      children: [
        { type: "text", value: custom || type[0].toUpperCase() + type.slice(1) },
      ],
    },
    ...(body.trim() || inline.length
      ? [
          {
            type: "paragraph",
            children: [
              ...(body.trim() ? [{ type: "text", value: body }] : []),
              ...inline,
            ],
          },
        ]
      : []),
    ...children.slice(1),
  ];
  node.data = {
    ...node.data,
    hName: folded ? "details" : "div",
    hProperties: {
      className: `callout callout-${type}`,
      ...(folded === "+" ? { open: true } : {}),
    },
  };
  return true;
}

function visit(node: MdNode) {
  if (!Array.isArray(node.children)) return;
  for (const child of node.children) {
    if (child.type === "blockquote" && applyCallout(child)) continue;
    visit(child);
  }
}

export default function remarkCallouts() {
  return (tree: MdNode) => {
    visit(tree);
  };
}

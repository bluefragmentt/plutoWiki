import { TextSelection } from "@tiptap/pm/state";
import {
  mergeAttributes,
  Node,
  type Editor,
  type JSONContent,
  type MarkdownParseHelpers,
  type MarkdownParseResult,
  type MarkdownRendererHelpers,
  type MarkdownToken,
} from "@tiptap/react";
import {
  CALLOUT_LABELS,
  CALLOUT_MARKER,
  type CalloutType,
} from "./callout-types";

function parseCallout(
  token: MarkdownToken,
  helpers: MarkdownParseHelpers,
): JSONContent | null {
  const paragraph = token.tokens?.[0];
  if (!paragraph || paragraph.type !== "paragraph" || !paragraph.raw) return null;

  const match = CALLOUT_MARKER.exec(paragraph.raw);
  if (!match) return null;

  const type = match[1].toLowerCase() as CalloutType;
  if (!CALLOUT_LABELS[type]) return null;

  const rest = paragraph.raw.slice(match[0].length).replace(/^\n/, "");
  const content: JSONContent[] = [];
  if (rest.trim()) {
    const inline = helpers.tokenizeInline
      ? helpers.parseInline(helpers.tokenizeInline(rest))
      : [helpers.createTextNode(rest.trim())];
    content.push(helpers.createNode("paragraph", undefined, inline));
  }
  const parseBlocks = helpers.parseBlockChildren ?? helpers.parseChildren;
  content.push(...parseBlocks((token.tokens ?? []).slice(1)));
  if (content.length === 0) content.push(helpers.createNode("paragraph"));

  return helpers.createNode(
    "callout",
    { type, title: match[3].trim(), fold: match[2] },
    content,
  );
}

/** Mirrors the built-in blockquote renderer for plain quotes. */
function renderQuote(
  node: JSONContent,
  helpers: MarkdownRendererHelpers,
): string {
  if (!node.content) return "";
  const prefix = ">";
  const blocks: string[] = [];
  node.content.forEach((child, index) => {
    const body = helpers.renderChild
      ? helpers.renderChild(child, index)
      : helpers.renderChildren([child]);
    blocks.push(
      body
        .split("\n")
        .map((line) => (line.trim() === "" ? prefix : `${prefix} ${line}`))
        .join("\n"),
    );
  });
  return blocks.join(`\n${prefix}\n`);
}

function renderCallout(
  node: JSONContent,
  helpers: MarkdownRendererHelpers,
): string {
  const attrs = node.attrs ?? {};
  const type = String(attrs.type ?? "note").toLowerCase();
  const known = CALLOUT_LABELS[type as CalloutType] ? type : "note";
  const title = String(attrs.title ?? "").trim();
  const marker = `[!${known.toUpperCase()}]${attrs.fold ?? ""}${
    title ? ` ${title}` : ""
  }`;

  const body: string[] = [];
  (node.content ?? []).forEach((child, index) => {
    body.push(
      helpers.renderChild
        ? helpers.renderChild(child, index)
        : helpers.renderChildren([child]),
    );
  });

  return [marker, ...body.join("\n\n").split("\n")]
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
}

/**
 * A callout is stored as an ordinary `> [!TYPE]` blockquote, so the Markdown
 * stays portable: the node parses from that token and writes it back.
 */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  priority: 110,
  markdownTokenName: "blockquote",

  addAttributes() {
    return {
      type: {
        default: "note",
        parseHTML: (element) => element.getAttribute("data-callout") ?? "note",
        renderHTML: (attributes) => ({ "data-callout": attributes.type }),
      },
      title: { default: "", rendered: false },
      fold: { default: "", rendered: false },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const type = String(node.attrs.type);
    const label = String(node.attrs.title || CALLOUT_LABELS[type as CalloutType]);
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: `callout callout-${type}`,
        "data-callout-title": label,
      }),
      0,
    ];
  },

  // Returning nothing lets the plain blockquote handler take the token.
  parseMarkdown: (token, helpers) =>
    parseCallout(token, helpers) as MarkdownParseResult,
  // Sharing the blockquote token name means this serializer also handles
  // plain quotes, so it has to render those as quotes.
  renderMarkdown: (node, helpers) =>
    node.type === "blockquote"
      ? renderQuote(node, helpers)
      : renderCallout(node, helpers),
});

/** Turns the current block into a callout, switches its type, or unwraps it. */
export function applyCallout(editor: Editor, type: CalloutType) {
  if (editor.isActive("callout", { type })) {
    unwrapCallout(editor);
    return;
  }
  if (editor.isActive("callout")) {
    editor.chain().focus().updateAttributes("callout", { type }).run();
    return;
  }
  wrapCallout(editor, type);
}

/** Wraps the block at the caret and leaves the caret inside the callout. */
function wrapCallout(editor: Editor, type: CalloutType) {
  const { state } = editor;
  const { $from } = state.selection;
  let depth = $from.depth;
  while (depth > 0 && !$from.node(depth).isTextblock) depth -= 1;
  if (depth === 0) return;

  const start = $from.before(depth);
  const end = $from.after(depth);
  const node = editor.schema.nodes.callout.createAndFill(
    { type },
    state.doc.slice(start, end).content,
  );
  if (!node) return;

  const tr = state.tr.replaceWith(start, end, node);
  tr.setSelection(TextSelection.near(tr.doc.resolve(start + 2), 1));
  editor.view.dispatch(tr);
  editor.view.focus();
}

function unwrapCallout(editor: Editor) {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth);
    if (node.type.name !== "callout") continue;
    const pos = $from.before(depth);
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.replaceWith(pos, pos + node.nodeSize, node.content);
        return true;
      })
      .run();
    return;
  }
}

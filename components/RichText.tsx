"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useReducer,
  useRef,
  useState,
} from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Image } from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Markdown } from "@tiptap/markdown";
import { CALLOUT_LABELS, EDITOR_CALLOUTS } from "@/lib/callout-types";
import { applyCallout, Callout } from "@/lib/tiptap-callout";
import type { PageTreeNode } from "@/lib/types";

type LinkTarget = {
  kind: "page" | "branch";
  label: string;
  detail: string;
  href: string;
};

function collectBranches(nodes: PageTreeNode[], out: LinkTarget[]) {
  for (const node of nodes) {
    if (node.type !== "branch") continue;
    out.push({
      kind: "branch",
      label: node.name,
      detail: node.path,
      href: `/b/${node.path}`,
    });
    collectBranches(node.children, out);
  }
}

export type RichTextHandle = {
  getMarkdown: () => string;
};

const extensions = [
  StarterKit.configure({
    link: { openOnClick: false, autolink: true, linkOnPaste: true },
  }),
  Image.configure({ inline: false, allowBase64: false }),
  TableKit.configure({ table: { resizable: false } }),
  Callout,
  Placeholder.configure({
    placeholder: "Start writing… Markdown shortcuts like # and - work here.",
  }),
  Markdown.configure({ markedOptions: { gfm: true } }),
];

const RichText = forwardRef<
  RichTextHandle,
  { initial: string; onChange: () => void }
>(function RichText({ initial, onChange }, ref) {
  const [, force] = useReducer((value: number) => value + 1, 0);
  const fileInput = useRef<HTMLInputElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkEditing, setLinkEditing] = useState(false);
  const [linkQuery, setLinkQuery] = useState("");
  const [linkTargets, setLinkTargets] = useState<LinkTarget[] | null>(null);
  const [linkError, setLinkError] = useState("");
  const linkLoad = useRef<"idle" | "loading" | "done">("idle");

  const editor = useEditor({
    extensions,
    content: initial,
    contentType: "markdown",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "tiptap",
        spellcheck: "true",
      },
    },
    onUpdate: () => onChange(),
  });

  useEffect(() => {
    if (!editor) return;
    editor.on("transaction", force);
    editor.on("selectionUpdate", force);
    return () => {
      editor.off("transaction", force);
      editor.off("selectionUpdate", force);
    };
  }, [editor, force]);

  useImperativeHandle(
    ref,
    () => ({
      getMarkdown: () => {
        try {
          return editor?.getMarkdown() ?? initial;
        } catch {
          return initial;
        }
      },
    }),
    [editor, initial],
  );

  async function uploadImage(file: File) {
    const form = new FormData();
    form.append("file", file);
    form.append("kind", "page");
    try {
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        window.alert(data.error || "Upload failed");
        return;
      }
      editor?.chain().focus().setImage({ src: data.url }).run();
    } catch {
      window.alert("Upload failed");
    }
  }

  function toolButton(
    label: string,
    title: string,
    active: boolean,
    action: () => void,
    extraClass = "",
  ) {
    return (
      <button
        type="button"
        key={label}
        title={title}
        className={[active ? "active" : "", extraClass].filter(Boolean).join(" ")}
        onMouseDown={(event) => event.preventDefault()}
        onClick={action}
        disabled={!editor}
      >
        {label}
      </button>
    );
  }

  const chain = () => editor?.chain().focus();

  async function loadLinkTargets() {
    linkLoad.current = "loading";
    try {
      const res = await fetch("/api/pages", { cache: "no-store" });
      if (!res.ok) throw new Error("Request failed");
      const data = (await res.json()) as {
        tree?: PageTreeNode[];
        pages?: { slug: string; title: string }[];
      };
      const branches: LinkTarget[] = [];
      collectBranches(data.tree ?? [], branches);
      const pages: LinkTarget[] = (data.pages ?? []).map((page) => ({
        kind: "page",
        label: page.title,
        detail: page.slug,
        href: `/p/${page.slug}`,
      }));
      branches.sort((a, b) => a.detail.localeCompare(b.detail));
      pages.sort((a, b) => a.label.localeCompare(b.label));
      setLinkTargets([...pages, ...branches]);
      linkLoad.current = "done";
    } catch {
      linkLoad.current = "idle";
      setLinkError("Could not load pages. You can still paste an address.");
    }
  }

  function openLinkDialog() {
    const previous = editor?.getAttributes("link").href as string | undefined;
    setLinkUrl(typeof previous === "string" ? previous : "");
    setLinkEditing(Boolean(previous));
    setLinkQuery("");
    setLinkError("");
    setLinkOpen(true);
    if (linkLoad.current === "idle") void loadLinkTargets();
  }

  function applyLink(href: string) {
    const value = href.trim();
    if (!value) {
      chain()?.extendMarkRange("link").unsetLink().run();
    } else {
      chain()?.extendMarkRange("link").setLink({ href: value }).run();
    }
    setLinkOpen(false);
  }

  const linkSearch = linkQuery.trim().toLowerCase();
  const linkMatches = (linkTargets ?? []).filter(
    (target) =>
      !linkSearch ||
      target.label.toLowerCase().includes(linkSearch) ||
      target.detail.toLowerCase().includes(linkSearch),
  );
  const linkPages = linkMatches.filter((target) => target.kind === "page");
  const linkBranches = linkMatches.filter((target) => target.kind === "branch");

  return (
    <>
      <div className="toolbar">
        {toolButton("B", "Bold", Boolean(editor?.isActive("bold")), () =>
          chain()?.toggleBold().run(),
        )}
        {toolButton("I", "Italic", Boolean(editor?.isActive("italic")), () =>
          chain()?.toggleItalic().run(),
        )}
        {toolButton("S", "Strikethrough", Boolean(editor?.isActive("strike")), () =>
          chain()?.toggleStrike().run(),
        )}
        {toolButton("Code", "Inline code", Boolean(editor?.isActive("code")), () =>
          chain()?.toggleCode().run(),
        )}
        <span className="divider" />
        {toolButton("H1", "Heading 1", Boolean(editor?.isActive("heading", { level: 1 })), () =>
          chain()?.toggleHeading({ level: 1 }).run(),
        )}
        {toolButton("H2", "Heading 2", Boolean(editor?.isActive("heading", { level: 2 })), () =>
          chain()?.toggleHeading({ level: 2 }).run(),
        )}
        {toolButton("H3", "Heading 3", Boolean(editor?.isActive("heading", { level: 3 })), () =>
          chain()?.toggleHeading({ level: 3 }).run(),
        )}
        <span className="divider" />
        {toolButton("• List", "Bullet list", Boolean(editor?.isActive("bulletList")), () =>
          chain()?.toggleBulletList().run(),
        )}
        {toolButton("1. List", "Numbered list", Boolean(editor?.isActive("orderedList")), () =>
          chain()?.toggleOrderedList().run(),
        )}
        {toolButton("❝", "Blockquote", Boolean(editor?.isActive("blockquote")), () =>
          chain()?.toggleBlockquote().run(),
        )}
        {toolButton("</>", "Code block", Boolean(editor?.isActive("codeBlock")), () =>
          chain()?.toggleCodeBlock().run(),
        )}
        <span className="divider" />
        {EDITOR_CALLOUTS.map((type) =>
          toolButton(
            CALLOUT_LABELS[type],
            `Callout: ${CALLOUT_LABELS[type]}`,
            Boolean(editor?.isActive("callout", { type })),
            () => {
              if (editor) applyCallout(editor, type);
            },
            `callout-btn callout-${type}`,
          ),
        )}
        <span className="divider" />
        {toolButton("Link", "Add link", Boolean(editor?.isActive("link")), () =>
          openLinkDialog(),
        )}
        {toolButton("Image", "Upload image", false, () => fileInput.current?.click())}
        {toolButton("Table", "Insert table", false, () =>
          chain()?.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
        )}
        {toolButton("—", "Divider", false, () => chain()?.setHorizontalRule().run())}
        <span className="divider" />
        {toolButton("↶", "Undo", false, () => chain()?.undo().run())}
        {toolButton("↷", "Redo", false, () => chain()?.redo().run())}
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void uploadImage(file);
            event.target.value = "";
          }}
        />
      </div>
      <div className="rich-text">
        <EditorContent editor={editor} />
      </div>
      {linkOpen && (
        <div className="modal-backdrop" onClick={() => setLinkOpen(false)}>
          <div
            className="modal link-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Add link"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") setLinkOpen(false);
            }}
          >
            <h3>Add link</h3>
            <div className="field">
              <label htmlFor="link-url">Web address</label>
              <input
                id="link-url"
                type="text"
                autoFocus
                value={linkUrl}
                placeholder="https://example.com"
                onChange={(event) => setLinkUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    applyLink(linkUrl);
                  }
                }}
              />
            </div>

            <div className="link-picker">
              <label htmlFor="link-search">Or choose a page or branch</label>
              <input
                id="link-search"
                type="text"
                value={linkQuery}
                placeholder="Search pages and branches"
                onChange={(event) => setLinkQuery(event.target.value)}
              />
              {linkError && <p className="link-picker-note error-text">{linkError}</p>}
              {!linkError && !linkTargets && (
                <p className="link-picker-note">Loading…</p>
              )}
              {linkTargets && linkMatches.length === 0 && (
                <p className="link-picker-note">Nothing matches that search.</p>
              )}
              {linkMatches.length > 0 && (
                <div className="link-picker-list">
                  {(
                    [
                      ["Pages", linkPages],
                      ["Branches", linkBranches],
                    ] as const
                  ).map(([group, items]) =>
                    items.length ? (
                      <div className="link-picker-group" key={group}>
                        <span className="link-picker-heading">{group}</span>
                        {items.map((item) => (
                          <button
                            key={item.href}
                            type="button"
                            className="link-picker-item"
                            onClick={() => applyLink(item.href)}
                          >
                            <span className="link-picker-label">{item.label}</span>
                            <span className="link-picker-path">{item.detail}</span>
                          </button>
                        ))}
                      </div>
                    ) : null,
                  )}
                </div>
              )}
            </div>

            <div className="modal-actions">
              {linkEditing && (
                <button type="button" className="btn" onClick={() => applyLink("")}>
                  Remove link
                </button>
              )}
              <button type="button" className="btn" onClick={() => setLinkOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => applyLink(linkUrl)}
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
});

export default RichText;

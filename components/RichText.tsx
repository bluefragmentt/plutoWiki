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
import { useDialogFocus } from "@/lib/use-dialog-focus";
import type { PageTreeNode } from "@/lib/types";
import { BranchIcon, FileIcon, SearchIcon } from "./icons";
import BadgeBuilder, { type BadgeInsert } from "./BadgeBuilder";

function LinkGlyph() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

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

function imageFiles(list: FileList | null | undefined): File[] {
  return Array.from(list ?? []).filter((file) => file.type.startsWith("image/"));
}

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
  const linkDialogRef = useRef<HTMLDivElement>(null);
  const uploadFiles = useRef<(files: File[], pos?: number) => void>(() => {});
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [badgeOpen, setBadgeOpen] = useState(false);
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
      handlePaste(_view, event) {
        const files = imageFiles(event.clipboardData?.files);
        if (files.length === 0) return false;
        event.preventDefault();
        uploadFiles.current(files);
        return true;
      },
      handleDrop(view, event, _slice, moved) {
        if (moved) return false;
        const files = imageFiles(event.dataTransfer?.files);
        if (files.length === 0) return false;
        event.preventDefault();
        const pos = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        })?.pos;
        uploadFiles.current(files, pos);
        return true;
      },
    },
    onUpdate: () => onChange(),
  });

  useDialogFocus(linkDialogRef, () => setLinkOpen(false), linkOpen);

  useEffect(() => {
    uploadFiles.current = (files, pos) => void uploadImages(files, pos);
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

  async function uploadImages(files: File[], pos?: number) {
    if (!editor) return;
    const sources: string[] = [];
    for (const file of files) {
      const form = new FormData();
      form.append("file", file);
      form.append("kind", "page");
      try {
        const res = await fetch("/api/upload", { method: "POST", body: form });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          window.alert(data.error || "Upload failed");
          continue;
        }
        sources.push(data.url);
      } catch {
        window.alert("Upload failed");
      }
    }
    if (sources.length === 0) return;
    const nodes = sources.map((src) => ({
      type: "image",
      attrs: { src },
    }));
    if (typeof pos === "number") {
      const at = Math.min(pos, editor.state.doc.content.size);
      editor.chain().focus().insertContentAt(at, nodes).run();
    } else {
      editor.chain().focus().insertContent(nodes).run();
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

  function insertBadge(badge: BadgeInsert) {
    chain()?.setImage({ src: badge.url, alt: badge.alt }).run();
    setBadgeOpen(false);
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
        {toolButton("Badge", "Insert badge", badgeOpen, () =>
          setBadgeOpen(true),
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
            if (file) void uploadImages([file]);
            event.target.value = "";
          }}
        />
      </div>
      <div
        className={`rich-text${dragging ? " rich-text-drop" : ""}`}
        onDragEnter={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          dragDepth.current += 1;
          if (dragDepth.current === 1) setDragging(true);
        }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        }}
        onDrop={(event) => {
          dragDepth.current = 0;
          setDragging(false);
          if (event.defaultPrevented) return;
          const files = imageFiles(event.dataTransfer.files);
          if (files.length === 0) return;
          event.preventDefault();
          uploadFiles.current(files);
        }}
      >
        <EditorContent editor={editor} />
        {dragging && (
          <div className="rich-text-drop-hint" aria-hidden="true">
            Drop image to upload
          </div>
        )}
      </div>
      {badgeOpen && (
        <BadgeBuilder
          onInsert={insertBadge}
          onClose={() => setBadgeOpen(false)}
        />
      )}
      {linkOpen && (
        <div className="modal-backdrop" onClick={() => setLinkOpen(false)}>
          <div
            ref={linkDialogRef}
            className="modal link-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Add link"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="link-head">
              <span className="link-head-icon" aria-hidden="true">
                <LinkGlyph />
              </span>
              <div>
                <h3>Add link</h3>
                <p>Link to a web address, a page or a branch.</p>
              </div>
            </div>

            <label className="link-label" htmlFor="link-url">
              Web address
            </label>
            <input
              id="link-url"
              type="text"
              className="link-input"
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

            <div className="link-or" aria-hidden="true">
              <span>or link a page</span>
            </div>

            <div className="link-search">
              <SearchIcon size={14} />
              <input
                id="link-search"
                type="text"
                value={linkQuery}
                placeholder="Search pages and branches"
                aria-label="Search pages and branches"
                onChange={(event) => setLinkQuery(event.target.value)}
              />
            </div>

            {linkError && <p className="link-note error-text">{linkError}</p>}
            {!linkError && !linkTargets && (
              <p className="link-empty">Loading pages…</p>
            )}
            {linkTargets && linkMatches.length === 0 && (
              <p className="link-empty">
                No page or branch matches “{linkQuery.trim()}”.
              </p>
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
                      <span className="link-picker-heading">
                        {group}
                        <span className="link-picker-count">{items.length}</span>
                      </span>
                      {items.map((item) => (
                        <button
                          key={item.href}
                          type="button"
                          className="link-picker-item"
                          onClick={() => applyLink(item.href)}
                        >
                          <span className="link-picker-icon" aria-hidden="true">
                            {item.kind === "branch" ? (
                              <BranchIcon size={14} />
                            ) : (
                              <FileIcon size={14} />
                            )}
                          </span>
                          <span className="link-picker-label">{item.label}</span>
                          <span className="link-picker-path">{item.detail}</span>
                        </button>
                      ))}
                    </div>
                  ) : null,
                )}
              </div>
            )}

            <div className="link-actions">
              {linkEditing && (
                <button
                  type="button"
                  className="link-remove"
                  onClick={() => applyLink("")}
                >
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

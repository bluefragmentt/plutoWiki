"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useReducer,
  useRef,
} from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Image } from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extension-placeholder";
import { Markdown } from "@tiptap/markdown";
import { CALLOUT_LABELS, EDITOR_CALLOUTS } from "@/lib/callout-types";
import { applyCallout, Callout } from "@/lib/tiptap-callout";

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
        {toolButton("Link", "Add link", Boolean(editor?.isActive("link")), () => {
          const previous = editor?.getAttributes("link").href as string | undefined;
          const url = window.prompt("Link URL", previous ?? "https://");
          if (url === null) return;
          if (!url.trim()) {
            chain()?.unsetLink().run();
            return;
          }
          chain()?.extendMarkRange("link").setLink({ href: url.trim() }).run();
        })}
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
    </>
  );
});

export default RichText;

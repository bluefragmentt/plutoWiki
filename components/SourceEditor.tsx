"use client";

import { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { imageFiles, uploadImages } from "@/lib/image-upload";

async function insertImages(files: File[], pos: number, view: EditorView) {
  const uploaded = await uploadImages(files);
  if (uploaded.length === 0 || !view.dom.isConnected) return;
  const markdown = uploaded
    .map((image) => `![${image.alt}](${image.url})`)
    .join("\n");
  const at = Math.min(pos, view.state.doc.length);
  view.dispatch({
    changes: { from: at, insert: markdown },
    selection: { anchor: at + markdown.length },
    scrollIntoView: true,
  });
  view.focus();
}

const highlight = HighlightStyle.define([
  { tag: tags.heading1, color: "#ffffff", fontWeight: "700", fontSize: "1.1em" },
  { tag: [tags.heading2, tags.heading3], color: "#f0f2f7", fontWeight: "650" },
  { tag: [tags.heading4, tags.heading5, tags.heading6], color: "#dfe3ec", fontWeight: "600" },
  { tag: tags.strong, color: "#ffffff", fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic", color: "#e3e6ee" },
  { tag: tags.strikethrough, textDecoration: "line-through", color: "rgba(255,255,255,0.55)" },
  { tag: tags.link, color: "var(--accent)", textDecoration: "underline" },
  { tag: tags.url, color: "var(--accent)" },
  { tag: tags.monospace, color: "#9ecbff" },
  { tag: tags.quote, color: "rgba(255,255,255,0.6)", fontStyle: "italic" },
  { tag: tags.list, color: "#c9a7ff" },
  { tag: tags.contentSeparator, color: "rgba(255,255,255,0.35)" },
  { tag: tags.processingInstruction, color: "rgba(255,255,255,0.45)" },
  { tag: tags.meta, color: "rgba(255,255,255,0.5)" },
]);

const theme = EditorView.theme(
  {
    "&": { backgroundColor: "transparent", color: "var(--content-text)" },
    ".cm-content": { caretColor: "var(--accent)", padding: "14px 0" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--accent)" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
      { backgroundColor: "color-mix(in srgb, var(--accent) 30%, transparent)" },
    ".cm-activeLine": { backgroundColor: "rgba(255,255,255,0.035)" },
    ".cm-gutters": { backgroundColor: "transparent", color: "rgba(255,255,255,0.28)" },
    ".cm-panels": { backgroundColor: "#151518", color: "var(--content-text)" },
  },
  { dark: true },
);

export default function SourceEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const extensions = useMemo(
    () => [
      markdown(),
      syntaxHighlighting(highlight),
      theme,
      EditorView.lineWrapping,
      EditorView.domEventHandlers({
        paste(event, view) {
          const files = imageFiles(event.clipboardData?.files);
          if (files.length === 0) return false;
          event.preventDefault();
          void insertImages(files, view.state.selection.main.head, view);
          return true;
        },
        drop(event, view) {
          const files = imageFiles(event.dataTransfer?.files);
          if (files.length === 0) return false;
          event.preventDefault();
          const pos =
            view.posAtCoords({ x: event.clientX, y: event.clientY }) ??
            view.state.selection.main.head;
          void insertImages(files, pos, view);
          return true;
        },
      }),
    ],
    [],
  );

  return (
    <div className="source-editor">
      <CodeMirror
        value={value}
        height="auto"
        extensions={extensions}
        onChange={onChange}
        basicSetup={{
          lineNumbers: true,
          foldGutter: false,
          autocompletion: false,
          highlightActiveLine: true,
          bracketMatching: false,
          closeBrackets: false,
        }}
        placeholder="Write markdown…"
      />
    </div>
  );
}

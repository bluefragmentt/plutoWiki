export type CalloutType =
  | "note"
  | "info"
  | "todo"
  | "tip"
  | "hint"
  | "success"
  | "important"
  | "abstract"
  | "example"
  | "question"
  | "warning"
  | "caution"
  | "danger"
  | "failure"
  | "error"
  | "bug"
  | "quote";

/**
 * The known types, used to validate the marker. Callouts are not labelled with
 * text: the colour and the icon carry the meaning.
 */
export const CALLOUT_LABELS: Record<CalloutType, string> = {
  note: "Note",
  info: "Info",
  todo: "Todo",
  tip: "Tip",
  hint: "Hint",
  success: "Success",
  important: "Important",
  abstract: "Abstract",
  example: "Example",
  question: "Question",
  warning: "Warning",
  caution: "Caution",
  danger: "Danger",
  failure: "Failure",
  error: "Error",
  bug: "Bug",
  quote: "Quote",
};

/** The types the rich text toolbar offers. */
export const EDITOR_CALLOUTS: CalloutType[] = [
  "note",
  "tip",
  "important",
  "warning",
  "caution",
];

/** `> [!NOTE]`, `> [!warning] Custom title`, `> [!tip]-` (folded). */
export const CALLOUT_MARKER = /^\[!([a-z][a-z0-9_-]*)\]([+-]?)[ \t]*([^\n]*)/i;

export type BadgeStyle =
  | "flat"
  | "flat-square"
  | "plastic"
  | "for-the-badge"
  | "social";

export const BADGE_STYLES: { id: BadgeStyle; label: string }[] = [
  { id: "flat", label: "Flat" },
  { id: "flat-square", label: "Flat square" },
  { id: "plastic", label: "Plastic" },
  { id: "for-the-badge", label: "For the badge" },
  { id: "social", label: "Social" },
];

export type BadgeOptions = {
  /** Left-hand text. May be empty for a one-sided badge. */
  label: string;
  /** Right-hand text. Required. */
  message: string;
  /** Right-hand background colour, hex with or without `#`, or a named colour. */
  color: string;
  /** Left-hand background colour. */
  labelColor: string;
  style: BadgeStyle;
  /** Simple Icons slug, for example `github`. */
  logo: string;
  /** Logo colour (`#rrggbb`). Empty leaves the logo in its brand colour. */
  logoColor: string;
  /** Alt text. Empty uses "label: message". */
  alt: string;
};

export const DEFAULT_BADGE: BadgeOptions = {
  label: "build",
  message: "passing",
  color: "#4c8dff",
  labelColor: "#555555",
  style: "flat",
  logo: "",
  logoColor: "#ffffff",
  alt: "",
};

/**
 * Shields.io static badge escaping: `-` becomes `--`, `_` becomes `__` and
 * whitespace becomes `_`. Percent-encoding afterwards keeps the escapes.
 */
export function escapeBadgeText(value: string): string {
  return value
    .trim()
    .replace(/-/g, "--")
    .replace(/_/g, "__")
    .replace(/\s+/g, "_");
}

const HEX_RE = /^#?([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const NAMED_RE = /^[a-zA-Z]+$/;

/** Return a colour as shields.io expects it: hex without `#`, or a name. */
export function badgeColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (HEX_RE.test(trimmed)) return trimmed.replace(/^#/, "");
  if (NAMED_RE.test(trimmed)) return trimmed.toLowerCase();
  return fallback;
}

function encodePart(text: string): string {
  // Parentheses are left alone by encodeURIComponent but end a Markdown
  // image address, so encode them as well.
  return encodeURIComponent(text)
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");
}

function cleanAlt(value: string): string {
  // Square brackets end Markdown image alt text; drop them so the saved
  // Markdown always parses back to the same picture.
  return value.trim().replace(/\s+/g, " ").replace(/[[\]]/g, "");
}

export function badgeAlt(options: BadgeOptions): string {
  const label = cleanAlt(options.label);
  const message = cleanAlt(options.message);
  const custom = cleanAlt(options.alt);
  if (custom) return custom;
  return label ? `${label}: ${message}` : message;
}

export function buildBadgeUrl(options: BadgeOptions): string {
  const label = escapeBadgeText(options.label);
  const message = escapeBadgeText(options.message) || "badge";
  const color = badgeColor(options.color, "4c8dff");
  const labelColor = badgeColor(options.labelColor, "555555");

  const labelPart = label ? encodePart(label) : "";
  const messagePart = encodePart(message);
  const base = `https://img.shields.io/badge/${labelPart}-${messagePart}-${color}`;

  const params: string[] = [];
  const style = BADGE_STYLES.some((entry) => entry.id === options.style)
    ? options.style
    : "flat";
  if (style !== "flat") params.push(`style=${style}`);

  const logo = options.logo.trim().toLowerCase().replace(/\s+/g, "-");
  if (/^[a-z0-9._-]+$/.test(logo)) {
    params.push(`logo=${encodeURIComponent(logo)}`);
    const logoColor = badgeColor(options.logoColor, "");
    if (logoColor) params.push(`logoColor=${logoColor}`);
  }
  if (label) params.push(`labelColor=${labelColor}`);

  return params.length ? `${base}?${params.join("&")}` : base;
}

export function badgeMarkdown(options: BadgeOptions): string {
  return `![${badgeAlt(options)}](${buildBadgeUrl(options)})`;
}

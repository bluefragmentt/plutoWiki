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
  /** Left-hand text. Empty gives a one-sided badge. */
  label: string;
  /** Right-hand text. */
  message: string;
  /** Right-hand background colour from the colour picker (`#rrggbb`). */
  color: string;
  /** Left-hand background colour from the colour picker (`#rrggbb`). */
  labelColor: string;
  style: BadgeStyle;
  /** Simple Icons slug, for example `github`. */
  logo: string;
  /** Logo colour from the colour picker (`#rrggbb`). Empty leaves the logo in its brand colour. */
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
 * whitespace becomes `_`.
 */
function escapeText(value: string): string {
  return value
    .trim()
    .replace(/-/g, "--")
    .replace(/_/g, "__")
    .replace(/\s+/g, "_");
}

/** Colour as shields.io expects it: hex without the `#`, or the fallback. */
function hexColor(value: string, fallback: string): string {
  return /^#[0-9a-f]{6}$/i.test(value) ? value.slice(1) : fallback;
}

function encodePart(text: string): string {
  // Parentheses are left alone by encodeURIComponent but end a Markdown
  // image address, so encode them as well.
  return encodeURIComponent(text).replace(/[()]/g, (char) =>
    char === "(" ? "%28" : "%29",
  );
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
  const label = escapeText(options.label);
  const message = escapeText(options.message);
  const color = hexColor(options.color, DEFAULT_BADGE.color.slice(1));
  const base = `https://img.shields.io/badge/${label ? encodePart(label) : ""}-${encodePart(message)}-${color}`;

  const params: string[] = [];
  if (options.style !== "flat") params.push(`style=${options.style}`);

  const logo = options.logo.trim().toLowerCase().replace(/\s+/g, "-");
  if (/^[a-z0-9._-]+$/.test(logo)) {
    params.push(`logo=${logo}`);
    if (options.logoColor) {
      params.push(`logoColor=${hexColor(options.logoColor, "ffffff")}`);
    }
  }
  if (label) {
    params.push(`labelColor=${hexColor(options.labelColor, DEFAULT_BADGE.labelColor.slice(1))}`);
  }

  return params.length ? `${base}?${params.join("&")}` : base;
}

export function badgeMarkdown(options: BadgeOptions): string {
  return `![${badgeAlt(options)}](${buildBadgeUrl(options)})`;
}

export type ChangelogSection = {
  title: string;
  items: string[];
};

export type ChangelogEntry = {
  version: string;
  date: string;
  sections: ChangelogSection[];
};

/** A release heading such as `## [4.2.1] — 2026-12-30`. */
const HEADING_RE = /^##\s+\[?v?(\d+\.\d+\.\d+)\]?(?:\s*[—–-]\s*(.+))?\s*$/;

/** Read the release entries of a CHANGELOG.md file, newest first. */
export function parseChangelog(markdown: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let entry: ChangelogEntry | null = null;
  let section: ChangelogSection | null = null;
  let item: string[] = [];

  function flushItem() {
    const text = item.join(" ").trim();
    if (text && section) section.items.push(text);
    item = [];
  }

  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.startsWith("## ")) {
      flushItem();
      section = null;
      const match = HEADING_RE.exec(line);
      entry = match
        ? { version: match[1], date: (match[2] ?? "").trim(), sections: [] }
        : null;
      if (entry) entries.push(entry);
    } else if (!entry) {
      continue;
    } else if (line.startsWith("### ")) {
      flushItem();
      section = { title: line.slice(4).trim(), items: [] };
      entry.sections.push(section);
    } else if (!section) {
      continue;
    } else if (/^\s*[-*]\s+/.test(line)) {
      flushItem();
      item = [line.replace(/^\s*[-*]\s+/, "")];
    } else if (/^\s+\S/.test(line) && item.length > 0) {
      // A wrapped bullet line belongs to the same item.
      item.push(line.trim());
    } else if (!line.trim()) {
      flushItem();
    }
  }
  flushItem();
  return entries;
}

function versionParts(version: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Positive when `a` is newer than `b`, 0 when equal, NaN when unreadable. */
export function compareVersions(a: string, b: string): number {
  const left = versionParts(a);
  const right = versionParts(b);
  if (!left || !right) return NaN;
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

/** Entries newer than `current` and no newer than `available`. */
export function changesBetween(
  entries: ChangelogEntry[],
  current: string | null,
  available: string | null,
): ChangelogEntry[] {
  return entries.filter((entry) => {
    if (current && compareVersions(entry.version, current) <= 0) return false;
    if (available && compareVersions(entry.version, available) > 0) return false;
    return true;
  });
}

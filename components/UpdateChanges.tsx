import type { ReactNode } from "react";
import type { ChangelogEntry } from "@/lib/changelog";

/** Turn the inline Markdown of a changelog item into React nodes. */
function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const key = match.index;
    if (key > last) nodes.push(text.slice(last, key));
    const token = match[0];
    if (token.startsWith("**")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (link && /^https?:\/\//.test(link[2])) {
        nodes.push(
          <a key={key} href={link[2]} target="_blank" rel="noreferrer">
            {link[1]}
          </a>,
        );
      } else if (link) {
        nodes.push(link[1]);
      }
    }
    last = key + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export default function UpdateChanges({
  entries,
  compact = false,
}: {
  entries: ChangelogEntry[];
  compact?: boolean;
}) {
  return (
    <div className={`update-changes${compact ? " update-changes-compact" : ""}`}>
      {entries.map((entry) => (
        <section key={entry.version} className="update-change">
          <p className="update-change-version">
            v{entry.version}
            {entry.date && <span>{entry.date}</span>}
          </p>
          {entry.sections.map((section) => (
            <div key={section.title} className="update-change-section">
              <span className="update-change-title">{section.title}</span>
              <ul>
                {section.items.map((item, index) => (
                  <li key={index}>{inline(item)}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

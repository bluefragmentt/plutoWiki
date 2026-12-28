"use client";

import { useEffect, useState } from "react";
import {
  BADGE_STYLES,
  DEFAULT_BADGE,
  badgeAlt,
  badgeMarkdown,
  buildBadgeUrl,
  type BadgeOptions,
  type BadgeStyle,
} from "@/lib/badges";

export type BadgeInsert = {
  url: string;
  alt: string;
};

function BadgeGlyph() {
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
      <rect x="2" y="7" width="20" height="10" rx="3" />
      <path d="M9 7v10" />
      <path d="M5.5 12h1M12.5 12h5" />
    </svg>
  );
}

export default function BadgeBuilder({
  onInsert,
  onClose,
}: {
  onInsert: (badge: BadgeInsert) => void;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<BadgeOptions>(DEFAULT_BADGE);
  const [logoColorEnabled, setLogoColorEnabled] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function set<K extends keyof BadgeOptions>(key: K, value: BadgeOptions[K]) {
    setOptions((previous) => ({ ...previous, [key]: value }));
  }

  const hasLogo = options.logo.trim().length > 0;
  const effective: BadgeOptions = {
    ...options,
    logoColor: logoColorEnabled && hasLogo ? options.logoColor : "",
  };
  const hasMessage = options.message.trim().length > 0;
  const canInsert = hasMessage;

  const url = buildBadgeUrl(effective);
  const alt = badgeAlt(effective);
  const markdown = badgeMarkdown(effective);

  function submit() {
    if (!canInsert) return;
    onInsert({ url, alt });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal link-modal badge-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Insert badge"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
            event.preventDefault();
            submit();
          }
        }}
      >
        <div className="link-head">
          <span className="link-head-icon" aria-hidden="true">
            <BadgeGlyph />
          </span>
          <div>
            <h3>Insert badge</h3>
            <p>Build a shields.io badge and add it to the page.</p>
          </div>
        </div>

        <div className="badge-preview" aria-live="polite">
          {hasMessage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={alt} />
          ) : (
            <span className="badge-preview-empty">
              Type the right-hand text to see the badge.
            </span>
          )}
        </div>

        <div className="badge-grid">
          <div className="field">
            <label htmlFor="badge-label">Label</label>
            <input
              id="badge-label"
              type="text"
              value={options.label}
              maxLength={60}
              placeholder="build"
              autoFocus
              onChange={(event) => set("label", event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="badge-message">Message</label>
            <input
              id="badge-message"
              type="text"
              value={options.message}
              maxLength={60}
              placeholder="passing"
              onChange={(event) => set("message", event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="badge-color">Message colour</label>
            <div className="badge-color">
              <input
                id="badge-color"
                type="color"
                value={options.color}
                onChange={(event) => set("color", event.target.value)}
              />
              <code>{options.color}</code>
            </div>
          </div>
          <div className="field">
            <label htmlFor="badge-label-color">Label colour</label>
            <div className="badge-color">
              <input
                id="badge-label-color"
                type="color"
                value={options.labelColor}
                onChange={(event) => set("labelColor", event.target.value)}
              />
              <code>{options.labelColor}</code>
            </div>
          </div>
          <div className="field">
            <label htmlFor="badge-style">Style</label>
            <select
              id="badge-style"
              value={options.style}
              onChange={(event) => set("style", event.target.value as BadgeStyle)}
            >
              {BADGE_STYLES.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="badge-logo">Logo</label>
            <input
              id="badge-logo"
              type="text"
              value={options.logo}
              maxLength={40}
              placeholder="github"
              onChange={(event) => set("logo", event.target.value)}
            />
          </div>
        </div>

        <p className="field-hint badge-hint">
          Logo names come from Simple Icons, for example{" "}
          <code>github</code>, <code>docker</code> or <code>markdown</code>.
        </p>

        <label className="checkbox-row badge-check">
          <input
            type="checkbox"
            checked={logoColorEnabled && hasLogo}
            disabled={!hasLogo}
            onChange={(event) => setLogoColorEnabled(event.target.checked)}
          />
          <span>Colour the logo</span>
        </label>
        {logoColorEnabled && hasLogo && (
          <div className="field">
            <label htmlFor="badge-logo-color">Logo colour</label>
            <div className="badge-color">
              <input
                id="badge-logo-color"
                type="color"
                value={options.logoColor}
                onChange={(event) => set("logoColor", event.target.value)}
              />
              <code>{options.logoColor}</code>
            </div>
          </div>
        )}

        <div className="field">
          <label htmlFor="badge-alt">Alt text (optional)</label>
          <input
            id="badge-alt"
            type="text"
            value={options.alt}
            maxLength={120}
            placeholder={badgeAlt({ ...effective, alt: "" })}
            onChange={(event) => set("alt", event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="badge-markdown">Markdown</label>
          <input
            id="badge-markdown"
            type="text"
            readOnly
            value={markdown}
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>

        <div className="link-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canInsert}
            onClick={submit}
          >
            Insert badge
          </button>
        </div>
      </div>
    </div>
  );
}

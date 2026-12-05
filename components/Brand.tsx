import type { PublicSettings } from "@/lib/types";

/**
 * The site mark. `icon` is the sidebar/favicon mark, `logo` the image shown on
 * every other surface (login, setup). Both fall back to the site initial.
 */
export default function Brand({
  settings,
  variant = "icon",
  className,
}: {
  settings: PublicSettings;
  variant?: "icon" | "logo";
  className?: string;
}) {
  const { site } = settings;
  const source = variant === "logo" ? site.logo || site.icon : site.icon;

  if (source) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={source}
        alt=""
        className={`brand-logo ${
          variant === "logo" ? "brand-logo-wide" : "brand-logo-mark"
        } ${className ?? ""}`}
      />
    );
  }

  return (
    <span className={`brand-mark ${className ?? ""}`}>
      {(site.name.trim()[0] ?? "W").toUpperCase()}
    </span>
  );
}

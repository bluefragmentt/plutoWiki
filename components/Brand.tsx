import type { PublicSettings } from "@/lib/types";

export default function Brand({
  settings,
  className,
}: {
  settings: PublicSettings;
  className?: string;
}) {
  const { site } = settings;
  if (site.logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={site.logo}
        alt=""
        className={`brand-logo ${className ?? ""}`}
      />
    );
  }
  if (site.logoText) {
    return (
      <span className={`brand-mark text ${className ?? ""}`}>{site.logoText}</span>
    );
  }
  return (
    <span className={`brand-mark ${className ?? ""}`}>
      {(site.name.trim()[0] ?? "W").toUpperCase()}
    </span>
  );
}

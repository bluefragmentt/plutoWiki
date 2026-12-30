export type Recent = { slug: string; title: string };

const RECENTS_KEY = "wiki.recents";
const HOME_ON_START_KEY = "wiki.openHomeOnStart";

export function getRecents(): Recent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Recent[];
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed
      .filter((entry) => entry && typeof entry.slug === "string")
      .filter((entry) => {
        if (seen.has(entry.slug)) return false;
        seen.add(entry.slug);
        return true;
      })
      .slice(0, 5);
  } catch {
    return [];
  }
}

export function pushRecent(recent: Recent): void {
  if (typeof window === "undefined") return;
  const existing = getRecents().filter((entry) => entry.slug !== recent.slug);
  const next = [recent, ...existing].slice(0, 5);
  window.localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("wiki:recents"));
}

export function openHomeOnStart(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(HOME_ON_START_KEY) !== "off";
}

export function setOpenHomeOnStart(value: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(HOME_ON_START_KEY, value ? "on" : "off");
  window.dispatchEvent(new Event("wiki:home-pref"));
}

export function getStorageFlag(key: string): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(key);
}

export function setStorageFlag(key: string, value: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, value);
}

import { getSettings } from "@/lib/config";
import { readUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function generatedIcon(name: string, accent: string) {
  const letter = escapeXml((name.trim()[0] ?? "W").toUpperCase());
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="${escapeXml(accent)}"/>
  <text x="32" y="42" font-family="ui-sans-serif, system-ui, sans-serif" font-size="34" font-weight="700" fill="#ffffff" text-anchor="middle">${letter}</text>
</svg>`;
}

export async function GET() {
  let icon = "";
  let name = "Wiki";
  let accent = "#4c8dff";
  try {
    const settings = await getSettings();
    icon = settings.site.icon;
    name = settings.site.name;
    accent = settings.theme.accent;
  } catch {
    // Fall through to the generated icon: the favicon must never 500.
  }

  if (icon.startsWith("/media/")) {
    const file = await readUpload(icon.replace(/^\/media\//, ""));
    if (file) {
      return new Response(new Uint8Array(file.data), {
        headers: {
          "content-type": file.type,
          "cache-control": "public, max-age=3600",
        },
      });
    }
  }

  if (/^https?:\/\//i.test(icon)) {
    return Response.redirect(icon, 307);
  }

  return new Response(generatedIcon(name, accent), {
    headers: {
      "content-type": "image/svg+xml",
      "cache-control": "public, max-age=3600",
    },
  });
}

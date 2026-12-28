import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/config";
import { isBrandingPath, readUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const MEDIA_HEADERS = {
  "x-content-type-options": "nosniff",
  "content-security-policy":
    "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const segments = (await params).path;
  const relative = segments.join("/");
  // Avatars are never SVG; refuse any uploaded earlier so it cannot run.
  if (relative.startsWith("avatars/") && /\.svg$/i.test(relative)) {
    return new Response("Not found", { status: 404 });
  }
  if (isBrandingPath(relative)) {
    const file = await readUpload(relative);
    if (!file) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(file.data), {
      headers: {
        ...MEDIA_HEADERS,
        "content-type": file.type,
        "cache-control": "public, max-age=300",
      },
    });
  }

  const settings = await getSettings();
  const user = await getSessionUser();
  if (!user && !settings.access.publicAccess) {
    return new Response("Unauthorized", { status: 401 });
  }

  const file = await readUpload(relative);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      ...MEDIA_HEADERS,
      "content-type": file.type,
      "cache-control": "private, max-age=3600",
    },
  });
}

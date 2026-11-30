import { badRequest, forbidden, isSameOrigin, json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { setupRequired } from "@/lib/setup";
import { saveUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "image/avif",
  "image/x-icon",
  "image/vnd.microsoft.icon",
]);

const EXT_BY_TYPE: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/avif": "avif",
  "image/x-icon": "ico",
  "image/vnd.microsoft.icon": "ico",
};

const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");

  const form = await req.formData().catch(() => null);
  if (!form) return badRequest("Expected multipart form data");
  const file = form.get("file");
  const kind = String(form.get("kind") ?? "page");

  const user = await getSessionUser();
  if (!user) {
    const inSetup = await setupRequired();
    if (!(inSetup && kind === "branding")) return unauthorized();
  } else if (kind === "branding" && user.role !== "admin") {
    return forbidden("Only administrators can change branding");
  }
  if (!(file instanceof File)) return badRequest("No file uploaded");
  if (file.size > MAX_BYTES) return badRequest("Images must be 8 MB or smaller");
  if (!IMAGE_TYPES.has(file.type)) return badRequest("Unsupported image type");

  const ext = EXT_BY_TYPE[file.type] ?? "bin";
  const base =
    (file.name || "image")
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "image";
  const folder = kind === "branding" ? "branding" : "pages";
  const name = `${Date.now()}-${base}.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const url = await saveUpload(`${folder}/${name}`, bytes);
  return json({ ok: true, url });
}

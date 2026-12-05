import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { setupRequired } from "@/lib/setup";
import { UploadError, saveImageUpload } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");

  const form = await req.formData().catch(() => null);
  if (!form) return badRequest("Expected multipart form data");
  const kind = String(form.get("kind") ?? "page");

  const user = await getSessionUser();
  if (!user) {
    const inSetup = await setupRequired();
    if (!(inSetup && kind === "branding")) return unauthorized();
  } else if (kind === "branding" && user.role !== "admin") {
    return forbidden("Only admins can change branding");
  }

  try {
    const url = await saveImageUpload(form.get("file"), kind);
    return json({ ok: true, url });
  } catch (error) {
    return badRequest(
      error instanceof UploadError ? error.message : "Could not save the image",
    );
  }
}

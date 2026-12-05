import { badRequest, json, notFound } from "@/lib/api";
import { apiAuth } from "@/lib/admin-api";
import {
  UploadError,
  deleteUpload,
  saveImageUpload,
} from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const form = await req.formData().catch(() => null);
  if (!form) return badRequest("Expected multipart form data");

  try {
    const url = await saveImageUpload(
      form.get("file"),
      String(form.get("kind") ?? "page"),
    );
    return json({ ok: true, url }, 201);
  } catch (error) {
    return badRequest(
      error instanceof UploadError ? error.message : "Could not save the image",
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const path = new URL(req.url).searchParams.get("path");
  if (!path) return badRequest("A file path such as pages/image.png is required");
  if (path.includes("..")) return badRequest("Invalid file path");

  try {
    if (!(await deleteUpload(path))) return notFound("File not found");
    return json({ ok: true, deleted: path });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not delete the file",
    );
  }
}

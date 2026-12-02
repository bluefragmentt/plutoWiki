import { forbidden, json, unauthorized } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { listTrash } from "@/lib/trash";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== "admin") {
    return forbidden("Only administrators can see deleted pages");
  }
  return json({ entries: await listTrash() });
}

import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { deleteUpload, readUpload } from "@/lib/uploads";
import { findUserById, updateUser } from "@/lib/users";

export const dynamic = "force-dynamic";

/** Change your own name or profile photo. */
export async function PUT(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await readJson<{
    name?: string;
    username?: string;
    avatar?: string;
  }>(req);
  if (!body) return badRequest("Expected a JSON body");

  const stored = await findUserById(user.id);
  if (!stored) return unauthorized();

  if (typeof body.avatar === "string" && body.avatar) {
    const relative = body.avatar.replace(/^\/media\//, "");
    if (!(await readUpload(relative))) {
      return badRequest("That photo is missing. Upload it again.");
    }
  }

  try {
    const updated = await updateUser(user.id, {
      username: body.username,
      name: body.name,
      avatar: body.avatar,
    });
    if (stored.avatar && stored.avatar !== updated.avatar) {
      await deleteUpload(stored.avatar.replace(/^\/media\//, "")).catch(() => {});
    }
    return json({ ok: true, user: updated });
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Could not save");
  }
}

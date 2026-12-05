import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  notFound,
  readJson,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { fileAtCommit } from "@/lib/history";
import { getPage, savePage } from "@/lib/pages";
import { normalizeSlug } from "@/lib/paths";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await readJson<{ slug?: string; sha?: string }>(req);
  if (!body || typeof body.slug !== "string" || typeof body.sha !== "string") {
    return badRequest("A page and a version are required");
  }

  const slug = normalizeSlug(body.slug);
  const page = await getPage(slug);
  if (!page) return notFound("Page not found");

  const content = await fileAtCommit(slug, body.sha);
  if (content === null) return notFound("That version is not available");

  try {
    await savePage(
      slug,
      { content },
      {
        actor: user.username ?? user.name,
        author: { id: user.id, name: user.name },
        message: `Restore ${slug} to ${body.sha.slice(0, 7)}`,
      },
    );
    return json({ ok: true });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not restore that version",
    );
  }
}

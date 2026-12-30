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
import { getPage, savePage } from "@/lib/pages";

export const dynamic = "force-dynamic";

/** Mark a page as a template, or unmark it with DELETE. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await readJson<{ slug?: unknown }>(req);
  if (!body || typeof body.slug !== "string" || !body.slug.trim()) {
    return badRequest("A page slug is required");
  }
  try {
    const page = await getPage(body.slug);
    if (!page) return notFound("Page not found");
    const saved = await savePage(
      page.slug,
      { content: page.content, template: true },
      {
        actor: user.username ?? user.name,
        author: { id: user.id, name: user.name },
      },
    );
    return json({ ok: true, page: saved });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not add the template",
    );
  }
}

export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const slug = new URL(req.url).searchParams.get("slug");
  if (!slug) return badRequest("A page slug is required");
  try {
    const page = await getPage(slug);
    if (!page) return notFound("Page not found");
    const saved = await savePage(
      page.slug,
      { content: page.content, template: false },
      {
        actor: user.username ?? user.name,
        author: { id: user.id, name: user.name },
      },
    );
    return json({ ok: true, page: saved });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not remove the template",
    );
  }
}

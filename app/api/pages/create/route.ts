import { createPage } from "@/lib/pages";
import {
  badRequest,
  forbidden,
  isSameOrigin,
  json,
  readJson,
  serverError,
  unauthorized,
} from "@/lib/api";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();

  const body = await readJson<{
    title?: string;
    parent?: string;
    content?: string;
    template?: string;
  }>(req);
  if (!body || typeof body.title !== "string" || !body.title.trim()) {
    return badRequest("A title is required");
  }
  try {
    const page = await createPage(
      {
        title: body.title,
        parent: body.parent,
        content: typeof body.content === "string" ? body.content : "",
        template: typeof body.template === "string" ? body.template : undefined,
      },
      {
        actor: user.username ?? user.name,
        author: { id: user.id, name: user.name },
      },
    );
    return json({ ok: true, slug: page.slug, page });
  } catch (error) {
    return serverError(error instanceof Error ? error.message : "Could not create page");
  }
}

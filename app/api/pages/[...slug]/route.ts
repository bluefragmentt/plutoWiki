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
import { getSettings } from "@/lib/config";
import { deletePath, getPage, savePage } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string[] }> };

async function viewAllowed(): Promise<boolean> {
  const settings = await getSettings();
  if (settings.access.publicAccess) return true;
  return (await getSessionUser()) !== null;
}

export async function GET(_req: Request, { params }: Params) {
  const { slug } = await params;
  if (!(await viewAllowed())) return unauthorized();
  const page = await getPage(slug.join("/"));
  if (!page) return notFound("Page not found");
  return json({ page, canEdit: (await getSessionUser()) !== null });
}

export async function PUT(req: Request, { params }: Params) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { slug } = await params;

  const body = await readJson<{
    content?: string;
    title?: string;
    pinned?: boolean;
    template?: boolean;
    tags?: string[] | string;
  }>(req);
  if (!body || typeof body.content !== "string") {
    return badRequest("Content is required");
  }
  if (body.content.length > 5_000_000) return badRequest("Page is too large");

  const existing = await getPage(slug.join("/"));
  if (!existing) return notFound("Page not found");

  try {
    const page = await savePage(
      slug.join("/"),
      {
        content: body.content,
        title: typeof body.title === "string" ? body.title : undefined,
        pinned: typeof body.pinned === "boolean" ? body.pinned : undefined,
        template:
          typeof body.template === "boolean" ? body.template : undefined,
        tags: body.tags,
      },
      {
        actor: user.username ?? user.name,
        author: { id: user.id, name: user.name },
      },
    );
    return json({ ok: true, page });
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Could not save");
  }
}

export async function DELETE(req: Request, { params }: Params) {
  if (!isSameOrigin(req)) return forbidden("Cross-origin request blocked");
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { slug } = await params;
  try {
    await deletePath(slug.join("/"), user.username ?? user.name);
    return json({ ok: true });
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Could not delete");
  }
}

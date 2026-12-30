import {
  badRequest,
  json,
  notFound,
  readJson,
} from "@/lib/api";
import { apiActor, apiAuth, apiAuthor } from "@/lib/admin-api";
import { deletePath, getPage, savePage } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string[] }> };

const MAX_CONTENT = 5_000_000;

export async function GET(req: Request, { params }: Params) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const { slug } = await params;
  const page = await getPage(slug.join("/"));
  if (!page) return notFound("Page not found");
  return json({ page });
}

export async function PUT(req: Request, { params }: Params) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const { slug } = await params;
  const target = slug.join("/");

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
  if (body.content.length > MAX_CONTENT) return badRequest("Page is too large");

  if (!(await getPage(target))) return notFound("Page not found");

  try {
    const page = await savePage(
      target,
      {
        content: body.content,
        title: typeof body.title === "string" ? body.title : undefined,
        pinned: typeof body.pinned === "boolean" ? body.pinned : undefined,
        template:
          typeof body.template === "boolean" ? body.template : undefined,
        tags: body.tags,
      },
      {
        actor: apiActor(auth.token),
        author: await apiAuthor(auth.token),
        message: `Edit ${target} via API`,
      },
    );
    return json({ ok: true, page });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not save the page",
    );
  }
}

export async function DELETE(req: Request, { params }: Params) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const { slug } = await params;
  try {
    await deletePath(slug.join("/"), apiActor(auth.token));
    return json({ ok: true, trashed: slug.join("/") });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not delete the page",
    );
  }
}

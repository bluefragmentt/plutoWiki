import { badRequest, json, readJson } from "@/lib/api";
import { apiActor, apiAuth, apiAuthor } from "@/lib/admin-api";
import {
  createPage,
  getHomePage,
  getTree,
  listPages,
  searchPages,
} from "@/lib/pages";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const query = new URL(req.url).searchParams.get("q");
  if (query) return json({ results: await searchPages(query) });

  const [pages, tree, home] = await Promise.all([
    listPages(),
    getTree(),
    getHomePage(),
  ]);
  return json({ pages, tree, home });
}

export async function POST(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const body = await readJson<{
    title?: string;
    parent?: string;
    slug?: string;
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
        parent: typeof body.parent === "string" ? body.parent : undefined,
        slug: typeof body.slug === "string" ? body.slug : undefined,
        content: typeof body.content === "string" ? body.content : "",
        template: typeof body.template === "string" ? body.template : undefined,
      },
      { actor: apiActor(auth.token), author: await apiAuthor(auth.token) },
    );
    return json({ ok: true, page }, 201);
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not create the page",
    );
  }
}

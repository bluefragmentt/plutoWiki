import { badRequest, json, notFound, readJson } from "@/lib/api";
import { apiActor, apiAuth, apiAuthor } from "@/lib/admin-api";
import { fileAtCommit, pageHistory } from "@/lib/history";
import { getPage, savePage } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string[] }> };

export async function GET(req: Request, { params }: Params) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const { slug } = await params;
  const target = slug.join("/");
  if (!(await getPage(target))) return notFound("Page not found");
  return json({ history: await pageHistory(target) });
}

export async function POST(req: Request, { params }: Params) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;

  const { slug } = await params;
  const target = slug.join("/");
  const body = await readJson<{ sha?: string }>(req);
  if (!body || typeof body.sha !== "string") {
    return badRequest("A revision sha is required");
  }
  if (!(await getPage(target))) return notFound("Page not found");

  const content = await fileAtCommit(target, body.sha);
  if (content === null) return notFound("That revision is not available");

  try {
    const page = await savePage(
      target,
      { content },
      {
        actor: apiActor(auth.token),
        author: await apiAuthor(auth.token),
        message: `Restore ${target} to ${body.sha.slice(0, 7)}`,
      },
    );
    return json({ ok: true, page });
  } catch (error) {
    return badRequest(
      error instanceof Error ? error.message : "Could not restore that revision",
    );
  }
}

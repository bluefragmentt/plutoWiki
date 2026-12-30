import { json } from "@/lib/api";
import { apiAuth } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

const ENDPOINTS: Record<string, string> = {
  "GET /api/admin": "This index",
  "GET /api/admin/pages": "List every page, plus the sidebar tree and home page",
  "GET /api/admin/pages?q=term": "Search page titles and contents",
  "POST /api/admin/pages": "Create a page (title, optional parent, slug, content)",
  "GET /api/admin/pages/{slug}": "Read a page and its Markdown",
  "PUT /api/admin/pages/{slug}": "Update content, title, tags, pinned or template flags",
  "DELETE /api/admin/pages/{slug}": "Move a page to Deleted pages",
  "GET /api/admin/folders": "List folders",
  "POST /api/admin/folders": "Create a folder (name, optional parent)",
  "DELETE /api/admin/folders?path={folder}":
    "Move a folder and everything in it to Deleted pages",
  "POST /api/admin/move": "Move or rename a page or folder (from, to)",
  "POST /api/admin/uploads": "Upload an image (multipart `file`, `kind`)",
  "DELETE /api/admin/uploads?path=pages/x.png": "Delete an uploaded image",
  "GET /api/admin/users": "List accounts",
  "POST /api/admin/users":
    "Create a local account (username, password, name, email, role)",
  "PATCH /api/admin/users/{id}": "Change a name, email, role or password",
  "DELETE /api/admin/users/{id}": "Delete an account",
  "GET /api/admin/settings": "Read settings, with the OIDC secret hidden",
  "PUT /api/admin/settings": "Update settings (any subset of the structure)",
  "GET /api/admin/trash": "List deleted pages and folders",
  "POST /api/admin/trash": "Restore a deleted item (id)",
  "DELETE /api/admin/trash": "Empty the trash permanently",
  "DELETE /api/admin/trash/{id}": "Delete one trashed item permanently",
  "GET /api/admin/history/{slug}": "List a page's revisions",
  "POST /api/admin/history/{slug}": "Restore a revision (sha)",
};

export async function GET(req: Request) {
  const auth = await apiAuth(req);
  if (!auth.ok) return auth.response;
  return json({
    name: "PlutoWiki admin API",
    version: 1,
    docs: "API.md",
    token: {
      name: auth.token.name,
      createdBy: auth.token.createdBy,
      lastUsedAt: auth.token.lastUsedAt,
    },
    endpoints: ENDPOINTS,
  });
}

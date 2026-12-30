# PlutoWiki admin API

Everything the web interface can do with pages, branches (folders on disk),
images, accounts, settings, the trash and page history is also available over
HTTP to a script or an agent that holds an **admin API token**.

This file is written for both audiences: humans who want to script the wiki, and
agents that need a precise, self-contained description of the API. If you are an
agent, read [Start here](#start-here) first; it is all you need to act safely.

- [Start here](#start-here)
- [Creating a token](#creating-a-token)
- [Authenticating](#authenticating)
- [Conventions](#conventions)
- [Errors](#errors)
- [Endpoints](#endpoints)
- [Recipes](#recipes)
- [Safety notes](#safety-notes)
- [Troubleshooting](#troubleshooting)

## Start here

An agent holding a token can work with these six calls alone:

1. `GET /api/admin` — the endpoint index. Cheap way to check a token works.
2. `GET /api/admin/pages` — every page, plus the sidebar tree and home page.
3. `GET /api/admin/pages/{slug}` — read one page and its Markdown.
4. `PUT /api/admin/pages/{slug}` — replace a page's Markdown.
5. `POST /api/admin/pages` — create a page, optionally at an exact slug.
6. `POST /api/admin/move` — rename or move a page or branch.

Rules that prevent most mistakes:

- Send `Authorization: Bearer pluto_…` on **every** request. A browser session
  never authorises this API.
- Slugs are paths without `.md`: `runbook`, `ops/deploy`, `ops/deploy/linux`.
  Branch names use `/`, not a separate endpoint path.
- `PUT` on a page replaces its content wholesale. Read first, change, write
  back; there is no patch or append operation.
- Deleting a page moves it to the trash. Restoring is a separate call;
  emptying the trash is permanent.
- The token acts as an administrator. There is no read-only token and no
  per-page permission. Treat the token like a root password.

## Creating a token

Only an admin can create tokens, and only from the web interface:

1. Sign in and open **Settings → API tokens**.
2. Name the token after what will use it, for example `Backup script` or
   `Notes agent`.
3. Press **Create token** and copy the value. **It is shown once.**
4. Revoke it from the same screen when the script stops using it.

What is stored, and where:

- Tokens live in `<DATA_DIR>/config/api-tokens.json`, mode `0600`.
- Only a SHA-256 hash, the name, a fragment like `pluto_AbCdEf…9xYz`, the
  creator and the last-used time are stored. The token itself cannot be
  recovered from the file.
- `lastUsedAt` is refreshed at most once a minute, so a script that polls every
  second does not rewrite the file constantly.
- Up to 25 tokens can exist at once.
- The API cannot create or revoke tokens: that needs an admin browser session,
  so a leaked token cannot mint more tokens.

## Authenticating

```bash
export PLUTO_TOKEN="pluto_…"            # never commit this
export PLUTO_URL="http://localhost:3000"

curl -sS "$PLUTO_URL/api/admin" -H "authorization: Bearer $PLUTO_TOKEN"
```

- The header is `Authorization: Bearer <token>`; the scheme is case-insensitive.
- A missing header returns `401` with `www-authenticate: Bearer` and
  `{"error":"A bearer API token is required. Send Authorization: Bearer <token>."}`.
- A wrong or revoked token returns `401` with
  `{"error":"That API token is invalid or has been revoked."}`.
- Cookie sessions are ignored. Sending a signed-in browser session without a
  token still returns `401`, and a cross-site request with a stolen cookie
  gains nothing.
- Tokens are compared in constant time against every stored hash, so a wrong
  token is never "found faster".
- Never put a token in a URL, a commit, a screenshot or a log line.

## Conventions

| Item | Rule |
| --- | --- |
| Base URL | `http(s)://<host>:3000`, `/api/admin/…` |
| Bodies | JSON unless the endpoint says multipart |
| Responses | JSON; `cache-control: no-store` on everything |
| Content type | `application/json` for JSON bodies (not enforced, but expected) |
| Page size | Markdown up to 5,000,000 characters |
| Newlines | One trailing newline is added to saved Markdown |
| Image size | 8 MB; `png`, `jpg`, `gif`, `webp`, `svg`, `avif`, `ico`. Avatars: `png`, `jpg`, `gif`, `webp`, `avif` only |
| Success shape | `{"ok":true, …}` plus the affected object |
| Slug | No `.md`, `/` for branches, no `.` or `..` segments |
| Tags | Either `["guides"]` or `"guides, ops"` |

A page object looks like this, in list, read and write responses:

```json
{
  "slug": "ops/deploy",
  "title": "Deploying",
  "pinned": false,
  "template": false,
  "author": "Jack",
  "authorId": "5f0c2a3e-8f5a-4c2b-9d33-2f6a1f7c9b0e",
  "tags": ["ops"],
  "created": "2026-01-01T09:00:00.000Z",
  "updated": "2026-01-02T11:30:00.000Z",
  "size": 2140,
  "content": "# Deploying\n\n…",
  "frontmatter": { "title": "Deploying", "pinned": false }
}
```

`author` is a readable display name and `authorId` is the UUID of the account
that created the page; the id is what pages are attributed by, so it survives a
username change. Pages written before ids were recorded match by name and gain
an `authorId` on their next save.

`pageHistory`, `search` and `trash` responses use their own small shapes,
documented below.

## Errors

Every failure is JSON with an `error` string:

```json
{ "error": "Page not found" }
```

| Status | Meaning |
| --- | --- |
| `400` | The request is invalid: missing field, bad slug, name taken, last admin |
| `401` | No token, or the token is wrong or revoked |
| `403` | Not used by this API |
| `404` | The page, revision, upload or trashed item does not exist |
| `405` | Wrong method for that path |
| `500` | An unexpected failure; the message says what failed |

Read the `error` text instead of matching status codes alone: `400` covers both
"fix your body" and "that name is taken".

## Endpoints

Every endpoint needs the bearer token. The index also lists them so an agent can
discover the API at runtime.

### Index

`GET /api/admin`

```json
{
  "name": "PlutoWiki admin API",
  "version": 1,
  "docs": "API.md",
  "token": { "name": "Notes agent", "createdBy": "jack", "lastUsedAt": "2026-01-02T11:31:00.000Z" },
  "endpoints": { "GET /api/admin/pages": "List every page, plus the sidebar tree and home page" }
}
```

### Pages

**List pages** — `GET /api/admin/pages`

```json
{
  "pages": [{ "slug": "home", "title": "Home", "pinned": true, "template": false, "tags": [], "created": "…", "updated": "…", "size": 812 }],
  "tree": [{ "type": "branch", "name": "ops", "path": "ops", "children": [] }],
  "home": { "slug": "home", "title": "Home", "pinned": true, "template": false, "tags": [], "created": "…", "updated": "…", "size": 812 }
}
```

`home` is `null` when no page is pinned.

**Search** — `GET /api/admin/pages?q=deploy`

```json
{
  "results": [
    { "slug": "ops/deploy", "title": "Deploying", "snippet": "…systemctl restart pluto-wiki…", "updated": "2026-01-02T11:30:00.000Z" }
  ]
}
```

Up to 25 hits; `snippet` is empty when only the title matched.

**Create** — `POST /api/admin/pages`

| Field | Required | Meaning |
| --- | --- | --- |
| `title` | yes | Page title, up to 200 characters |
| `slug` | no | Exact path; derived from the title when omitted |
| `parent` | no | Branch to create it in when `slug` is omitted |
| `content` | no | Markdown body, empty by default |
| `template` | no | Slug of a template page; copies its content and tags |

```bash
curl -sS -X POST "$PLUTO_URL/api/admin/pages" \
  -H "authorization: Bearer $PLUTO_TOKEN" \
  -H "content-type: application/json" \
  -d '{"title":"Runbook","slug":"ops/runbook","content":"# Runbook\n\nSteps go here.\n"}'
```

`201` with `{"ok":true,"page":{…}}`. A title that already exists does not
overwrite anything: without `slug` a numbered slug such as `runbook-2` is chosen.
With an explicit `slug` that already exists, the call fails with `400`; use
`PUT` to change an existing page.

**Read** — `GET /api/admin/pages/{slug}`

`{"page":{…}}`, or `404`.

**Update** — `PUT /api/admin/pages/{slug}`

| Field | Required | Meaning |
| --- | --- | --- |
| `content` | yes | The complete new Markdown body |
| `title` | no | New title; kept when omitted |
| `tags` | no | New tags; kept when omitted |
| `pinned` | no | `true` makes it the home page; kept when omitted |
| `template` | no | `true` marks it as a template (and clears `pinned`); the home page cannot be a template |

```bash
curl -sS -X PUT "$PLUTO_URL/api/admin/pages/ops/runbook" \
  -H "authorization: Bearer $PLUTO_TOKEN" \
  -H "content-type: application/json" \
  -d "$(jq -n --arg c "$(cat runbook.md)" '{content:$c}')"
```

The body is replaced, not merged. Frontmatter `created` is preserved and
`updated` is set to now. A single trailing newline is stored with the Markdown,
so read the body back rather than expecting it byte for byte. Pinning a page unpins every other page and stores it as
the site home page. Marking a page as a template stores `template: true` and
clears `pinned`; new pages created with `template` copy its content and tags.

**Delete** — `DELETE /api/admin/pages/{slug}`

```json
{ "ok": true, "trashed": "ops/runbook" }
```

The page moves to the trash with a recorded "deleted by" of `API: <token name>`.
Restore it, or remove it for good, with the [trash](#trash) endpoints.

### Branches

The web interface calls folders **branches**, and so does this document. The
endpoints keep the `/folders` name so existing scripts keep working.

**List** — `GET /api/admin/folders` → `{"folders":["ops","ops/linux"]}`
**Create** — `POST /api/admin/folders` with `{"name":"ops","parent":"team"}` →
`201` `{"ok":true,"path":"team/ops"}`. Creating an existing branch succeeds and
changes nothing.
**Delete** — `DELETE /api/admin/folders?path=ops` → `{"ok":true,"trashed":"ops"}`.
The branch and everything inside it move to the trash, where a restore merges
back any file that is not already in place.

A branch page's description is stored in `pages/<branch>/.branch.json`, so it
moves and deletes with the branch. It is edited from the branch page in the web
interface, not by this API (the dot-file is hidden from page listings).

### Move and rename

`POST /api/admin/move` with `{"from":"ops/runbook","to":"handbook/runbook"}` →
`{"ok":true,"path":"handbook/runbook"}`.

Both pages and branches move. If `to` names an existing branch, the item moves
inside it. Moving a branch into itself fails with `400`, and an occupied
destination fails with `400`; nothing is overwritten. Rename a page by moving it
within its branch (`ops/runbook` → `ops/on-call`).

### Uploads

**Upload** — `POST /api/admin/uploads`, multipart with a `file` part and an
optional `kind` (`page`, the default, `branding` or `avatar`) → `201`
`{"ok":true,"url":"/media/pages/1735900000000-screenshot.png"}`.
Only images up to 8 MB are accepted. Reference the returned URL from Markdown
as `/media/pages/…`. Avatars are center-cropped to a 256×256 square and stored
as WebP under `/media/avatars/…`; SVG is rejected for them.

```bash
curl -sS -X POST "$PLUTO_URL/api/admin/uploads" \
  -H "authorization: Bearer $PLUTO_TOKEN" \
  -F "file=@screenshot.png" -F "kind=page"
```

**Delete** — `DELETE /api/admin/uploads?path=pages/1735900000000-screenshot.png`
→ `{"ok":true,"deleted":"pages/…"}` or `404`. Nothing scans page bodies, so a
deleted image stays referenced (broken) wherever it was used.

### Users

**List** — `GET /api/admin/users` → `{"users":[…]}` with safe fields only:
`id`, `username`, `name`, `avatar`, `email`, `role`, `provider`, `createdAt`,
`lastLoginAt`. `avatar` is a `/media/avatars/…` URL or `""`. Password hashes
are never returned.

**Create** — `POST /api/admin/users`

| Field | Required | Meaning |
| --- | --- | --- |
| `username` | yes | 3–32 characters: letters, numbers, `.`, `_`, `-` |
| `password` | yes | At least 8 characters |
| `name` | no | Display name; defaults to the username |
| `email` | no | Used by OIDC matching and nothing else |
| `role` | no | `admin` or `user`; `user` by default |

`201` `{"ok":true,"user":{…}}`. Usernames are case-insensitive and unique.

**Update** — `PATCH /api/admin/users/{id}` with any of `username`, `name`,
`email`, `role`, `password`. Omitted fields are kept. Setting `email` to `null`
clears it. A username must be 3–32 characters (letters, numbers, `.`, `_`, `-`)
and not already taken; SSO accounts take theirs from the provider and cannot be
renamed here. Renaming never changes a user's `id`.
Changing the password for an SSO account fails with `400`, since those accounts
have no password.

**Delete** — `DELETE /api/admin/users/{id}` → `{"ok":true}`. Deleting the last
admin, or demoting the last admin with `PATCH`, fails with
`{"error":"You cannot remove the last admin"}`.

### Settings

**Read** — `GET /api/admin/settings` → `{"settings":{…}}`. The OIDC client
secret is never returned: `clientSecret` is `""` and `hasClientSecret` says
whether one is stored.

**Update** — `PUT /api/admin/settings` with any subset of the structure:

```json
{
  "site":   { "name": "Team wiki", "description": "", "header": "", "icon": "", "logo": "", "homePage": "home", "footer": "" },
  "theme":  { "sidebarBg": "#000000", "sidebarText": "#a9a9b4", "topbarBg": "#000000", "topbarText": "#f2f2f5", "contentBg": "#1c1c1f", "contentText": "#e6e6ea", "editorBg": "#242428", "accent": "#4c8dff", "link": "#7ea8ff", "loginBg": "", "loginOverlay": 65 },
  "access": { "publicAccess": false, "allowSignup": false },
  "oidc":   { "enabled": false, "name": "Single sign-on", "issuer": "", "clientId": "", "clientSecret": "", "scopes": "openid profile email" }
}
```

`site.header` is the wide image at the top of the sidebar, `site.icon` the square
mark in the sidebar that doubles as the browser favicon, and `site.logo` the
image used everywhere else (login, setup), falling back to the icon.
`theme.accent` colours buttons and highlights; `theme.link` colours links.

Merged field by field into what is stored:

- An empty `oidc.clientSecret` keeps the stored secret; send a value to replace
  it. `clientSecret` is never echoed back, so a read-modify-write cycle cannot
  leak it.
- Invalid colours and URLs fall back to the stored values.
- Setting `site.homePage` to a slug pins that page. Setting it to `""` means the
  automatic choice.
- `access.publicAccess: true` makes pages readable without signing in; editing
  still requires an account.

### Trash

**List** — `GET /api/admin/trash`

```json
{
  "entries": [
    { "id": "2026-01-02T11-30-00-000Z__ops%2Frunbook", "slug": "ops/runbook", "kind": "page", "deletedAt": "2026-01-02T11:30:00.000Z", "deletedBy": "API: Notes agent" }
  ]
}
```

`kind` is `page` or `folder`. Ids are opaque: pass one back exactly as given.

**Restore** — `POST /api/admin/trash` with `{"id":"…"}` →
`{"ok":true,"restored":1,"skipped":0,"slug":"ops/runbook"}`. Restoring a page
onto an existing page fails; restoring a folder merges it and reports how many
files were kept (`skipped`).

**Empty** — `DELETE /api/admin/trash` → `{"ok":true}`. **Permanent.**

**Purge one** — `DELETE /api/admin/trash/{id}` → `{"ok":true,"purged":"ops/runbook"}`.
**Permanent.**

### History

**List** — `GET /api/admin/history/{slug}`

```json
{
  "history": [
    { "sha": "3f2a1c9…", "date": "2026-01-02T11:30:00.000Z", "author": "API: Notes agent", "message": "Edit ops/runbook via API" }
  ]
}
```

The 20 most recent revisions. History needs `git` on the host; without it the
list is empty rather than an error.

**Restore** — `POST /api/admin/history/{slug}` with `{"sha":"3f2a1c9…"}` →
`{"ok":true,"page":{…}}`. The revision's content becomes the new content and
the restore is committed as a new revision, so nothing is lost.

## Recipes

**Create a page at an exact path**

```bash
curl -sS -X POST "$PLUTO_URL/api/admin/pages" \
  -H "authorization: Bearer $PLUTO_TOKEN" \
  -H "content-type: application/json" \
  -d '{"title":"On-call","slug":"ops/on-call","content":"# On-call\n"}'
```

**Append to a page** (read, change, write back)

```bash
slug="ops/on-call"
body="$(curl -sS "$PLUTO_URL/api/admin/pages/$slug" -H "authorization: Bearer $PLUTO_TOKEN" | jq -r .page.content)"
curl -sS -X PUT "$PLUTO_URL/api/admin/pages/$slug" \
  -H "authorization: Bearer $PLUTO_TOKEN" \
  -H "content-type: application/json" \
  -d "$(jq -n --arg c "$body
New line appended." '{content:$c}')"
```

Two agents writing the same page at once can lose one write: the last `PUT`
wins. Read immediately before writing, and keep concurrent writers away from the
same slug.

**Make a page the home page**

```bash
curl -sS -X PUT "$PLUTO_URL/api/admin/pages/home" \
  -H "authorization: Bearer $PLUTO_TOKEN" \
  -H "content-type: application/json" \
  -d '{"content":"# Welcome\n","pinned":true}'
```

**Bulk import a folder of Markdown files**

```bash
find notes -name '*.md' | while read -r file; do
  rel="${file#notes/}"; rel="${rel%.md}"
  jq -n --arg t "$(basename "$rel")" --arg s "imported/$rel" \
        --arg c "$(cat "$file")" '{title:$t, slug:$s, content:$c}' |
    curl -sS -X POST "$PLUTO_URL/api/admin/pages" \
      -H "authorization: Bearer $PLUTO_TOKEN" \
      -H "content-type: application/json" -d @-
done
```

**Delete a page, then change your mind**

```bash
curl -sS -X DELETE "$PLUTO_URL/api/admin/pages/old/notes" -H "authorization: Bearer $PLUTO_TOKEN"
id="$(curl -sS "$PLUTO_URL/api/admin/trash" -H "authorization: Bearer $PLUTO_TOKEN" \
  | jq -r '.entries[] | select(.slug=="old/notes") | .id')"
curl -sS -X POST "$PLUTO_URL/api/admin/trash" -H "authorization: Bearer $PLUTO_TOKEN" \
  -H "content-type: application/json" -d "{\"id\":\"$id\"}"
```

**Create an account and make it an admin**

```bash
curl -sS -X POST "$PLUTO_URL/api/admin/users" -H "authorization: Bearer $PLUTO_TOKEN" \
  -H "content-type: application/json" \
  -d '{"username":"sam","password":"a-long-password","name":"Sam","role":"admin"}'
```

**Rotate a token**

Create the replacement in **Settings → API tokens**, move the script to it, then
revoke the old one. Revocation takes effect on the next request; nothing is
cached server-side.

## Safety notes

- A token is an admin. It can delete pages, empty the trash, delete accounts and
  change settings. Create a token per script, never share one, and revoke it when
  the script is gone.
- Deleting a page or branch is reversible through the trash. Emptying the trash
  and purging an item are not.
- The last admin account cannot be deleted or demoted, so the wiki cannot lock
  itself out of administration.
- Nothing can be undeleted from page history, but a restore always adds a new
  revision instead of rewriting the old ones.
- `PUT /api/admin/settings` can turn off `access.publicAccess` and change OIDC
  details, which can sign everyone out or lock out SSO until it is fixed. Test
  behind a reachable URL with a second admin account available.
- Over the internet, serve the wiki behind HTTPS: a token in a header is visible
  to anything that can read plain HTTP.
- The API writes to the same files as the web interface. External edits on disk
  (an editor, a sync tool) are picked up by the sidebar watcher, so both can be
  used at once, but not on the same page at the same moment.

## Troubleshooting

**`401` with a token that just worked.** The token was revoked, or the header is
missing the `Bearer ` prefix, or a proxy stripped `Authorization`.

**`401` even though the browser is signed in.** Expected: the admin API ignores
cookies by design. Create a token.

**`400` "Invalid page name" or "Invalid folder".** The slug contains `.` or `..`,
is empty, or uses `\`. Use `/` between segments and no `.md` extension.

**`400` "Destination already exists".** Something already uses the target path.
Move it away or choose another name; nothing is overwritten.

**`404` on a page that exists.** The path is case-sensitive on Linux; check the
slug from `GET /api/admin/pages`.

**`400` "You cannot remove the last admin".** Create or promote another admin
first.

**Uploads return `400 Unsupported image type`.** Only the image types listed in
[Conventions](#conventions) are accepted; convert the file or upload it through
the editor, which applies the same rules. Avatars also reject SVG and files that
cannot be read as raster images.

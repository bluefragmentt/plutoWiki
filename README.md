# PlutoWiki

A lightweight, self-hosted documentation wiki. Every page is a plain Markdown
file on disk, so your knowledge base is portable by default: back it up with
`cp -a data`, restore it by copying it back.

![Self-hosted markdown](https://img.shields.io/badge/self--hosted-markdown-4c8dff?style=for-the-badge&logo=markdown)

## Features

- **Flat-file storage** — pages live in `data/pages/` as standard `.md` files
  with YAML frontmatter (`title`, `pinned`, `tags`, `created`, `updated`).
  Folders on disk are folders in the sidebar.
- **WYSIWYG and Markdown editing** — switch between a rich text editor
  (Tiptap, serialising straight to Markdown) and a Markdown source editor
  (CodeMirror 6) with one click or `Ctrl/Cmd + E`.
- **Full Markdown rendering** — GitHub Flavored Markdown, tables, task lists,
  raw HTML (sanitised before it reaches the page) and inline images, so
  shields.io badges render everywhere.
- **Persistent file tree sidebar** — search at the top, the pinned home page
  under it, a collapsible tree with drag and drop, and your five most recently
  viewed pages at the bottom.
- **Page history** — every save is committed to a git repository inside
  `data/pages/.git`. **History** on a page lists its changes, shows the diff
  for each one, and restores an older version.
- **Trash** — deleting a page or folder moves it aside instead of erasing it.
  Anyone signed in restores items from **Deleted pages**; administrators can
  also purge one item or empty the trash.
- **Wiki links** — `[[Page title]]` links between pages, “Linked from”
  backlinks, and links to pages that do not exist yet open the editor and
  create them.
- **Authentication** — local username/password accounts by default, with an
  optional generic OIDC provider (Authentik, Keycloak, Authelia…) enabled from
  Settings.
- **Private by default** — public access is off on new installs, so every route
  requires a login. Turn it on in Settings to publish read-only pages.
- **Deep customisation** — site name, header or logo, favicon, footer, all theme
  colours, login background and home page are editable from the web interface.
  Settings open as a full-page control panel with an icon grid, not the wiki
  sidebar.
- **No external services** — no database server, no cache, no object storage.
  One Node process and one `data` directory.

## Quick start with Docker

```bash
docker compose up -d --build
```

Then open <http://localhost:3000>. A first-run setup wizard asks for the
administrator account and your branding, then signs you in.

Everything the wiki owns lives under `./data`:

```
data/
├── pages/            # your Markdown pages (nested folders allowed)
│   └── .git/         # page history, one commit per change
├── trash/            # deleted pages and folders, restorable
├── uploads/
│   ├── branding/     # logo, favicon, login background
│   └── pages/        # images uploaded from the editor
├── config/
│   ├── settings.json
│   └── secret        # generated session secret (unless AUTH_SECRET is set)
└── users.json
```

### Running on Proxmox (LXC)

Create a Debian or Alpine LXC, install Docker (or Docker + Compose), copy this
folder in, and run `docker compose up -d --build`. The container exposes port
3000 and stores all state in the mounted `./data` directory. No database or
object storage is needed; local accounts work fully offline, while OIDC sign-in
needs network access to your identity provider.

The container starts as root only to create and fix ownership of the mounted
data directory, then runs the server as an unprivileged user (`nextjs`, UID
1001). If you would rather not start as root, set `user: "1001:1001"` in
`docker-compose.yml` and make sure `./data` is writable by that UID.

### Deploying behind HTTPS

Run the container behind a TLS-terminating proxy (Caddy, Traefik, nginx) and set
both variables in `docker-compose.yml`:

```yaml
environment:
  AUTH_URL: https://wiki.example.com
  AUTH_SECRET: <a long random string>
```

`AUTH_URL` must match the public origin exactly, or OIDC callbacks and secure
cookies will point at the wrong host. If the proxy rewrites `Host`, forward the
original with `X-Forwarded-Host` so cross-origin checks keep working.

## Local development

```bash
npm install
npm run dev
```

The app runs at <http://localhost:3000> and writes to `./data` in the project
directory. `npm run build` produces the standalone server used by the Docker
image.

## Signing in

On first boot every route redirects to `/setup`, which creates the administrator
and lets you set the site name, header/logo and accent colour. Once setup is
complete you are signed in and the normal login page takes over.

New installs have OIDC switched off, use local accounts, and leave local
sign-ups **off**; the first-run wizard has a checkbox to allow them. Manage
further accounts in **Settings → Users**.

To protect a fresh install that is already reachable from the internet, set a
`SETUP_TOKEN` environment variable before the first start. The wizard then asks
for it, so nobody else can claim the administrator account. Remove the variable
after setup; leaving it set does not affect normal sign-in.

Sessions are JWT cookies signed with a secret stored in `data/config/secret`.
Set `AUTH_SECRET` to manage it yourself, for example when running multiple
replicas.

## OIDC with Authentik

1. In Authentik, create an **OAuth2/OpenID Provider** and an application.
2. Set the redirect URI to
   `https://wiki.example.com/api/auth/callback/oidc`.
3. Copy the client ID and client secret.
4. In the wiki, open **Settings → Single sign-on**:
   - enable OIDC
   - issuer: `https://authentik.example.com/application/o/<app-slug>/`
   - paste the client ID and secret
5. Save, sign out, and use **Continue with …** on the login page.

The issuer must be reachable from the wiki container. Metadata is discovered
from `<issuer>/.well-known/openid-configuration`. Set `AUTH_URL` to the public
origin so callbacks and cookies use the right scheme and host.

## Using the wiki

- **Create** pages and folders from the buttons at the bottom of the sidebar.
- **Move** a page or folder by dragging it onto a folder (or onto a page to put
  it alongside). Dragging to empty space in the tree moves it to the root.
- **Rename** or **delete** from the `⋯` menu on any row. Delete moves the
  item to the trash; anyone signed in can restore it from **Deleted pages** in
  the account menu. Restoring a folder brings back the files that are missing
  and leaves files that already exist untouched.
- **History** on a page lists every saved change with its diff, and restores
  any earlier version.
- **Home page** is any regular page with *Pin as home page* checked in the
  editor. It sits bold at the top of the sidebar, and each user can turn off
  “Open home page on start” in the account menu.
- **Branding**: a *header* image is a wide graphic that replaces both the square
  logo and the site name in the sidebar; a *logo* image only replaces the square
  mark. Set one or the other.
- **Search** filters titles and page contents.

Editor shortcuts: `Ctrl/Cmd + S` saves, `Ctrl/Cmd + E` switches between rich
text and Markdown source.

Markdown links to other files use relative paths and are rewritten, and
`[[Double bracket]]` links resolve by title. A wiki link to a page that does
not exist yet is shown differently and opens the editor when clicked, creating
the page at that name:

```md
[Editor setup](../getting-started/editor.md)

See also [[Runbook]] and [[Getting started/Editor]].
```

Callouts use the GitHub and Obsidian blockquote syntax, with an optional title
and a `+` or `-` after the marker to open or fold the callout:

```md
> [!NOTE]
> Something worth knowing.

> [!WARNING] Custom title
> Careful here.

> [!TIP]-
> Hidden until the reader opens it.
```

Supported types: `note`, `info`, `todo`, `tip`, `hint`, `success`, `important`,
`abstract`, `example`, `question`, `warning`, `caution`, `danger`, `failure`,
`error`, `bug` and `quote`.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATA_DIR` | `./data` | Root for pages, uploads, users and settings |
| `AUTH_URL` | inferred | Public origin, used for OIDC callbacks |
| `AUTH_SECRET` | generated | Session signing secret |
| `SETUP_TOKEN` | unset | Optional secret required to complete first-run setup |
| `PORT` | `3000` | Port for the standalone server |

Everything else — branding, colours, public access, sign-ups, OIDC, the home
page — lives in **Settings** (a standalone control panel) and is stored in
`data/config/settings.json`.

## Backups

```bash
tar czf wiki-backup.tar.gz data
```

Restore with `tar xzf wiki-backup.tar.gz` into the same place and restart the
container. The archive includes `data/pages/.git`, so page history travels with
the pages, and `git -C data/pages log` works on any machine with git.

Page history needs the `git` binary. The Docker image installs it; when running
from source, install git or edits are still saved but no history is kept. Pages are ordinary Markdown, so they also open in Obsidian, VS Code
or any other editor.

## Notes

- Uploaded images are served from `/media/...`. Branding images are public so
  the login page can show them; page images honour the wiki's access rules.
- Editing always requires a signed-in account, even when public access is on.
- The sidebar file tree is read from disk on each request and kept in memory
  with mtime validation plus a filesystem watcher, so editing files directly on
  the host shows up without a restart.

# PlutoWiki

**A lightweight, self-hosted wiki where every page is a Markdown file on disk.**

No database, no object storage, no proprietary export. Pages live in
`data/pages` as ordinary `.md` files with YAML frontmatter, so your knowledge
base is always yours: back it up with `cp -a data`, open it in Obsidian or VS
Code, and read it with nothing but a text editor if the wiki ever goes away.

PlutoWiki adds the parts a wiki needs on top: a persistent file tree with drag
and drop, a WYSIWYG editor that speaks Markdown, git-backed page history with
diffs and restore, a restorable trash, wiki links, search, local accounts and
optional single sign-on.

![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-5FA04E?logo=nodedotjs&logoColor=white)
![Docker ready](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
![Markdown storage](https://img.shields.io/badge/storage-Markdown-4C8DFF?logo=markdown&logoColor=white)
![MIT license](https://img.shields.io/badge/license-MIT-3DA639?logo=opensourceinitiative&logoColor=white)

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Where everything lives](#where-everything-lives)
- [Configuration](#configuration)
- [Signing in](#signing-in)
- [OIDC with Authentik](#oidc-with-authentik)
- [Using the wiki](#using-the-wiki)
- [Backups](#backups)
- [Deployment](#deployment)
- [Local development](#local-development)
- [Troubleshooting](#troubleshooting)
- [Notes](#notes)
- [License](#license)

## Features

**Writing**

- **WYSIWYG and Markdown editing** — switch between a rich text editor
  (Tiptap, serialising straight to Markdown) and a Markdown source editor
  (CodeMirror 6) with one click or `Ctrl/Cmd + E`.
- **Full Markdown rendering** — GitHub Flavored Markdown, tables, task lists,
  raw HTML (sanitised before it reaches the page) and inline images, so
  shields.io badges render everywhere.
- **Callouts** — GitHub/Obsidian blockquote syntax, with an optional title and
  fold markers. The editor has toolbar buttons for them too.
- **Images** — upload from the editor; files are stored under
  `data/uploads/pages` and served from `/media/...`.

**Organising**

- **Persistent file tree sidebar** — search at the top, the pinned home page
  under it, a collapsible tree with drag and drop, and your five most recently
  viewed pages at the bottom.
- **Wiki links** — `[[Page title]]` links between pages, “Linked from”
  backlinks, and links to pages that do not exist yet open the editor and
  create them.
- **Recent changes** — `/recent` lists the 100 most recently updated pages.
- **Search** — filters titles and page contents as you type.

**Safety**

- **Page history** — every save is committed to a git repository inside
  `data/pages/.git`. **History** on a page lists its changes, shows the diff
  for each one, and restores an older version.
- **Trash** — deleting a page or folder moves it aside instead of erasing it.
  Anyone signed in restores items from **Deleted pages**; administrators can
  also purge one item or empty the trash. Restoring a folder keeps files that
  already exist.
- **No external services** — no database server, no cache, no object storage.
  One Node process and one `data` directory.

**Access and hosting**

- **Authentication** — local username/password accounts by default, with an
  optional generic OIDC provider (Authentik, Keycloak, Authelia…) enabled from
  Settings.
- **Private by default** — public access is off on new installs, so every route
  requires a login. Turn it on in Settings to publish read-only pages.
- **Deep customisation** — site name, header or logo, favicon, footer, all theme
  colours, login background and home page are editable from the web interface.
  Settings open as a full-page control panel with an icon grid, not the wiki
  sidebar.
- **Small footprint** — a standalone Next.js server in a single Docker image,
  with a `/api/health` endpoint for uptime checks.

## Quick start

You need Docker (with Compose) or Node.js 20+.

```bash
git clone git@github.com:bluefragmentt/plutoWiki.git
cd plutoWiki
docker compose up -d --build
```

Open <http://localhost:3000>. The first-run wizard creates the administrator
account and asks for the site name, branding and colours, then signs you in.
The wiki starts with a few example pages explaining the editor and
configuration; delete them whenever you like.

To build the image yourself without Compose:

```bash
docker build -t pluto-wiki .
docker run -d --name pluto-wiki -p 3000:3000 -v "$PWD/data:/data" pluto-wiki
```

## Where everything lives

Everything the wiki owns is under `./data`:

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

Pages use standard frontmatter:

```yaml
---
title: Creating pages
pinned: false
tags: [guides, editing]
created: 2026-01-01T09:00:00.000Z
updated: 2026-01-02T11:30:00.000Z
---
```

`pinned: true` puts a page at the top of the sidebar as the home page. Only one
page is pinned at a time.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATA_DIR` | `./data` | Root for pages, uploads, users and settings |
| `AUTH_URL` | inferred | Public origin, used for OIDC callbacks |
| `AUTH_SECRET` | generated | Session signing secret |
| `SETUP_TOKEN` | unset | Optional secret required to complete first-run setup |
| `PORT` | `3000` | Port for the standalone server |

Copy [`.env.example`](.env.example) to `.env` and fill in what you need.
Everything else — branding, colours, public access, sign-ups, OIDC, the home
page — lives in **Settings** (a standalone control panel) and is stored in
`data/config/settings.json`.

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
origin so callbacks and cookies use the right scheme and host. Any generic
OpenID Connect provider works the same way.

## Using the wiki

- **Create** pages and folders from the buttons at the bottom of the sidebar.
- **Move** a page or folder by dragging it onto a folder (or onto a page to put
  it alongside). Dragging to empty space in the tree moves it to the root.
- **Rename** or **delete** from the `⋯` menu on any row. Delete moves the
  item to the trash; anyone signed in can restore it from **Deleted pages** in
  the account menu.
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

## Backups

```bash
tar czf wiki-backup.tar.gz data
```

Restore with `tar xzf wiki-backup.tar.gz` into the same place and restart the
container. The archive includes `data/pages/.git`, so page history travels with
the pages, and `git -C data/pages log` works on any machine with git.

Page history needs the `git` binary. The Docker image installs it; when running
from source, install git or edits are still saved but no history is kept. The
History page explains when history is unavailable or a change could not be
recorded.

Pages are ordinary Markdown, so they also open in Obsidian, VS Code or any
other editor. Editing files directly on the host is fine: the sidebar is read
from disk with mtime validation and a filesystem watcher, so new and changed
files appear without a restart.

## Deployment

### Behind HTTPS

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

Only expose the port through the proxy; the app itself serves plain HTTP.

### Proxmox (LXC)

Create a Debian or Alpine LXC, install Docker (or Docker + Compose), copy this
folder in, and run `docker compose up -d --build`. The container exposes port
3000 and stores all state in the mounted `./data` directory. No database or
object storage is needed; local accounts work fully offline, while OIDC sign-in
needs network access to your identity provider.

The container starts as root only to create and fix ownership of the mounted
data directory, then runs the server as an unprivileged user (`nextjs`, UID
1001). If you would rather not start as root, set `user: "1001:1001"` in
`docker-compose.yml` and make sure `./data` is writable by that UID.

### Health checks

`GET /api/health` returns `200` when the data directory is ready and the app can
serve pages. Both `docker-compose.yml` and the image define a health check
against it, so it works with Watchtower, Uptime Kuma and similar tools without
extra configuration.

## Local development

```bash
npm install
npm run dev
```

The app runs at <http://localhost:3000> and writes to `./data` in the project
directory. `npm run build` produces the standalone server used by the Docker
image; `npm run typecheck` runs TypeScript without emitting.

Install `git` locally if you want page history during development. Data,
`.next` and `node_modules` are git-ignored, so a development instance never
commits notes or secrets.

## Troubleshooting

**History says it is unavailable, or a change was not recorded.** The server
cannot run git or the repository is damaged. History is optional: saves still
work. Install `git` (present in the Docker image), make sure `data/pages` is
writable, then retry the save. The History page shows the last error it hit.

**OIDC redirects back to the login page.** `AUTH_URL` does not match the public
origin, or the provider's redirect URI is not
`https://your-host/api/auth/callback/oidc`.

**Signing in works but cookies are dropped.** Serving over HTTPS without
`AUTH_URL` set can make the browser reject the secure session cookie. Set it to
the exact public origin.

**Changes made on disk do not appear.** The watcher may have missed an event
(some network filesystems do not emit them); reload after a moment, or restart
the container. Pages are re-read when their modification time changes.

## Notes

- Uploaded images are served from `/media/...`. Branding images are public so
  the login page can show them; page images honour the wiki's access rules.
- Editing always requires a signed-in account, even when public access is on.
- Raw HTML in Markdown is sanitised before rendering, and relative Markdown
  links are rewritten to wiki routes.
- The sidebar file tree is kept in memory with mtime validation plus a
  filesystem watcher. It is rebuilt from disk on restart, so there is no
  separate index to corrupt.

## License

MIT. See [LICENSE](LICENSE).

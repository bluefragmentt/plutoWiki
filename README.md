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

> **A note on the project.** PlutoWiki was built for my own use case: a
> personal, self-hosted home for notes and runbooks. It is public in case it is
> useful, not because it aims to compete with established wikis. Features land
> when I need them and the roadmap is my own, so expect opinionated choices and
> the occasional rough edge. Fork it, strip it down, or take just the parts that
> fit your setup — that is entirely fair.

![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-5FA04E?logo=nodedotjs&logoColor=white)
![Build on host](https://img.shields.io/badge/install-build%20on%20host-4C8DFF?logo=linux&logoColor=white)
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
- [The API](#the-api)
- [Updating](#updating)
- [Versioning](#versioning)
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
- **Callouts** — GitHub/Obsidian blockquote syntax with fold markers. Callouts
  are never labelled with text: a colour and an icon show the type at a glance.
  The editor has toolbar buttons for them too.
- **Images** — upload from the rich text toolbar with the Image button, or
  paste or drop an image onto either editor. In Markdown mode the image is
  inserted as Markdown at the cursor. Files are stored under
  `data/uploads/pages` and served from `/media/...`.
- **Badges** — the **Badge** button in the editor toolbar builds a shields.io
  static badge from a label, message, colours, style, logo and alt text. It
  shows a live preview and the Markdown, then inserts it at the cursor.

**Organising**

- **Persistent branch tree sidebar** — search at the top, a collapsible tree of
  branches and pages with drag and drop to move or reorder items, and your five
  most recently viewed pages at the bottom. The home page is hidden from the
  sidebar.
- **Branches** — what the filesystem calls folders. Each branch has its own page
  with a description you can edit and a list of every page inside it.
- **Templates** — mark any non-home page as a template in its editor, then pick
  it when creating a page to start from a copy of its content and tags. Manage
  templates in **Settings → Templates**.
- **Wiki links** — `[[Page title]]` links between pages, “Linked from”
  backlinks, and links to pages that do not exist yet open the editor and
  create them.
- **Profiles** — every account has a photo and a profile page listing the
  pages they created. Page authors appear under the title and link to their
  profile; **Your profile** in the user menu changes your photo, display name
  and username. Pages are attributed to the account's UUID, so a rename keeps
  every page with its author.
- **Recent changes** — `/recent` lists the 100 most recently updated pages.
- **Search** — filters titles and page contents as you type.

**Safety**

- **Page history** — every save is committed to a git repository inside
  `data/pages/.git`. **History** on a page lists its changes, shows the diff
  for each one, and restores an older version.
- **Trash** — deleting a page or branch moves it aside instead of erasing it.
  Anyone signed in restores items from **Deleted pages**; admins can also purge
  one item or empty the trash. Restoring a branch keeps files that already
  exist.
- **No external services** — no database server, no cache, no object storage.
  One Node process and one `data` directory.

**Access and hosting**

- **Authentication** — local username/password accounts by default, with an
  optional generic OIDC provider (Authentik, Keycloak, Authelia…) enabled from
  Settings.
- **Private by default** — public access is off on new installs, so every route
  requires a login. Turn it on in Settings to publish read-only pages.
- **Admin API** — a token created by an admin lets a script or an agent create,
  edit and delete pages, branches, accounts and settings over HTTP. See
  [API.md](API.md).
- **Deep customisation** — site name, header, icon, logo, footer, all theme
  colours, link colour, login background and home page are editable from the web
  interface. Settings open as a full-page control panel, not the wiki sidebar.
- **Runs on the host** — one Node process built from source and started by
  systemd on port 3000, with a `/api/health` endpoint for uptime checks.

## Quick start

On a Debian or Ubuntu host (LXC, VM or bare metal), as root:

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/bluefragmentt/plutoWiki/main/install.sh)"
```

The installer:

- installs Node.js 22 (from NodeSource) when Node 20+ is missing, plus `git`;
- creates a `plutowiki` service account and builds the app into
  `/opt/plutowiki/app`;
- keeps every page, account, settings file and API token in
  `/var/lib/plutowiki`;
- writes `/etc/pluto-wiki.env` for `AUTH_URL`, `AUTH_SECRET` and
  `SETUP_TOKEN`;
- installs and starts `pluto-wiki.service`, enabled at boot, listening on port
  3000.

Then open `http://<host>:3000`. The first-run wizard creates the admin account
and asks for the site name, branding and colours, then signs you in. The wiki
starts with a few example pages explaining the editor and configuration; delete
them whenever you like.

The installer clones the repository over `git`. It is public, so the one-liner
above works as-is. Cloning it yourself and running `sudo bash install.sh` from
that checkout works too, and gives you a local source for `--source` updates.

See [Local development](#local-development) if you would rather run the app
without installing a service.

## Where everything lives

Everything the wiki owns is under `/var/lib/plutowiki`:

```
/var/lib/plutowiki/
├── pages/            # your Markdown pages (nested branches allowed)
│   └── .git/         # page history, one commit per change
├── trash/            # deleted pages and folders, restorable
├── uploads/
│   ├── avatars/      # profile photos
│   ├── branding/     # header, icon, logo, login background
│   └── pages/        # images uploaded from the editor
├── config/
│   ├── settings.json
│   ├── api-tokens.json   # hashed admin API tokens
│   └── secret            # generated session secret (unless AUTH_SECRET is set)
└── users.json
```

The app itself lives in `/opt/plutowiki/app` and is safe to replace on an
update. Set `DATA_DIR` to move the data somewhere else.

Pages use standard frontmatter:

```yaml
---
title: Creating pages
author: Jack
authorId: 5f0c2a3e-8f5a-4c2b-9d33-2f6a1f7c9b0e
pinned: false
tags: [guides, editing]
created: 2026-01-01T09:00:00.000Z
updated: 2026-01-02T11:30:00.000Z
---
```

`pinned: true` puts a page at the top of the sidebar as the home page. Only one
page is pinned at a time. `author` is the display name of the account that
created the page and `authorId` its UUID. The id is what pages are attributed
by, so renaming an account does not detach its pages. Pages written before ids
were recorded are matched by name and store the id on their next save.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATA_DIR` | `/var/lib/plutowiki` | Root for pages, uploads, users and settings |
| `AUTH_URL` | inferred | Public origin, used for OIDC callbacks |
| `AUTH_SECRET` | generated | Session signing secret |
| `SETUP_TOKEN` | unset | Optional secret required to complete first-run setup |
| `PORT` | `3000` | Port for the Node server |

The service reads environment variables from `/etc/pluto-wiki.env`, which the
installer creates with commented examples. Edit it, then apply changes:

```bash
sudo nano /etc/pluto-wiki.env
sudo systemctl restart pluto-wiki
```

Everything else — branding, colours, public access, sign-ups, OIDC, the home
page, API tokens — lives in **Settings** and is stored in
`data/config/settings.json`.

## Signing in

On first boot every route redirects to `/setup`, which creates the admin
account and lets you set the site name, header/logo and accent colour. Once
setup is complete you are signed in and the normal login page takes over.

New installs have OIDC switched off, use local accounts, and leave local
sign-ups **off**; the first-run wizard has a checkbox to allow them. Manage
further accounts in **Settings → Users**.

To protect a fresh install that is already reachable from the internet, set a
`SETUP_TOKEN` environment variable before the first start. The wizard then asks
for it, so nobody else can claim the admin account. Remove the variable after
setup; leaving it set does not affect normal sign-in.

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

The issuer must be reachable from the wiki host. Metadata is discovered from
`<issuer>/.well-known/openid-configuration`. Set `AUTH_URL` to the public
origin so callbacks and cookies use the right scheme and host. Any generic
OpenID Connect provider works the same way.

## Using the wiki

- **Create** pages with **+** at the bottom of the sidebar, and branches with
  the branch button to the left of the search box. The new page dialog can copy
  a template page.
- **Open** a branch by clicking it: the page shows its description and every
  page inside it. Signed-in users can edit the description there.
- **Move or reorder** a page or branch by dragging it. Drop it above or below
  a row to place it there, drop it on a branch to move it inside, or drop it on
  empty space in the tree to move it to the root. The order is kept. A branch
  has a **+** button beside its `⋯` menu to add a page inside it.
- **Rename** or **delete** from the `⋯` menu on any row. Delete moves the
  item to the trash; anyone signed in can restore it from **Deleted pages** in
  the account menu.
- **History** on a page lists every saved change with its diff, and restores
  any earlier version.
- **Home page** is any regular page with *Pin as home page* checked in the
  editor, or chosen in **Settings → Site**. A page set as home cannot also be a
  template. While no home page is set, every page keeps the Pin toggle. The home
  page is hidden from the sidebar, and each user can turn off “Open home page on
  start” in the account menu.
- **Branding**: the *header* is a wide image at the top of the sidebar and
  replaces the mark and site name there. The square *icon* is the mark beside
  the site name, and is also the browser favicon. The *logo* appears everywhere
  else, such as the login page, and falls back to the icon.
- **Search** filters titles and page contents.

Editor shortcuts: `Ctrl/Cmd + S` saves, `Ctrl/Cmd + E` switches between rich
text and Markdown source. Leaving the editor with unsaved changes asks first,
and the edits are kept in the browser as a draft that the next visit offers to
restore or discard. Saving or deleting the page removes the draft.

Markdown links to other files use relative paths and are rewritten, and
`[[Double bracket]]` links resolve by title. A wiki link to a page that does
not exist yet is shown differently and opens the editor when clicked, creating
the page at that name:

```md
[Editor setup](../getting-started/editor.md)

See also [[Runbook]] and [[Getting started/Editor]].
```

Callouts use the GitHub and Obsidian blockquote syntax, with a `+` or `-` after
the marker to open or fold the callout:

```md
> [!NOTE]
> Something worth knowing.

> [!WARNING]
> Careful here.

> [!TIP]-
> Hidden until the reader opens it.
```

Callouts are not labelled with text. The colour and an icon carry the type, so
there is nothing to translate or keep in sync. A title written after the marker
(`> [!WARNING] Custom title`) is still parsed for compatibility but is not
shown.

Supported types: `note`, `info`, `todo`, `tip`, `hint`, `success`, `important`,
`abstract`, `example`, `question`, `warning`, `caution`, `danger`, `failure`,
`error`, `bug` and `quote`.

## Backups

Stop the service first so nothing is written mid-copy, then archive the data
directory:

```bash
sudo systemctl stop pluto-wiki
sudo tar czf wiki-backup.tar.gz -C /var/lib plutowiki
sudo systemctl start pluto-wiki
```

Restore by stopping the service, replacing `/var/lib/plutowiki` with the
archive contents, and starting it again:

```bash
sudo systemctl stop pluto-wiki
sudo rm -rf /var/lib/plutowiki
sudo tar xzf wiki-backup.tar.gz -C /var/lib
sudo systemctl start pluto-wiki
```

The archive includes `plutowiki/pages/.git`, so page history travels with the
pages, and `git -C /var/lib/plutowiki/pages log` works on any machine with git.

Page history needs the `git` binary; the installer installs it. Without git,
edits are still saved but no history is kept. The History page explains when
history is unavailable or a change could not be recorded.

Pages are ordinary Markdown, so they also open in Obsidian, VS Code or any
other editor. Editing files directly on the host is fine: the sidebar is read
from disk with mtime validation and a filesystem watcher, so new and changed
files appear without a restart.

## The API

An admin creates a token in **Settings → API tokens** and hands it to a script
or an agent. With that token, everything the web interface does is available
over HTTP:

```bash
export PLUTO_TOKEN="pluto_…"
curl -sS http://localhost:3000/api/admin/pages \
  -H "authorization: Bearer $PLUTO_TOKEN"
```

The API covers pages (list, search, read, create, update, delete), branches
(the `/folders` endpoints, kept under that name for compatibility), moves and
renames, image uploads, accounts, settings, the trash and page history. Tokens
are admin tokens, hashed on disk, shown once when created, and revoked from the
same screen. Browsers cannot use the API by cookie alone.

[API.md](API.md) is the full reference: authentication, every endpoint with
payloads and examples, recipes for agents, and safety notes.

## Updating

Open **Settings → Updates** as an admin. The page shows the running version,
checks for a newer release, and can update or roll back the wiki from the
browser. A small root-side helper, installed by `install.sh` and `update.sh`,
does the fetch, rebuild and service restart in the background, and the page
shows its progress and last output. Updates never write to `/var/lib/plutowiki`
or `/etc/pluto-wiki.env`, so pages, history, uploads, accounts, settings and API
tokens are untouched.

While the wiki runs, it asks the helper for a check shortly after startup and
every six hours after that. When a newer release exists, the **Updates** tile
on the Settings overview shows a badge with its version. The **Updates** panel
and the **Updates** tile both show the changelog entries for the new release,
so you can read what changed before you update.

Installs made before the web updater existed need a terminal run to add it,
after which updates work from Settings:

```bash
sudo bash /opt/plutowiki/app/update.sh
```

Run the same command once more if **Settings → Updates** still says the updater
is missing: the first run downloads the new script, the second run installs the
updater (or re-run `install.sh`). The same command still works for updates from
a terminal. It fetches
`origin/main`, installs dependencies, rebuilds and restarts
`pluto-wiki.service`. When the checkout is already current it stops without
rebuilding.

`--check` reports the running and available version without changing anything,
and `--rollback` rebuilds the commit that ran before the last update.

If the app directory has no git checkout (it was copied from one), the first run
attaches a checkout from the public repository. To copy the code from a local
checkout instead, without git:

```bash
sudo bash /opt/plutowiki/app/update.sh --source ~/plutoWiki
```

## Versioning

Versions follow semantic versioning, `vMAJOR.MINOR.PATCH`:

- a breaking change bumps `MAJOR`;
- a new feature bumps `MINOR`;
- a bug fix or small change bumps `PATCH`.

Every change bumps the version and adds an entry to [CHANGELOG.md](CHANGELOG.md)
in the same commit, so the running version always matches the code. The version
in `package.json` is shown in Settings and compared by the update check.

## Deployment

### Behind HTTPS

Run the service behind a TLS-terminating proxy (Caddy, Traefik, nginx) that
forwards to `127.0.0.1:3000`, and set both variables in
`/etc/pluto-wiki.env`:

```bash
AUTH_URL=https://wiki.example.com
AUTH_SECRET=<a long random string>
```

then `sudo systemctl restart pluto-wiki`.

`AUTH_URL` must match the public origin exactly, or OIDC callbacks and secure
cookies will point at the wrong host. If the proxy rewrites `Host`, forward the
original with `X-Forwarded-Host` so cross-origin checks keep working.

Only expose the port through the proxy; the app itself serves plain HTTP. When
the proxy runs on the same host, bind the app to loopback by adding
`Environment=HOSTNAME=127.0.0.1` to the service.

### Proxmox (LXC)

Create a Debian or Ubuntu LXC with enough disk for Node's build cache (a few
gigabytes), enable **nesting** so systemd runs inside the container, and run
the [quick start](#quick-start) inside it. Everything runs in that one
container: no database, no object storage, and no Docker socket.

Local accounts work fully offline. OIDC sign-in needs network access to your
identity provider.

The service runs as the unprivileged `plutowiki` account, owned by systemd's
`NoNewPrivileges`, `ProtectSystem=strict` and `ProtectHome` settings, and may
only write to `/var/lib/plutowiki` and the Next.js cache directory.

### Health checks

`GET /api/health` returns `200` when the data directory is ready and the app can
serve pages. Point Uptime Kuma, `systemd`-aware monitoring or any HTTP check at
it, and use `systemctl is-active pluto-wiki` for process checks.

### Changing the port

The installer writes the port into the unit from `PLUTO_WIKI_PORT`. To change
it later, edit `Environment=PORT=…` in
`/etc/systemd/system/pluto-wiki.service`, run `sudo systemctl daemon-reload`,
and restart the service.

## Local development

```bash
npm install
npm run dev
```

The app runs at <http://localhost:3000> and writes to `./data` in the project
directory. `npm run build` builds it for `npm run start`; `npm run typecheck`
runs TypeScript without emitting.

Install `git` locally if you want page history during development. Data,
`.next` and `node_modules` are git-ignored, so a development instance never
commits notes or secrets.

## Troubleshooting

**The service does not start, or the browser cannot reach it.** Check
`systemctl status pluto-wiki` and `journalctl -u pluto-wiki -n 80`. A failed
build, a Node version below 20, or another process on port 3000 shows up there.

**History says it is unavailable, or a change was not recorded.** The server
cannot run git or the repository is damaged. History is optional: saves still
work. Install `git` (the installer does), make sure `/var/lib/plutowiki/pages`
is writable by `plutowiki`, then retry the save. The History page shows the
last error it hit.

**OIDC redirects back to the login page.** `AUTH_URL` does not match the public
origin, or the provider's redirect URI is not
`https://your-host/api/auth/callback/oidc`.

**Signing in works but cookies are dropped.** Serving over HTTPS without
`AUTH_URL` set can make the browser reject the secure session cookie. Set it to
the exact public origin.

**Changes made on disk do not appear.** The watcher may have missed an event
(some network filesystems do not emit them); reload after a moment, or restart
the service. Pages are re-read when their modification time changes.

**The admin API answers `401`.** The token is missing, wrong or revoked, or the
header lacks the `Bearer ` prefix. Browser sessions never authorise the API.
See [API.md](API.md#troubleshooting).

## Notes

- Uploaded images are served from `/media/...`. Branding images are public so
  the login page can show them; page images honour the wiki's access rules.
- Editing always requires a signed-in account, even when public access is on.
- Raw HTML in Markdown is sanitised before rendering, and relative Markdown
  links are rewritten to wiki routes.
- The sidebar file tree is kept in memory with mtime validation plus a
  filesystem watcher. It is rebuilt from disk on restart, so there is no
  separate index to corrupt.
- API tokens are stored as SHA-256 hashes in `data/config/api-tokens.json`; the
  token itself is shown once and cannot be recovered from disk.

## License

MIT. See [LICENSE](LICENSE).

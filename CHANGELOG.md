# Changelog

All notable changes to PlutoWiki are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Versions follow semantic versioning, `vMAJOR.MINOR.PATCH`: a breaking change
bumps the major version, a new feature bumps the minor version, and a fix bumps
the patch version. Every change ships with a version bump and an entry here.

## [4.7.1] — 2026-12-30

### Fixed

- "Home page set" now means a page pinned as home or chosen in Settings, not
  the automatic fallback page. When no home is set, every page keeps the
  **Pin as home page** toggle, and unchecking it on the home page stays
  unchecked.

## [4.7.0] — 2026-12-30

### Added

- Template pages. Any page except the home page can be marked with the
  **Template page** checkbox beside the Tags field. The new page dialog now has
  a **Template** choice that starts the page from a copy of the template's
  content and tags, without its name. **Settings → Templates** lists templates,
  lets you add a page as a template or remove it, and links to each page.

### Changed

- The **Pin as home page** toggle now shows only on the home page. Other pages
  show the template toggle in its place.

## [4.6.0] — 2026-12-30

### Added

- Images can be pasted or dropped in the Markdown source editor. Each image is
  uploaded like in the rich text editor, and its Markdown is inserted at the
  cursor.
- The sidebar can be reordered by dragging. Drop above or below a row to place
  an item there, drop on a branch to move it inside, or drop on empty space to
  move it to the root. The order is kept in `data/config/sidebar-order.json`.
  A branch now has a **+** button beside its `⋯` menu to add a page inside it,
  and branches show an icon like pages.

### Changed

- **Update now** and **Roll back** in Settings ask for confirmation in a dialog
  in the page instead of a browser popup.
- The back link in the Settings top bar is just **←**.
- The home page is hidden from the sidebar, including Recents.

### Fixed

- Recents no longer lists the same page twice.

## [4.5.0] — 2026-12-30

### Added

- Images can be pasted or dropped into the rich text editor. Pasting an image
  from the clipboard or dropping image files onto the editor uploads them the
  same way as the Image button and inserts them there. A hint shows where the
  image can be dropped.

### Changed

- The Link and Badge dialogs keep keyboard focus inside the dialog while it is
  open. Tab and Shift+Tab cycle through its controls, Escape closes the dialog
  from anywhere, and focus goes back to where it was. After inserting a link or
  badge, focus is in the editor.

## [4.4.0] — 2026-12-30

### Added

- The page editor warns before you leave with unsaved changes. This covers
  links, navigation from the sidebar and closing or reloading the tab. Your
  edits, title, tags and pin choice are kept in the browser as a draft, and the
  next time you open the editor it offers to restore or discard the draft.
  Saving or deleting the page removes the draft.

## [4.3.0] — 2026-12-30

### Added

- The **Updates** panel shows the changelog entries for the available release
  before you update. The **Updates** tile in Settings shows the same entries
  next to its update badge, so you can see what changed without opening the
  panel. The entries come from `CHANGELOG.md` at the commit the update check
  fetched and cover every release newer than the running version.

## [4.2.1] — 2026-12-30

### Changed

- Simplified the **Badge** builder and its insertion code. Badge colours now
  come only from the colour pickers, the badge URL drops colour parameters it
  does not use, and the badge is inserted with the same image command as image
  uploads.

## [4.2.0] — 2026-12-28

### Added

- The rich text editor toolbar has a **Badge** button that builds a shields.io
  static badge: label, message, colours, style, logo and alt text. It shows a
  live preview and the Markdown it will insert, then adds the badge at the
  cursor in the page.

## [4.1.0] — 2026-12-28

### Added

- The wiki checks for a newer release in the background when the server starts
  and every six hours after that. When one is available, the **Updates** tile
  in Settings shows a badge with the new version, so there is no need to open
  the page to know an update is waiting.
- **Updates in Settings.** **Settings → Updates** shows the running version,
  checks the repository for a newer release, and can update or roll back the
  wiki from the browser without a terminal. A small root-side helper, installed
  by `install.sh` and `update.sh`, fetches the code, rebuilds and restarts the
  service, and writes progress and the last output for the page to show. Pages,
  uploads, accounts and settings are never touched. Existing installs get the
  helper by running `sudo bash /opt/plutowiki/app/update.sh` once or twice, or
  by re-running `install.sh`.
- A **+ New page** button on a branch page creates a page in that branch and
  opens it in the editor. It sits beside the page list and next to the
  "No pages in this branch yet." message.

### Security

- Avatar uploads no longer accept SVG, and an SVG left in the avatars folder is
  no longer served. An SVG opened directly from `/media` can run script in the
  wiki's origin.

### Changed

- Versioning now follows semantic versioning (`MAJOR.MINOR.PATCH`) instead of
  the project's earlier custom cadence.
- Avatar uploads are center-cropped to a 256×256 WebP instead of being stored
  and served as uploaded, up to 8 MB.

## [4.0.0] — 2026-12-05

### Added

- Usernames can be changed from **Your profile**, and through the admin API
  (`PATCH /api/admin/users/{id}` with `username`). The login name, bylines and
  profile links follow the change; taken names are rejected, and SSO accounts
  keep the name their provider gives them.
- API tokens now record the admin who created them by id, so pages created
  through a token are attributed to that account.

### Changed

- Pages are attributed by account id: frontmatter keeps `authorId` (a UUID)
  beside the readable `author`, and bylines link to the id. Pages written
  before this release are matched by name and store the id on their next save,
  and a rename no longer detaches a person from their pages.
- Settings is organised into three sections — Site, Access and Users — instead
  of seven separate panels. Site stacks branding, appearance and the home page;
  Access stacks reading, sign-ups and single sign-on; Users stacks accounts and
  the API tokens.

## [3.0.0] — 2026-12-05

### Added

- Profiles: every account can have a photo and a display name, edited from
  **Your profile** in the user menu. Each person has a page at
  `/u/<username>` with their photo, role, join date and the pages they created.
  The top bar, the Users table in Settings and page bylines use the same photo.
- Pages record their author in frontmatter. The byline under the title links to
  that person's profile, and new pages take the account that created them.
  Pages written before this release show an author after their next save.
- The editor link dialog can link to a page or a branch as well as a web
  address. It lists every page and branch with a search box, and choosing one
  links to `/p/<slug>` or `/b/<path>`. The dialog follows the settings panels:
  an icon header, an "or" divider, grouped rows with page and branch icons, and
  a danger-toned Remove link.

### Fixed

- `update.sh` stopped with "not a git checkout" on installs whose app directory
  was copied from a checkout. The first run now attaches a git checkout from
  the repository, and `--source DIR` copies the code from a local checkout
  instead. The data directory is still never touched.
- `update.sh` ran git as root inside the service-owned app directory, which git
  rejected as dubious ownership, and treated a repository with no commits as
  current. It now marks the app directory as a safe directory for its own
  commands and only accepts a real commit as the running revision.

## [2.1.0] — 2026-12-05

The version number now follows the project rule. The host install and interface
overhaul released as 1.1.0 is the 2.0 baseline, and the six fixes from 1.1.1 put
the minor at 2.1. Earlier entries keep the numbers they were released under.

### Added

- `update.sh` updates the installed wiki in place: it fetches `origin/main`,
  rebuilds and restarts the service, and never writes to the data directory or
  the env file. It exits without a rebuild when the checkout is current, and
  keeps the previous commit for `--rollback`.
- Settings shows the running version next to the site name, so it is clear which
  build a wiki is on.

## [1.1.1] — 2026-12-05

Visual fixes found by reviewing the new interface in a browser.

### Fixed

- A wide logo keeps its aspect ratio on the login page instead of being
  squeezed into the square icon size.
- Branding image previews in Settings show wide images at their real
  proportions rather than as a thin sliver.
- Sidebar branch and page labels share one alignment, so a page at the wiki
  root no longer looks like a child of the branch above it.
- Branch names use the sidebar text colour, not the page link colour.
- A folded callout shows a chevron and reads as expandable, instead of looking
  like an empty coloured box.
- Image hints in Settings have breathing room before the next field label.

## [1.1.0] — 2026-12-05

### Added

- **Runs on the host.** `install.sh` installs Node.js when needed, builds the
  app into `/opt/plutowiki/app`, keeps all data in `/var/lib/plutowiki`, writes
  `/etc/pluto-wiki.env`, and starts a hardened `pluto-wiki.service` on port
  3000. Re-running the installer is the update path.
- **Admin API.** An admin creates a token in Settings; that token can create,
  edit and delete pages, branches, images, accounts, settings and trash over
  `/api/admin`. Tokens are hashed on disk, shown once, and cannot be minted by
  another token. `API.md` is the full reference, including recipes for agents.
- **Branch pages.** Every branch opens a page with its name, an editable
  description, and a list of the pages inside it. The description is stored in
  the branch folder as `.branch.json`, so it moves and restores with the branch.
- **Link colour.** Links now have their own colour in Settings → Appearance,
  separate from the accent used by buttons, active rows and highlights.

### Changed

- **Folders are branches.** The sidebar, dialogs, documentation and seeded
  pages use "branch". The `/api/admin/folders` endpoints keep their name so
  scripts do not break.
- **Branding fields.** `header` is the wide image at the top of the sidebar,
  `icon` is the square mark there and the browser favicon, and `logo` is shown
  everywhere else such as the login page. The separate "logo text" and
  "favicon" settings are gone; existing settings files migrate the old square
  logo/favicon into `icon` automatically.
- **Callouts have no text labels.** Colour and a per-type icon identify them,
  both in rendered pages and in the editor. A title after the marker is still
  parsed but never displayed.
- **Full-width top bar.** The bar now spans the sidebar as well, and the
  navigation button works on desktop (collapsing the sidebar) as well as on
  mobile (opening the drawer).
- **Bigger sidebar header**, and a new sidebar layout: the branch button sits to
  the left of search, while the floating **+** button for pages stays at the
  bottom.
- **Settings redesign.** A grouped overview with short descriptions, and each
  section in its own panel.
- "Administrator" is now simply "Admin" throughout the interface.
- `README.md` explains that this is a personal project rather than a bid to
  compete with other wikis.

### Fixed

- The browser favicon now follows the uploaded icon. The favicon URL carries a
  fingerprint of the icon, name and colours, so an icon change is not hidden by
  the browser's cache.

### Removed

- Docker support: `Dockerfile`, `docker-compose.yml`, the entrypoint and the
  GHCR release workflow. Data in `data/` is unchanged and works with the host
  install.

## [1.0.0]

First tagged release: flat-file Markdown pages, WYSIWYG and source editing,
branches, history, trash, backlinks, search, local accounts and OIDC.

[2.1.0]: https://github.com/bluefragmentt/plutoWiki/compare/v1.1.1...v2.1.0
[1.1.1]: https://github.com/bluefragmentt/plutoWiki/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/bluefragmentt/plutoWiki/compare/v1.0.0...v1.1.0

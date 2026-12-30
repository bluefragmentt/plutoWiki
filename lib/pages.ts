import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import chokidar from "chokidar";
import {
  assertInsidePages,
  folderToDir,
  isValidSlug,
  normalizeSlug,
  PAGES_DIR,
  parentOfSlug,
  slugifyTitle,
  slugToFile,
  titleFromSlug,
} from "./paths";
import { getSettings, saveSettings } from "./config";
import { recordChange } from "./history";
import { moveToTrash } from "./trash";
import { findUserByHandle } from "./users";
import { pageLinksTo, wikiIndex } from "./wiki-links";
import { readSidebarOrder, renameInSidebarOrder } from "./sidebar-order";
import { treeNodeKey } from "./tree-key";
import type { Page, PageMeta, PageTreeNode } from "./types";

type CacheEntry = { mtimeMs: number; page: Page };

const pageCache = new Map<string, CacheEntry>();

function clearCaches() {
  pageCache.clear();
}

declare global {
  // eslint-disable-next-line no-var
  var __wikiWatcher: { close: () => Promise<void> } | undefined;
  // eslint-disable-next-line no-var
  var __wikiSeeded: boolean | undefined;
}

async function ensureWatcher() {
  if (globalThis.__wikiWatcher) return;
  try {
    const watcher = chokidar.watch(PAGES_DIR, {
      ignoreInitial: true,
      depth: 30,
      // The history repository lives in .git; its churn is not a page edit.
      ignored: /(^|[/\\])\./,
      awaitWriteFinish: { stabilityThreshold: 120, pollInterval: 40 },
    });
    watcher.on("all", () => clearCaches());
    globalThis.__wikiWatcher = watcher as unknown as { close: () => Promise<void> };
  } catch {
    // Watching is best effort; mtime checks still pick up external edits.
  }
}

function toIso(value: unknown, fallback: string): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  if (typeof value === "number") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return fallback;
}

function normalizeTags(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 40);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 40);
  }
  return [];
}

async function readPageFile(slug: string): Promise<Page> {
  const normalized = normalizeSlug(slug);
  if (!isValidSlug(normalized)) throw new Error("Invalid page path");
  const file = assertInsidePages(slugToFile(normalized));
  const stat = await fs.stat(file);
  const cached = pageCache.get(normalized);
  if (cached && cached.mtimeMs === stat.mtimeMs) return cached.page;

  const raw = await fs.readFile(file, "utf8");
  const parsed = matter(raw);
  const data = parsed.data as Record<string, unknown>;
  const fallbackDate = stat.mtime.toISOString();
  const page: Page = {
    slug: normalized,
    title:
      typeof data.title === "string" && data.title.trim()
        ? data.title.trim()
        : titleFromSlug(normalized),
    pinned: data.pinned === true,
    template: data.pinned !== true && data.template === true,
    author:
      typeof data.author === "string" && data.author.trim()
        ? data.author.trim()
        : null,
    authorId:
      typeof data.authorId === "string" && data.authorId.trim()
        ? data.authorId.trim()
        : null,
    tags: normalizeTags(data.tags),
    created: toIso(data.created, stat.birthtime.toISOString()),
    updated: toIso(data.updated, fallbackDate),
    size: stat.size,
    content: parsed.content.replace(/^\n+/, ""),
    frontmatter: data,
  };
  pageCache.set(normalized, { mtimeMs: stat.mtimeMs, page });
  return page;
}

async function walk(
  dir: string,
  folders: string[],
  files: string[],
): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const relative = path
        .relative(PAGES_DIR, abs)
        .split(path.sep)
        .join("/");
      folders.push(relative);
      await walk(abs, folders, files);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      files.push(
        path
          .relative(PAGES_DIR, abs)
          .split(path.sep)
          .join("/")
          .replace(/\.md$/i, ""),
      );
    }
  }
}

async function ensureSeeded(): Promise<void> {
  if (globalThis.__wikiSeeded) return;
  try {
    await fs.mkdir(PAGES_DIR, { recursive: true });
    const folders: string[] = [];
    const files: string[] = [];
    await walk(PAGES_DIR, folders, files);
    if (files.length === 0) {
      await writeSeedPages();
    }
    globalThis.__wikiSeeded = true;
  } catch {
    globalThis.__wikiSeeded = true;
  }
  await ensureWatcher();
}

function seedFrontmatter(title: string, pinned = false) {
  const now = new Date().toISOString();
  return {
    title,
    pinned,
    template: false,
    tags: [] as string[],
    created: now,
    updated: now,
  };
}

async function writeSeedPages() {
  const home = `A calm place for your notes, runbooks and documentation. Everything here is a plain \`.md\` file on disk — back it up by copying the \`data\` folder.

![Wiki](https://img.shields.io/badge/Self--hosted-markdown-4c8dff?style=for-the-badge&logo=markdown)

## Start here

| I want to… | Open |
| --- | --- |
| Create my first page | Getting Started → Creating pages |
| Learn the editor | Getting Started → Editor |
| Point it at my identity provider | Getting Started → Configuration |

## What you get

- A persistent file tree in the left sidebar, with drag and drop
- A WYSIWYG editor that speaks Markdown, and a raw Markdown mode
- YAML frontmatter in every file (title, tags, pinned, timestamps)
- \`[[Double bracket]]\` links between pages, with backlinks on every page
- Optional public access, local accounts, and generic OIDC login
- One \`./data\` folder holds pages, uploads and configuration

> Paste badges, tables and raw HTML anywhere — they render in the viewer and in the rich text editor.
`;

  const creatingPages = `Pages live in \`data/pages\` as ordinary Markdown files. Folders on disk appear as **branches** in the sidebar.

## Create pages and branches

Use the **+** button at the bottom of the sidebar for a new page, or the branch button next to the search box for a new branch. Pick a parent branch to nest the new item. Names are turned into URL-safe file names, while the display title is stored in frontmatter. Choose a template in the new page dialog to start from a copy of that page.

Every branch has its own page: click it in the sidebar to see its description and a list of the pages inside it. The description is editable from that page.

## Move things around

Drag a page or branch onto another branch to move it inside. Drop it above or below a row to place it there, or on empty space in the tree to move it to the root. The sidebar keeps the order you set. Renaming from the row menu changes the file name; the title stays in frontmatter.

## Frontmatter

\`\`\`yaml
---
title: Creating pages
pinned: false
template: false
tags: [guides, editing]
created: 2026-01-01T09:00:00.000Z
updated: 2026-01-02T11:30:00.000Z
---
\`\`\`

\`pinned: true\` makes the page the home page. Only one page is pinned at a time. \`template: true\` makes the page a template that new pages can copy; the home page cannot be a template.
`;

  const editor = `The toolbar button at the top right of the editor switches between **rich text** and **Markdown source**. The keyboard shortcut is \`Ctrl/Cmd + E\`.

- Rich text is powered by a WYSIWYG editor that serialises straight to Markdown.
- Source mode is a real code editor with Markdown highlighting.
- \`Ctrl/Cmd + S\` saves without leaving the keyboard.
- Leaving with unsaved changes asks first, and the edits are kept in the browser as a draft. The next visit to the editor offers to restore or discard it.
- The checkbox beside Tags marks a page as a template. A page pinned as home or chosen in Settings cannot be a template. The home page toggle shows on the home page and on every page while no home page is set.

## Badges and images

Any image URL works, including shields.io badges:

![Build](https://img.shields.io/badge/build-passing-brightgreen?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-blue)

Use the **Badge** button in the editor toolbar to build a shields.io badge: label, message, colours, style, logo and alt text, with a live preview. Upload images with the image button in the rich text toolbar, or paste or drop image files on either editor. In Markdown mode the image is inserted as Markdown at the cursor. They are stored under \`data/uploads/pages\`.

## Tables

| Mode | Shortcut | Notes |
| --- | --- | --- |
| Rich text | \`Ctrl/Cmd + E\` | Markdown shortcuts like \`#\` and \`-\` work |
| Source | \`Ctrl/Cmd + E\` | Full Markdown control |
`;

  const configuration = `Everything is configured from **Settings** (admins only).

## Branding and colour

Change the site name, header, icon, logo, login background and every core colour. The **header** is the wide image at the top of the sidebar, the **icon** is the square mark there and the browser favicon, and the **logo** is shown everywhere else such as the login page. Upload an image or paste an image URL.

## Access

- **Public access off (default)** — every route requires a login.
- **Public access on** — pages are readable by anyone, editing still requires a login.
- **Local accounts** — username and password. The admin account is created during first-run setup.
- **OIDC** — disabled until you enable it. Works with Authentik or any OpenID Connect provider.

## OIDC with Authentik

1. Create an OAuth2/OpenID provider in Authentik.
2. Add the redirect URI \`https://your-wiki.example.com/api/auth/callback/oidc\`.
3. Copy the client ID and client secret into Settings → Single sign-on.
4. Set the issuer to \`https://authentik.example.com/application/o/<slug>/\`.

## Backups

Copy the entire \`data\` directory. That is pages, uploads, accounts and settings. Restoring is copying it back.
`;

  const files: Array<[string, string, string, boolean]> = [
    ["home", "Home", home, true],
    ["getting-started/creating-pages", "Creating pages", creatingPages, false],
    ["getting-started/editor", "Editor", editor, false],
    ["getting-started/configuration", "Configuration", configuration, false],
  ];

  for (const [slug, title, content, pinned] of files) {
    const file = assertInsidePages(slugToFile(slug));
    await fs.mkdir(path.dirname(file), { recursive: true });
    const body = matter.stringify(content, seedFrontmatter(title, pinned));
    await fs.writeFile(file, body, "utf8");
  }
}

export async function listPages(): Promise<PageMeta[]> {
  await ensureSeeded();
  const folders: string[] = [];
  const files: string[] = [];
  await walk(PAGES_DIR, folders, files);
  const pages: PageMeta[] = [];
  for (const slug of files) {
    try {
      const page = await readPageFile(slug);
      pages.push({
        slug: page.slug,
        title: page.title,
        pinned: page.pinned,
        template: page.template,
        tags: page.tags,
        created: page.created,
        updated: page.updated,
        size: page.size,
        author: page.author,
        authorId: page.authorId,
      });
    } catch {
      // Skip unreadable files rather than breaking the whole sidebar.
    }
  }
  pages.sort((a, b) => a.title.localeCompare(b.title));
  return pages;
}

export async function getPage(slug: string): Promise<Page | null> {
  await ensureSeeded();
  try {
    return await readPageFile(slug);
  } catch {
    return null;
  }
}

export async function getHomePage(): Promise<PageMeta | null> {
  const pages = await listPages();
  if (pages.length === 0) return null;
  const settings = await getSettings();
  const configured = pages.find((page) => page.slug === settings.site.homePage);
  if (configured) return configured;
  const pinned = pages.find((page) => page.pinned);
  if (pinned) return pinned;
  return pages.find((page) => page.slug === "home") ?? pages[0];
}

/** The home page only when one is set: chosen in Settings or pinned. */
export async function getExplicitHomePage(): Promise<PageMeta | null> {
  await ensureSeeded();
  const settings = await getSettings();
  if (settings.site.homePage) {
    const configured = await getPage(settings.site.homePage);
    if (configured) return configured;
  }
  const pages = await listPages();
  return pages.find((page) => page.pinned) ?? null;
}

export async function getTree(): Promise<PageTreeNode[]> {
  await ensureSeeded();
  const folders: string[] = [];
  const files: string[] = [];
  await walk(PAGES_DIR, folders, files);
  const home = await getHomePage();
  const order = await readSidebarOrder();
  const pages: PageMeta[] = [];
  for (const slug of files) {
    if (home && slug === home.slug) continue;
    try {
      const page = await readPageFile(slug);
      pages.push({
        slug: page.slug,
        title: page.title,
        pinned: page.pinned,
        template: page.template,
        tags: page.tags,
        created: page.created,
        updated: page.updated,
        size: page.size,
        author: page.author,
        authorId: page.authorId,
      });
    } catch {
      // ignore unreadable pages
    }
  }

  const build = (parent: string): PageTreeNode[] => {
    const childFolders = folders
      .filter((folder) => parentOfSlug(folder) === parent)
      .sort((a, b) =>
        a.split("/").pop()!.localeCompare(b.split("/").pop()!),
      )
      .map<PageTreeNode>((folder) => ({
        type: "branch",
        name: folder.split("/").pop()!,
        path: folder,
        children: build(folder),
      }));
    const childPages = pages
      .filter((page) => parentOfSlug(page.slug) === parent)
      .sort((a, b) => a.title.localeCompare(b.title))
      .map<PageTreeNode>((page) => ({
        type: "page",
        name: page.slug.split("/").pop()!,
        slug: page.slug,
        title: page.title,
        pinned: page.pinned,
        updated: page.updated,
      }));
    const nodes = [...childFolders, ...childPages];
    const parentOrder = order[parent] ?? [];
    if (parentOrder.length > 0) {
      const rank = new Map(parentOrder.map((key, index) => [key, index]));
      nodes.sort((a, b) => {
        const ra = rank.get(treeNodeKey(a));
        const rb = rank.get(treeNodeKey(b));
        if (ra === undefined && rb === undefined) return 0;
        if (ra === undefined) return 1;
        if (rb === undefined) return -1;
        return ra - rb;
      });
    }
    return nodes;
  };

  return build("");
}

async function writePageFile(
  slug: string,
  content: string,
  data: Record<string, unknown>,
) {
  const file = assertInsidePages(slugToFile(slug));
  await fs.mkdir(path.dirname(file), { recursive: true });
  const normalized = content.replace(/\r\n/g, "\n").replace(/\s+$/, "") + "\n";
  const body = matter.stringify(normalized, data as Record<string, never>);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, body, "utf8");
  await fs.rename(tmp, file);
}

async function unpinOthers(keepSlug: string): Promise<string[]> {
  const changed: string[] = [];
  const folders: string[] = [];
  const files: string[] = [];
  await walk(PAGES_DIR, folders, files);
  for (const slug of files) {
    if (slug === keepSlug) continue;
    try {
      const page = await readPageFile(slug);
      if (!page.pinned) continue;
      const data = { ...page.frontmatter, pinned: false };
      await writePageFile(slug, page.content, data);
      pageCache.delete(slug);
      changed.push(slug);
    } catch {
      // ignore
    }
  }
  return changed;
}

export async function savePage(
  slug: string,
  input: {
    content: string;
    title?: string;
    pinned?: boolean;
    template?: boolean;
    tags?: string[] | string;
  },
  options: {
    actor?: string | null;
    /** The signed-in account, used to record who wrote the page. */
    author?: { id: string; name: string } | null;
    message?: string;
  } = {},
): Promise<Page> {
  const existing = await getPage(slug);
  if (!existing) throw new Error("Page not found");
  const now = new Date().toISOString();
  const data: Record<string, unknown> = { ...existing.frontmatter };
  data.title =
    typeof input.title === "string" && input.title.trim()
      ? input.title.trim()
      : existing.title;
  data.updated = now;
  data.created = existing.created || now;
  const knownAuthorId =
    typeof data.authorId === "string" ? data.authorId.trim() : "";
  if (!knownAuthorId) {
    // Older pages store a username or display name instead of an id.
    const legacy =
      typeof data.author === "string" ? data.author.trim() : "";
    const owner = legacy ? await findUserByHandle(legacy) : null;
    if (owner) {
      data.authorId = owner.id;
      data.author = owner.name;
    } else if (options.author) {
      data.authorId = options.author.id;
      data.author = options.author.name;
    }
  } else if (options.author?.id === knownAuthorId) {
    // Keep the readable name in frontmatter current after a rename.
    data.author = options.author.name;
  }
  if (input.template === true && input.pinned === true) {
    throw new Error("A template page cannot be the home page");
  }
  if (input.template === true) {
    const home = await getExplicitHomePage();
    if (home?.slug === slug) {
      throw new Error("The home page cannot be a template");
    }
    data.template = true;
    data.pinned = false;
  } else if (input.template === false) {
    data.template = false;
  }
  if (input.pinned === true) {
    data.pinned = true;
    data.template = false;
  } else if (input.pinned === false) {
    data.pinned = false;
  }
  if (input.tags !== undefined) data.tags = normalizeTags(input.tags);
  await writePageFile(slug, input.content ?? "", data);
  pageCache.delete(slug);
  const paths = [`${slug}.md`];
  if (input.pinned === true) {
    // Pinning also unpins the previous home page, so record that file too.
    paths.push(...(await unpinOthers(slug)).map((other) => `${other}.md`));
    await saveSettings({ site: { homePage: slug } });
  } else if (input.pinned === false) {
    const settings = await getSettings();
    if (settings.site.homePage === slug) {
      await saveSettings({ site: { homePage: "" } });
    }
  }
  const page = await readPageFile(slug);
  await recordChange(options.message ?? `Edit ${slug}`, options.actor, paths);
  return page;
}

async function uniqueSlug(base: string, parent: string): Promise<string> {
  const prefix = parent ? `${parent}/` : "";
  let candidate = `${prefix}${base}`;
  let counter = 2;
  while (true) {
    try {
      await fs.access(slugToFile(candidate));
      candidate = `${prefix}${base}-${counter++}`;
    } catch {
      return candidate;
    }
  }
}

export async function createPage(
  input: {
    title: string;
    parent?: string;
    content?: string;
    /** Copy the content and tags from this template page. */
    template?: string;
    /** Create at this exact slug instead of deriving one from the title. */
    slug?: string;
  },
  options: {
    actor?: string | null;
    author?: { id: string; name: string } | null;
  } = {},
): Promise<Page> {
  await ensureSeeded();
  const parent = normalizeSlug(input.parent ?? "");
  if (parent && !isValidSlug(parent)) throw new Error("Invalid folder");
  const requested = input.slug ? normalizeSlug(input.slug) : "";
  const title = input.title.trim().slice(0, 200) || "Untitled";
  const slug = requested || (await uniqueSlug(slugifyTitle(title), parent));
  if (!isValidSlug(slug)) throw new Error("Invalid page name");
  if (requested) {
    // An explicit path never overwrites an existing page.
    try {
      await fs.access(assertInsidePages(slugToFile(slug)));
      throw new Error("A page with that name already exists");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  let content = input.content ?? "";
  let tags: string[] = [];
  if (input.template) {
    const templateSlug = normalizeSlug(input.template);
    const template = templateSlug ? await getPage(templateSlug) : null;
    if (!template || !template.template) throw new Error("Template not found");
    content = template.content;
    tags = template.tags;
  }
  const now = new Date().toISOString();
  await fs.mkdir(path.dirname(assertInsidePages(slugToFile(slug))), {
    recursive: true,
  });
  await writePageFile(slug, content, {
    title,
    ...(options.author
      ? { author: options.author.name, authorId: options.author.id }
      : {}),
    pinned: false,
    template: false,
    tags,
    created: now,
    updated: now,
  });
  clearCaches();
  const page = await readPageFile(slug);
  await recordChange(
    `Create ${slug}`,
    options.actor ?? options.author?.name,
    [`${slug}.md`],
  );
  return page;
}

export async function createFolder(input: {
  name: string;
  parent?: string;
}): Promise<string> {
  await ensureSeeded();
  const parent = normalizeSlug(input.parent ?? "");
  if (parent && !isValidSlug(parent)) throw new Error("Invalid folder");
  const name = slugifyTitle(input.name.trim().slice(0, 120) || "folder");
  const target = parent ? `${parent}/${name}` : name;
  if (!isValidSlug(target)) throw new Error("Invalid folder name");
  await fs.mkdir(assertInsidePages(folderToDir(target)), { recursive: true });
  clearCaches();
  return target;
}

export async function pathKind(target: string): Promise<"page" | "folder" | null> {
  const normalized = normalizeSlug(target);
  if (!isValidSlug(normalized)) return null;
  try {
    const stat = await fs.stat(assertInsidePages(slugToFile(normalized)));
    if (stat.isFile()) return "page";
  } catch {
    // not a page
  }
  try {
    const stat = await fs.stat(assertInsidePages(folderToDir(normalized)));
    if (stat.isDirectory()) return "folder";
  } catch {
    // not a folder
  }
  return null;
}

export async function movePath(
  from: string,
  to: string,
  actor?: string | null,
): Promise<string> {
  await ensureSeeded();
  const source = normalizeSlug(from);
  if (!isValidSlug(source)) throw new Error("Invalid source path");
  let destination = normalizeSlug(to);
  if (!isValidSlug(destination)) throw new Error("Invalid destination path");
  const kind = await pathKind(source);
  if (!kind) throw new Error("Source not found");

  // Dropping onto a folder moves inside it.
  const destKind = await pathKind(destination);
  if (destKind === "folder" && destination === parentOfSlug(source)) {
    return source;
  }
  if (destKind === "folder") {
    const name = source.split("/").pop()!;
    destination = `${destination}/${name}`;
  }
  if (destination === source) return source;
  if (destination.startsWith(source + "/")) {
    throw new Error("Cannot move a folder inside itself");
  }

  const sourceAbs = assertInsidePages(
    kind === "folder" ? folderToDir(source) : slugToFile(source),
  );
  const destAbs = assertInsidePages(
    kind === "folder" ? folderToDir(destination) : slugToFile(destination),
  );
  if (destAbs === sourceAbs) return source;
  try {
    await fs.access(destAbs);
    throw new Error("Destination already exists");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await fs.mkdir(path.dirname(destAbs), { recursive: true });
  await fs.rename(sourceAbs, destAbs);
  clearCaches();
  await renameInSidebarOrder(kind, source, destination).catch(() => {});
  const settings = await getSettings();
  if (kind === "page" && settings.site.homePage === source) {
    await saveSettings({ site: { homePage: destination } });
  }
  if (kind === "folder" && settings.site.homePage.startsWith(source + "/")) {
    await saveSettings({
      site: { homePage: destination + settings.site.homePage.slice(source.length) },
    });
  }
  const paths =
    kind === "folder"
      ? [source, destination]
      : [`${source}.md`, `${destination}.md`];
  await recordChange(`Move ${source} to ${destination}`, actor, paths);
  return destination;
}

export async function deletePath(
  target: string,
  actor?: string | null,
): Promise<void> {
  const normalized = normalizeSlug(target);
  if (!isValidSlug(normalized)) throw new Error("Invalid path");
  const kind = await pathKind(normalized);
  if (!kind) throw new Error("Not found");
  await moveToTrash({
    source: assertInsidePages(
      kind === "folder" ? folderToDir(normalized) : slugToFile(normalized),
    ),
    slug: normalized,
    kind,
    deletedBy: actor,
  });
  clearCaches();
  const settings = await getSettings();
  if (
    settings.site.homePage === normalized ||
    settings.site.homePage.startsWith(normalized + "/")
  ) {
    await saveSettings({ site: { homePage: "" } });
  }
  await recordChange(`Delete ${normalized}`, actor, [
    kind === "folder" ? normalized : `${normalized}.md`,
  ]);
}

export async function getBacklinks(
  slug: string,
  pages?: PageMeta[],
): Promise<PageMeta[]> {
  const metas = pages ?? (await listPages());
  const index = wikiIndex(metas);
  const backlinks: PageMeta[] = [];
  for (const meta of metas) {
    if (meta.slug === slug) continue;
    const page = await getPage(meta.slug);
    if (page && pageLinksTo(page.content, meta.slug, slug, index)) {
      backlinks.push(meta);
    }
  }
  return backlinks.sort((a, b) => b.updated.localeCompare(a.updated));
}

export type SearchHit = {
  slug: string;
  title: string;
  snippet: string;
  updated: string;
};

export async function searchPages(query: string): Promise<SearchHit[]> {
  const term = query.trim().toLowerCase();
  if (term.length < 1) return [];
  const metas = await listPages();
  const hits: SearchHit[] = [];
  for (const meta of metas) {
    let page: Page | null = null;
    try {
      page = await readPageFile(meta.slug);
    } catch {
      continue;
    }
    if (!page) continue;
    const titleIndex = page.title.toLowerCase().indexOf(term);
    const bodyIndex = page.content.toLowerCase().indexOf(term);
    if (titleIndex === -1 && bodyIndex === -1) continue;
    let snippet = "";
    if (bodyIndex !== -1) {
      const start = Math.max(0, bodyIndex - 40);
      const end = Math.min(page.content.length, bodyIndex + term.length + 80);
      snippet = page.content
        .slice(start, end)
        .replace(/\s+/g, " ")
        .trim();
      if (start > 0) snippet = "…" + snippet;
      if (end < page.content.length) snippet = snippet + "…";
    }
    hits.push({
      slug: meta.slug,
      title: meta.title,
      snippet,
      updated: meta.updated,
    });
    if (hits.length >= 25) break;
  }
  return hits;
}


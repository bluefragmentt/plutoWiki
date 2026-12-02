import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { PAGES_DIR } from "./paths";

const run = promisify(execFile);

export type HistoryEntry = {
  sha: string;
  date: string;
  author: string;
  message: string;
};

let repository: Promise<boolean> | null = null;
let commits: Promise<unknown> = Promise.resolve();

function git(args: string[]): Promise<string> {
  return run("git", ["-C", PAGES_DIR, ...args], {
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: "0",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
    },
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  }).then(({ stdout }) => stdout);
}

async function commit(message: string, actor?: string | null): Promise<void> {
  await git(["add", "-A", "--", "."]);
  const staged = (await git(["status", "--porcelain"])).trim();
  if (!staged) return;
  const name = (actor?.trim() || "PlutoWiki")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 80);
  await git([
    "-c",
    `user.name=${name}`,
    "-c",
    "user.email=wiki@localhost",
    "commit",
    "-q",
    "--no-gpg-sign",
    "-m",
    message,
  ]);
}

async function init(): Promise<boolean> {
  try {
    await fs.mkdir(PAGES_DIR, { recursive: true });
    const existing = await fs
      .stat(path.join(PAGES_DIR, ".git"))
      .then(() => true)
      .catch(() => false);
    if (!existing) {
      await git(["init", "-q"]);
      await git(["config", "user.name", "PlutoWiki"]);
      await git(["config", "user.email", "wiki@localhost"]);
      await git(["config", "commit.gpgsign", "false"]);
    }
    await commit("Initial import");
    return true;
  } catch {
    // No git in the image (or an unusable repository): history is optional.
    return false;
  }
}

/** True when page history can be recorded in this deployment. */
export function historyReady(): Promise<boolean> {
  repository ??= init();
  return repository;
}

/**
 * Commit the current page files. Best effort: a failure here must never fail
 * the write that triggered it.
 */
export function recordChange(
  message: string,
  actor?: string | null,
): Promise<void> {
  const next = commits
    .then(async () => {
      if (!(await historyReady())) return;
      await commit(message, actor);
    })
    .catch(() => {});
  commits = next;
  return next;
}

function validRevision(sha: string): boolean {
  return /^[0-9a-f]{7,40}$/i.test(sha);
}

export async function pageHistory(
  slug: string,
  limit = 20,
): Promise<HistoryEntry[]> {
  if (!(await historyReady())) return [];
  try {
    const out = await git([
      "log",
      `--max-count=${Math.max(1, Math.min(limit, 100))}`,
      "--format=%H%x1f%aI%x1f%an%x1f%s",
      "--",
      `${slug}.md`,
    ]);
    return out
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [sha, date, author, ...rest] = line.split("\x1f");
        return { sha, date, author, message: rest.join("\x1f") };
      });
  } catch {
    return [];
  }
}

/** The file's contents at a commit, or null when it did not exist there. */
export async function fileAtCommit(
  slug: string,
  sha: string,
): Promise<string | null> {
  if (!validRevision(sha) || !(await historyReady())) return null;
  try {
    return await git(["show", `${sha}:${slug}.md`]);
  } catch {
    return null;
  }
}

/** A unified diff for the file at a commit, capped for display. */
export async function fileDiff(slug: string, sha: string): Promise<string> {
  if (!validRevision(sha) || !(await historyReady())) return "";
  try {
    const out = await git([
      "show",
      "--format=",
      "--patch",
      sha,
      "--",
      `${slug}.md`,
    ]);
    return out.slice(0, 20000);
  } catch {
    return "";
  }
}

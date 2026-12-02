import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { PAGES_DIR } from "./paths";

const run = promisify(execFile);

const INDEX_LOCK = path.join(PAGES_DIR, ".git", "index.lock");
/** A lock older than this was left behind by a killed process. */
const STALE_LOCK_MS = 30_000;
/** How long to wait before probing a broken git again. */
const RETRY_MS = 60_000;

export type HistoryEntry = {
  sha: string;
  date: string;
  author: string;
  message: string;
};

type GitFailure = Error & { stderr?: string; stdout?: string };

let repository: Promise<boolean> | null = null;
let retryAt = 0;
let lastError: string | null = null;
let commits: Promise<unknown> = Promise.resolve();

/** Everything git said, including the message it writes to stdout. */
function output(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const failure = error as GitFailure;
  return [failure.stderr, failure.stdout, failure.message]
    .filter(Boolean)
    .join("\n");
}

/** The most useful line for showing a failure to a person. */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return (error as GitFailure).stderr?.trim() || error.message;
}

async function runGit(args: string[]): Promise<string> {
  const { stdout } = await run("git", ["-C", PAGES_DIR, ...args], {
    // Ignore the host's git config: commits must not depend on the user's
    // signing keys, hooks or templates.
    env: {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
    },
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  });
  return stdout;
}

async function git(args: string[]): Promise<string> {
  try {
    return await runGit(args);
  } catch (error) {
    // A killed process can leave the index locked, which would otherwise stop
    // every commit until someone deletes the file by hand.
    if (!/index\.lock/i.test(output(error))) throw error;
    const lock = await fs.stat(INDEX_LOCK).catch(() => null);
    if (!lock || Date.now() - lock.mtimeMs < STALE_LOCK_MS) throw error;
    await fs.rm(INDEX_LOCK, { force: true });
    return runGit(args);
  }
}

function nothingToCommit(error: unknown): boolean {
  return /nothing (?:added )?to commit|nothing to commit|no changes added to commit/i.test(
    output(error),
  );
}

/**
 * Commit changes. With `paths` only those files are staged and committed, so a
 * save racing another save cannot be bundled into the wrong commit.
 */
async function commit(
  message: string,
  actor?: string | null,
  paths?: string[],
): Promise<void> {
  const limited = paths && paths.length > 0;
  await git(limited ? ["add", "-A", "--", ...paths] : ["add", "-A", "--", "."]);
  const name = (actor?.trim() || "PlutoWiki")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 80);
  const args = [
    "-c",
    `user.name=${name}`,
    "-c",
    "user.email=wiki@localhost",
    "commit",
    "-q",
    "--no-gpg-sign",
    "-m",
    message,
  ];
  if (limited) args.push("--", ...paths);
  try {
    await git(args);
  } catch (error) {
    // Nothing changed for these paths: not a failure.
    if (!nothingToCommit(error)) throw error;
  }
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
      // A fresh repository starts with the pages that already exist.
      await commit("Initial import");
    }
    return true;
  } catch (error) {
    // No git in the image (or an unusable repository): history is optional.
    lastError = `Page history is unavailable: ${describe(error)}`;
    return false;
  }
}

/** True when page history can be recorded in this deployment. */
export function historyReady(): Promise<boolean> {
  if (repository) return repository;
  if (Date.now() < retryAt) return Promise.resolve(false);
  const pending = init().then((ready) => {
    if (!ready) {
      // Do not remember the failure forever: git may be installed or the
      // repository repaired while the server keeps running.
      if (repository === pending) repository = null;
      retryAt = Date.now() + RETRY_MS;
    }
    return ready;
  });
  repository = pending;
  return pending;
}

/** Why the last history operation failed, if it did. */
export function historyError(): string | null {
  return lastError;
}

/**
 * Commit the page files a change touched. Best effort: a failure here must
 * never fail the write that triggered it, so it is remembered instead.
 */
export function recordChange(
  message: string,
  actor?: string | null,
  paths?: string[],
): Promise<void> {
  const next = commits
    .then(async () => {
      if (!(await historyReady())) return;
      try {
        await commit(message, actor, paths);
        lastError = null;
      } catch (error) {
        lastError = `The last change could not be recorded: ${describe(error)}`;
        // Re-check the repository next time; the failure may be a missing
        // .git directory rather than a one-off git error.
        repository = null;
        retryAt = 0;
        throw error;
      }
    })
    .catch(() => {});
  commits = next;
  return next;
}

function validRevision(sha: string): boolean {
  return /^[0-9a-f]{7,40}$/i.test(sha);
}

export async function pageHistory(slug: string): Promise<HistoryEntry[]> {
  if (!(await historyReady())) return [];
  try {
    const out = await git([
      "log",
      "--max-count=20",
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
  } catch (error) {
    // A repository without commits is just an empty wiki.
    if (!/does not have any commits yet/i.test(output(error))) {
      lastError = `Page history could not be read: ${describe(error)}`;
    }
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

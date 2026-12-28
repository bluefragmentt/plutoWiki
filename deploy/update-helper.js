#!/usr/bin/env node
/* Root-side updater for Settings → Updates.
 *
 * pluto-wiki-update.path starts pluto-wiki-update.service when
 * DATA_DIR/config/update-request appears. This script takes that request,
 * runs update.sh in APP_DIR and writes progress and the result to
 * DATA_DIR/config/update-status.json, which the app reads.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawn, execFileSync } = require("node:child_process");

const APP_DIR = process.env.PLUTO_WIKI_APP || "/opt/plutowiki/app";
const DATA_DIR = process.env.PLUTO_WIKI_DATA || "/var/lib/plutowiki";
const CONFIG_DIR = path.join(DATA_DIR, "config");
const REQUEST_FILE = path.join(CONFIG_DIR, "update-request");
const STATUS_FILE = path.join(CONFIG_DIR, "update-status.json");
const LOCK_FILE = path.join(CONFIG_DIR, "update.lock");
const ACTIONS = new Set(["check", "update", "rollback"]);
const MAX_LOG_LINES = 80;
const ANSI = new RegExp("\\u001b\\[[0-9;]*[A-Za-z]", "g");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function packageVersion() {
  try {
    const file = path.join(APP_DIR, "package.json");
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return typeof parsed.version === "string" ? parsed.version : null;
  } catch {
    return null;
  }
}

function currentCommit() {
  try {
    const real = fs.realpathSync(APP_DIR);
    const out = execFileSync(
      "git",
      ["-c", `safe.directory=${real}`, "-C", APP_DIR, "rev-parse", "--short", "HEAD"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000 },
    );
    return out.trim() || null;
  } catch {
    return null;
  }
}

function writeStatus(status) {
  try {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    const tmp = `${STATUS_FILE}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(status, null, 2) + "\n", { mode: 0o644 });
    fs.renameSync(tmp, STATUS_FILE);
  } catch (error) {
    console.error(`[updater] Could not write status: ${error.message}`);
  }
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function takeLock() {
  try {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  } catch {
    // fall through to the lock attempt
  }
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const fd = fs.openSync(LOCK_FILE, "wx", 0o600);
      fs.writeSync(fd, String(process.pid));
      fs.closeSync(fd);
      return true;
    } catch (error) {
      if (error.code !== "EEXIST") return false;
      try {
        const pid = Number(fs.readFileSync(LOCK_FILE, "utf8").trim());
        if (!pidAlive(pid)) {
          fs.unlinkSync(LOCK_FILE);
          continue;
        }
      } catch {
        // The lock disappeared; try again.
      }
      await sleep(500);
    }
  }
  return false;
}

function releaseLock() {
  try {
    fs.unlinkSync(LOCK_FILE);
  } catch {
    // already gone
  }
}

function takeRequest() {
  try {
    const raw = fs.readFileSync(REQUEST_FILE, "utf8");
    fs.unlinkSync(REQUEST_FILE);
    const parsed = JSON.parse(raw);
    if (parsed && ACTIONS.has(parsed.action)) return parsed;
  } catch {
    // no request, or a malformed one that is dropped
  }
  return null;
}

function stageFor(line) {
  if (/Fetching origin/i.test(line)) return "Fetching the latest code";
  if (/Attaching a git checkout/i.test(line)) return "Preparing the update";
  if (/Updating v/i.test(line)) return "Starting the update";
  if (/Rolling back/i.test(line)) return "Starting the rollback";
  if (/Copying /i.test(line)) return "Copying the code";
  if (/Installing dependencies and building/i.test(line)) {
    return "Installing dependencies and building";
  }
  if (/Restarting /i.test(line)) return "Restarting the wiki";
  return null;
}

function lastLine(log) {
  for (let index = log.length - 1; index >= 0; index -= 1) {
    const line = log[index].replace(/^\[update\]\s*/, "").trim();
    if (line) return line.slice(0, 300);
  }
  return "";
}

function labelFor(action) {
  if (action === "check") return "check";
  if (action === "rollback") return "rollback";
  return "update";
}

async function main() {
  if (!(await takeLock())) {
    console.error("[updater] Another update is still running; request left in place.");
    return;
  }
  try {
    const request = takeRequest();
    if (!request) return;
    const action = request.action;
    const label = labelFor(action);
    const status = {
      action,
      state: "running",
      message: action === "check" ? "Checking for updates" : `Starting the ${label}`,
      currentVersion: packageVersion(),
      currentCommit: currentCommit(),
      availableVersion: null,
      availableCommit: null,
      updateAvailable: null,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      log: [],
    };
    writeStatus(status);

    const args = action === "check" ? ["--check"] : action === "rollback" ? ["--rollback"] : [];
    const script = path.join(APP_DIR, "update.sh");
    let code = 1;
    let spawnError = null;

    await new Promise((resolve) => {
      let child;
      try {
        child = spawn("bash", [script, ...args], {
          cwd: APP_DIR,
          env: { ...process.env, PLUTO_WIKI_APP: APP_DIR },
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch (error) {
        spawnError = error;
        resolve();
        return;
      }

      let buffer = "";
      let lastWrite = 0;
      let settled = false;
      const finishOnce = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      const handle = (chunk) => {
        buffer += chunk.toString("utf8");
        let index;
        while ((index = buffer.indexOf("\n")) >= 0) {
          const raw = buffer.slice(0, index);
          buffer = buffer.slice(index + 1);
          const line = raw.replace(ANSI, "").trimEnd();
          if (!line.trim()) continue;
          status.log.push(line);
          if (status.log.length > MAX_LOG_LINES) {
            status.log.splice(0, status.log.length - MAX_LOG_LINES);
          }
          const stage = stageFor(line);
          if (stage) status.message = stage;
          const now = Date.now();
          if (now - lastWrite > 500) {
            lastWrite = now;
            writeStatus(status);
          }
        }
      };

      child.stdout.on("data", handle);
      child.stderr.on("data", handle);
      child.on("error", (error) => {
        spawnError = error;
        finishOnce();
      });
      child.on("close", (exitCode) => {
        if (buffer.trim()) handle(buffer + "\n"); // flush the last partial line
        code = typeof exitCode === "number" ? exitCode : 1;
        finishOnce();
      });
    });

    const log = status.log;
    const text = log.join("\n");
    status.currentVersion = packageVersion() || status.currentVersion;
    status.currentCommit = currentCommit() || status.currentCommit;
    status.finishedAt = new Date().toISOString();

    const available = text.match(
      /Update available: v([^\s(]+) \(([^)]+)\) -> v([^\s(]+) \(([^)]+)\)/,
    );
    const upToDate = /(?:Already up to date|Up to date): v([^\s(]+)/.test(text);
    const copy = /installed from a copy, not a git checkout/.test(text);

    if (spawnError) {
      status.state = "error";
      status.message = `The ${label} could not start: ${spawnError.message}`;
    } else if (action === "check") {
      if (code !== 0) {
        status.state = "error";
        status.message = lastLine(log) || "Could not check for updates";
      } else if (copy) {
        status.state = "success";
        status.message =
          "This wiki is installed from a copy, not a git checkout, so it cannot fetch updates.";
      } else if (available) {
        status.state = "success";
        status.updateAvailable = true;
        status.availableVersion = available[3];
        status.availableCommit = available[4];
        status.message = "Update available";
      } else if (upToDate) {
        status.state = "success";
        status.updateAvailable = false;
        status.message = "Up to date";
      } else {
        status.state = "success";
        status.message = "Check finished";
      }
    } else if (action === "update") {
      const running = text.match(/Now running v([^\s]+)/);
      if (code === 0) {
        status.state = "success";
        status.updateAvailable = false;
        status.message = running ? `Updated to v${running[1]}` : "Updated";
      } else {
        status.state = "error";
        status.message = lastLine(log) || "The update failed";
      }
    } else {
      const running = text.match(/Now running v([^\s]+)/);
      const already = text.match(/Already on commit [^\s]+ \(v([^)]+)\)/);
      if (code === 0) {
        status.state = "success";
        status.message = running
          ? `Rolled back to v${running[1]}`
          : already
            ? `Already on v${already[1]}`
            : "Rolled back";
      } else {
        status.state = "error";
        status.message = lastLine(log) || "The rollback failed";
      }
    }

    writeStatus(status);
  } finally {
    releaseLock();
  }
}

main().catch((error) => {
  console.error(`[updater] ${error && error.stack ? error.stack : error}`);
  try {
    releaseLock();
  } catch {
    // ignore
  }
});

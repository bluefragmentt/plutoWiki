import fs from "node:fs/promises";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { ensureDataDirs } from "./config";
import { USERS_FILE } from "./paths";
import type { SafeUser, StoredUser, UserRole } from "./types";

type UsersFile = { users: StoredUser[] };

let cache: { mtimeMs: number; users: StoredUser[] } | null = null;

function sanitizeUser(value: unknown): StoredUser | null {
  if (typeof value !== "object" || value === null) return null;
  const user = value as Partial<StoredUser>;
  if (typeof user.id !== "string" || !user.id) return null;
  const role: UserRole = user.role === "admin" ? "admin" : "user";
  return {
    id: user.id,
    username: typeof user.username === "string" ? user.username : null,
    name: typeof user.name === "string" && user.name ? user.name : user.username ?? "User",
    avatar: typeof user.avatar === "string" ? user.avatar : "",
    email: typeof user.email === "string" ? user.email : null,
    passwordHash: typeof user.passwordHash === "string" ? user.passwordHash : null,
    role,
    provider: user.provider === "oidc" ? "oidc" : "credentials",
    createdAt: typeof user.createdAt === "string" ? user.createdAt : new Date().toISOString(),
    lastLoginAt: typeof user.lastLoginAt === "string" ? user.lastLoginAt : null,
  };
}

async function readUsers(): Promise<StoredUser[]> {
  await ensureDataDirs();
  try {
    const stat = await fs.stat(USERS_FILE);
    if (cache && cache.mtimeMs === stat.mtimeMs) return cache.users;
    const raw = await fs.readFile(USERS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<UsersFile>;
    const users = Array.isArray(parsed.users)
      ? parsed.users.map(sanitizeUser).filter((u): u is StoredUser => u !== null)
      : [];
    cache = { mtimeMs: stat.mtimeMs, users };
    return users;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeUsers(users: StoredUser[]): Promise<void> {
  await ensureDataDirs();
  const tmp = `${USERS_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify({ users }, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  await fs.rename(tmp, USERS_FILE);
  cache = null;
}

export function toSafeUser(user: StoredUser): SafeUser {
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

export async function listUsers(): Promise<SafeUser[]> {
  const users = await readUsers();
  return users.map(toSafeUser);
}

export async function findUserByUsername(username: string): Promise<StoredUser | null> {
  const users = await readUsers();
  const needle = username.trim().toLowerCase();
  return (
    users.find((user) => (user.username ?? "").toLowerCase() === needle) ?? null
  );
}

export async function findUserById(id: string): Promise<StoredUser | null> {
  const users = await readUsers();
  return users.find((user) => user.id === id) ?? null;
}

export async function findUserByEmail(email: string): Promise<StoredUser | null> {
  const users = await readUsers();
  const needle = email.trim().toLowerCase();
  return users.find((user) => (user.email ?? "").toLowerCase() === needle) ?? null;
}

/**
 * A user by username, falling back to their display name. Page frontmatter
 * stores whichever the editor had, so both need to resolve to a profile.
 */
export async function findUserByHandle(handle: string): Promise<StoredUser | null> {
  const users = await readUsers();
  const needle = handle.trim();
  if (!needle) return null;
  const lower = needle.toLowerCase();
  return (
    users.find((user) => user.id === needle) ??
    users.find((user) => (user.username ?? "").toLowerCase() === lower) ??
    users.find((user) => user.name.toLowerCase() === lower) ??
    null
  );
}

export async function countUsers(): Promise<number> {
  return (await readUsers()).length;
}

export type CreateUserInput = {
  username: string;
  password: string;
  name?: string;
  email?: string;
};

export async function createCredentialsUser(
  input: CreateUserInput,
  role: UserRole = "user",
): Promise<StoredUser> {
  const users = await readUsers();
  const username = input.username.trim();
  if (!USERNAME_RE.test(username)) {
    throw new Error(USERNAME_RULE);
  }
  if (typeof input.password !== "string" || input.password.length < 8) {
    throw new Error("Password must be at least 8 characters");
  }
  if (users.some((user) => (user.username ?? "").toLowerCase() === username.toLowerCase())) {
    throw new Error("That username is already taken");
  }
  const passwordHash = await bcrypt.hash(input.password, 10);
  const now = new Date().toISOString();
  const user: StoredUser = {
    id: crypto.randomUUID(),
    username,
    name: (input.name ?? "").trim() || username,
    avatar: "",
    email: (input.email ?? "").trim() || null,
    passwordHash,
    role,
    provider: "credentials",
    createdAt: now,
    lastLoginAt: null,
  };
  await writeUsers([...users, user]);
  return user;
}

export async function upsertOidcUser(input: {
  subject: string;
  email: string | null;
  name: string | null;
}): Promise<StoredUser> {
  const users = await readUsers();
  const existing =
    users.find((user) => user.provider === "oidc" && user.username === input.subject) ??
    (input.email ? users.find((user) => user.email?.toLowerCase() === input.email!.toLowerCase()) : null);
  if (existing) {
    if (!existing.lastLoginAt) {
      existing.lastLoginAt = new Date().toISOString();
      await writeUsers(users);
    }
    return existing;
  }
  const now = new Date().toISOString();
  const user: StoredUser = {
    id: crypto.randomUUID(),
    username: input.subject,
    name: input.name || input.email || "User",
    avatar: "",
    email: input.email,
    passwordHash: null,
    role: "user",
    provider: "oidc",
    createdAt: now,
    lastLoginAt: now,
  };
  await writeUsers([...users, user]);
  return user;
}

export async function verifyPassword(
  user: StoredUser,
  password: string,
): Promise<boolean> {
  if (!user.passwordHash) return false;
  try {
    return await bcrypt.compare(password, user.passwordHash);
  } catch {
    return false;
  }
}

export async function markLogin(id: string): Promise<void> {
  const users = await readUsers();
  const user = users.find((entry) => entry.id === id);
  if (!user) return;
  user.lastLoginAt = new Date().toISOString();
  await writeUsers(users);
}

/** The wiki must always keep at least one admin account. */
function keepsAnAdmin(
  users: StoredUser[],
  id: string,
  role: UserRole,
): boolean {
  if (role === "admin") return true;
  const target = users.find((entry) => entry.id === id);
  if (!target || target.role !== "admin") return true;
  return users.some((entry) => entry.id !== id && entry.role === "admin");
}

export async function updateUserRole(id: string, role: UserRole): Promise<void> {
  const users = await readUsers();
  const user = users.find((entry) => entry.id === id);
  if (!user) throw new Error("User not found");
  const next: UserRole = role === "admin" ? "admin" : "user";
  if (!keepsAnAdmin(users, id, next)) {
    throw new Error("You cannot remove the last admin");
  }
  user.role = next;
  await writeUsers(users);
}

export type UpdateUserInput = {
  username?: string;
  name?: string;
  avatar?: string | null;
  email?: string | null;
  role?: UserRole;
  password?: string;
};

/** Avatars live in the uploads folder, never at an arbitrary address. */
const AVATAR_RE = /^\/media\/avatars\/[A-Za-z0-9._-]+$/;

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const USERNAME_RULE = "Username must be 3-32 characters (letters, numbers, . _ -)";

/** Change a name, email, role or password. Returns the safe account. */
export async function updateUser(
  id: string,
  input: UpdateUserInput,
): Promise<SafeUser> {
  const users = await readUsers();
  const user = users.find((entry) => entry.id === id);
  if (!user) throw new Error("User not found");

  if (input.name !== undefined) {
    const name = String(input.name).trim().slice(0, 80);
    if (!name) throw new Error("A name is required");
    user.name = name;
  }
  if (input.username !== undefined) {
    const username = String(input.username).trim();
    if (!USERNAME_RE.test(username)) {
      throw new Error(USERNAME_RULE);
    }
    if (user.provider !== "credentials") {
      throw new Error("SSO accounts take their username from the provider");
    }
    if (
      users.some(
        (entry) =>
          entry.id !== id &&
          (entry.username ?? "").toLowerCase() === username.toLowerCase(),
      )
    ) {
      throw new Error("That username is already taken");
    }
    user.username = username;
  }
  if (input.avatar !== undefined) {
    const avatar = input.avatar === null ? "" : String(input.avatar).trim();
    if (avatar && !AVATAR_RE.test(avatar)) {
      throw new Error("Upload a photo instead of linking one");
    }
    user.avatar = avatar;
  }
  if (input.email !== undefined) {
    const email = input.email === null ? "" : String(input.email).trim();
    if (email && !EMAIL_RE.test(email)) {
      throw new Error("That email address is not valid");
    }
    if (
      email &&
      users.some(
        (entry) =>
          entry.id !== id &&
          (entry.email ?? "").toLowerCase() === email.toLowerCase(),
      )
    ) {
      throw new Error("That email address is already in use");
    }
    user.email = email || null;
  }
  if (input.role !== undefined) {
    const role: UserRole = input.role === "admin" ? "admin" : "user";
    if (!keepsAnAdmin(users, id, role)) {
      throw new Error("You cannot remove the last admin");
    }
    user.role = role;
  }
  if (input.password !== undefined) {
    const password = String(input.password);
    if (password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }
    if (user.provider !== "credentials") {
      throw new Error("SSO accounts do not have a password to change");
    }
    user.passwordHash = await bcrypt.hash(password, 10);
  }

  await writeUsers(users);
  return toSafeUser(user);
}

export async function deleteUser(id: string): Promise<void> {
  const users = await readUsers();
  const remaining = users.filter((user) => user.id !== id);
  if (remaining.length === users.length) throw new Error("User not found");
  if (
    users.find((user) => user.id === id)?.role === "admin" &&
    !remaining.some((user) => user.role === "admin")
  ) {
    throw new Error("You cannot remove the last admin");
  }
  await writeUsers(remaining);
}

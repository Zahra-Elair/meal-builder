import "server-only";
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

// Simple, self-contained email + password auth:
//  * passwords hashed with scrypt + per-user random salt
//  * opaque random session token in an httpOnly cookie; only its SHA-256 is stored

export const SESSION_COOKIE = "mb_session";
export const SESSION_DAYS = 30;

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algo, saltB64, hashB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const tokenId = (token: string) => createHash("sha256").update(token).digest("hex");

export function createSession(db: DatabaseSync, userId: string): { token: string; expiresAt: Date } {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 86_400_000);
  db.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .run(tokenId(token), userId, now.toISOString(), expiresAt.toISOString());
  return { token, expiresAt };
}

export function userIdForToken(db: DatabaseSync, token: string | undefined): string | null {
  if (!token) return null;
  const row = db.prepare("SELECT user_id, expires_at FROM sessions WHERE id = ?").get(tokenId(token)) as
    | { user_id: string; expires_at: string }
    | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(tokenId(token));
    return null;
  }
  return row.user_id;
}

export function deleteSession(db: DatabaseSync, token: string | undefined) {
  if (token) db.prepare("DELETE FROM sessions WHERE id = ?").run(tokenId(token));
}

export class AuthError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export function normaliseEmail(email: string) {
  return email.trim().toLowerCase();
}

export function registerUser(db: DatabaseSync, input: { email: string; password: string; displayName?: string | null }): string {
  const email = normaliseEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError("Please enter a valid email address.");
  if (input.password.length < 8) throw new AuthError("Password must be at least 8 characters.");
  if (input.password.length > 200) throw new AuthError("Password is too long.");
  const exists = db.prepare("SELECT 1 FROM users WHERE email = ?").get(email);
  if (exists) throw new AuthError("An account with this email already exists.", 409);
  const id = randomUUID();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO users (id, email, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, email, hashPassword(input.password), input.displayName?.trim() || null, now);
  db.prepare("INSERT INTO profiles (user_id, targets_json, preferences_json, updated_at) VALUES (?, '{}', '{}', ?)").run(id, now);
  return id;
}

export function authenticate(db: DatabaseSync, emailRaw: string, password: string): string {
  const row = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(normaliseEmail(emailRaw)) as
    | { id: string; password_hash: string }
    | undefined;
  if (!row || !verifyPassword(password, row.password_hash)) throw new AuthError("Incorrect email or password.", 401);
  return row.id;
}

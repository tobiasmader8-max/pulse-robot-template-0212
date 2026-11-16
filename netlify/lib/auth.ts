import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Context } from "@netlify/functions";
import { HttpError, sql } from "./http";

const COOKIE = "sid";
const SESSION_DAYS = 30;

export interface User {
  id: string;
  email: string;
  username: string;
  is_admin: boolean;
}

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key))),
  );

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}:${(await derive(password, salt)).toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":").map((part) => Buffer.from(part, "base64"));
  if (!salt?.length || !hash?.length) return false;
  const candidate = await derive(password, salt);
  return candidate.length === hash.length && timingSafeEqual(candidate, hash);
}

/**
 * Sessions seen by this warm function instance. Saves one database round trip on
 * most requests; entries are short-lived so sign-outs and role changes apply quickly.
 */
const SESSION_CACHE_MS = 30_000;
const sessionCache = new Map<string, { user: User; until: number }>();

/** Drops cached sessions after an account change so the next request reads fresh data. */
export const forgetSessions = () => sessionCache.clear();

const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(context: Context, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await sql()`DELETE FROM sessions WHERE expires_at < now()`;
  await sql()`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (${tokenHash(token)}, ${userId}, ${expires})`;
  context.cookies.set({
    name: COOKIE,
    value: token,
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    path: "/",
    expires,
  });
}

export async function endSession(context: Context) {
  const token = context.cookies.get(COOKIE);
  if (token) {
    sessionCache.delete(tokenHash(token));
    await sql()`DELETE FROM sessions WHERE token_hash = ${tokenHash(token)}`;
  }
  context.cookies.delete({ name: COOKIE, path: "/" });
}

export async function currentUser(context: Context): Promise<User | null> {
  const token = context.cookies.get(COOKIE);
  if (!token) return null;
  const hash = tokenHash(token);
  const cached = sessionCache.get(hash);
  if (cached && cached.until > Date.now()) return cached.user;
  const rows = await sql()<User>`
    SELECT u.id, u.email, u.username, u.is_admin
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${hash} AND s.expires_at > now()`;
  const user = rows[0] ?? null;
  if (sessionCache.size > 500) sessionCache.clear();
  if (user) sessionCache.set(hash, { user, until: Date.now() + SESSION_CACHE_MS });
  else sessionCache.delete(hash);
  return user;
}

export async function requireUser(context: Context) {
  const user = await currentUser(context);
  if (!user) throw new HttpError(401, "Bitte melde dich an.");
  return user;
}

export async function requireAdmin(context: Context) {
  const user = await requireUser(context);
  if (!user.is_admin) throw new HttpError(403, "Nur für Admins.");
  return user;
}

/** Signs out every other device of this user, e.g. after a password change. */
export async function endOtherSessions(context: Context, userId: string) {
  const token = context.cookies.get(COOKIE);
  await sql()`DELETE FROM sessions WHERE user_id = ${userId} AND token_hash <> ${token ? tokenHash(token) : ""}`;
  forgetSessions();
}

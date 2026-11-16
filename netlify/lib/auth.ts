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
  if (token) await sql()`DELETE FROM sessions WHERE token_hash = ${tokenHash(token)}`;
  context.cookies.delete({ name: COOKIE, path: "/" });
}

export async function currentUser(context: Context): Promise<User | null> {
  const token = context.cookies.get(COOKIE);
  if (!token) return null;
  const rows = await sql()<User>`
    SELECT u.id, u.email, u.username, u.is_admin
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash(token)} AND s.expires_at > now()`;
  return rows[0] ?? null;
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

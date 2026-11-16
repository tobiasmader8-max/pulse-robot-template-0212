import type { Config } from "@netlify/functions";
import {
  currentUser,
  endOtherSessions,
  endSession,
  forgetSessions,
  hashPassword,
  requireUser,
  startSession,
  verifyPassword,
  type User,
} from "../lib/auth";
import { HttpError, body, handler, json, sql, text } from "../lib/http";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const newPassword = (value: unknown, label = "Das Passwort") => {
  const password = typeof value === "string" ? value : "";
  if (password.length < 8) throw new HttpError(400, `${label} braucht mindestens 8 Zeichen.`);
  if (password.length > 200) throw new HttpError(400, `${label} ist zu lang.`);
  return password;
};

/** Confirms the signed-in user's current password before a sensitive change. */
async function confirmPassword(userId: string, value: unknown) {
  const rows = await sql()<{ password_hash: string }>`SELECT password_hash FROM users WHERE id = ${userId}`;
  const ok = typeof value === "string" && rows[0] && (await verifyPassword(value, rows[0].password_hash));
  if (!ok) throw new HttpError(403, "Das aktuelle Passwort stimmt nicht.");
}

const credentials = (data: Record<string, unknown>) => {
  const email = text(data.email, "E-Mail", 254).toLowerCase();
  if (!EMAIL.test(email)) throw new HttpError(400, "Bitte gib eine gültige E-Mail-Adresse ein.");
  const password = typeof data.password === "string" ? data.password : "";
  if (password.length < 8) throw new HttpError(400, "Das Passwort braucht mindestens 8 Zeichen.");
  if (password.length > 200) throw new HttpError(400, "Das Passwort ist zu lang.");
  return { email, password };
};

export default handler(async (req, context) => {
  const action = new URL(req.url).pathname.split("/").pop();

  if (req.method === "GET" && action === "me") {
    return json({ user: await currentUser(context) });
  }

  // ---- account self-service (signed in)
  if (action === "profile" && req.method === "PUT") {
    const user = await requireUser(context);
    const username = text((await body(req)).username, "Benutzername", 30, 2);
    await sql()`UPDATE users SET username = ${username} WHERE id = ${user.id}`;
    forgetSessions();
    return json({ user: { ...user, username } });
  }
  if (action === "password" && req.method === "PUT") {
    const user = await requireUser(context);
    const data = await body(req);
    await confirmPassword(user.id, data.current);
    const hash = await hashPassword(newPassword(data.next, "Das neue Passwort"));
    await sql()`UPDATE users SET password_hash = ${hash} WHERE id = ${user.id}`;
    await endOtherSessions(context, user.id);
    return json({ ok: true });
  }
  if (action === "account" && req.method === "DELETE") {
    const user = await requireUser(context);
    await confirmPassword(user.id, (await body(req)).password);
    // Logbook, likes and playlists go with the account; walls and boulders stay for everyone else.
    await sql()`DELETE FROM users WHERE id = ${user.id}`;
    await endSession(context);
    forgetSessions();
    return json({ ok: true });
  }

  if (req.method !== "POST") throw new HttpError(405, "Methode nicht erlaubt.");

  if (action === "logout") {
    await endSession(context);
    return json({ ok: true });
  }

  const data = await body(req);
  const { email, password } = credentials(data);

  if (action === "signup") {
    const username = text(data.username, "Benutzername", 30, 2);
    const rows = await sql()<User>`
      INSERT INTO users (email, username, password_hash, is_admin)
      VALUES (${email}, ${username}, ${await hashPassword(password)}, NOT EXISTS (SELECT 1 FROM users))
      ON CONFLICT (email) DO NOTHING
      RETURNING id, email, username, is_admin`;
    if (!rows[0]) throw new HttpError(409, "Für diese E-Mail gibt es bereits ein Konto.");
    await startSession(context, rows[0].id);
    return json({ user: rows[0] }, 201);
  }

  if (action === "login") {
    const rows = await sql()<User & { password_hash: string }>`
      SELECT id, email, username, is_admin, password_hash FROM users WHERE email = ${email}`;
    const found = rows[0];
    if (!found || !(await verifyPassword(password, found.password_hash))) {
      throw new HttpError(401, "E-Mail oder Passwort ist falsch.");
    }
    await startSession(context, found.id);
    const { password_hash: _hash, ...user } = found;
    return json({ user });
  }

  throw new HttpError(404, "Nicht gefunden.");
});

export const config: Config = {
  path: "/api/auth/*",
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
};

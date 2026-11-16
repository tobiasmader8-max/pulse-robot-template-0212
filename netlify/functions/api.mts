import { randomUUID } from "node:crypto";
import type { Config } from "@netlify/functions";
import { requireUser, type User } from "../lib/auth";
import { HttpError, body, handler, json, sql, text, uuid } from "../lib/http";
import { photos } from "../lib/photos";

const GRADES = new Set([
  "3", "4", "4+", "5", "5+", "6A", "6A+", "6B", "6B+", "6C", "6C+",
  "7A", "7A+", "7B", "7B+", "7C", "7C+", "8A", "8A+", "8B", "8B+", "8C",
]);
const HOLD_TYPES = new Set(["start", "hold", "foot", "top"]);
const STYLES = new Set(["flash", "top", "project"]);
const MAX_IMAGE = 4 * 1024 * 1024;
const MAX_THUMB = 400 * 1024;

// ------------------------------------------------------------------ queries

interface WallRow {
  id: string;
  image_key: string;
  created_by: string;
}

const withUrls = <T extends { image_key: string }>({ image_key, ...wall }: T) => ({
  ...wall,
  image_url: `/img/${image_key}/full`,
  thumb_url: `/img/${image_key}/thumb`,
});

const selectWalls = async (id: string | null) =>
  (
    await sql()<WallRow>`
      SELECT w.id, w.name, w.image_key, w.width, w.height, w.created_by, w.created_at,
             u.username AS creator_name,
             (SELECT count(*)::int FROM boulders b WHERE b.wall_id = w.id) AS boulder_count
      FROM walls w JOIN users u ON u.id = w.created_by
      WHERE ${id}::uuid IS NULL OR w.id = ${id}::uuid
      ORDER BY w.created_at DESC`
  ).map(withUrls);

const selectBoulders = (id: string | null, wallId: string | null) => sql()<{ id: string; created_by: string }>`
  SELECT b.id, b.wall_id, b.name, b.grade, b.description, b.holds, b.created_by, b.created_at,
         u.username AS creator_name,
         (SELECT count(*)::int FROM ascents a WHERE a.boulder_id = b.id) AS ascent_count
  FROM boulders b JOIN users u ON u.id = b.created_by
  WHERE (${id}::uuid IS NULL OR b.id = ${id}::uuid)
    AND (${wallId}::uuid IS NULL OR b.wall_id = ${wallId}::uuid)
  ORDER BY b.created_at DESC`;

const selectAscents = (boulderId: string | null, userId: string | null) => sql()`
  SELECT a.id, a.boulder_id, a.user_id, a.style, a.attempts, a.notes, a.created_at,
         to_char(a.climbed_at, 'YYYY-MM-DD') AS climbed_at,
         u.username AS user_name,
         json_build_object('id', b.id, 'name', b.name, 'grade', b.grade, 'wall_id', b.wall_id) AS boulder
  FROM ascents a
  JOIN users u ON u.id = a.user_id
  JOIN boulders b ON b.id = a.boulder_id
  WHERE (${boulderId}::uuid IS NULL OR a.boulder_id = ${boulderId}::uuid)
    AND (${userId}::uuid IS NULL OR a.user_id = ${userId}::uuid)
  ORDER BY a.climbed_at DESC, a.created_at DESC`;

function one<T>(rows: T[], what: string) {
  if (!rows[0]) throw new HttpError(404, `${what} nicht gefunden.`);
  return rows[0];
}

// --------------------------------------------------------------- validation

const unit = (v: unknown) => typeof v === "number" && v >= 0 && v <= 1;

function parseHolds(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) throw new HttpError(400, "Markiere mindestens einen Griff.");
  if (value.length > 300) throw new HttpError(400, "Zu viele Ringe (maximal 300).");
  return value.map((h) => {
    const ok =
      h && typeof h === "object" && typeof h.id === "string" && h.id.length <= 40 &&
      unit(h.x) && unit(h.y) && typeof h.r === "number" && h.r > 0 && h.r <= 0.5 && HOLD_TYPES.has(h.type) &&
      (h.n === undefined || (Number.isInteger(h.n) && h.n > 0 && h.n < 1000));
    if (!ok) throw new HttpError(400, "Ungültige Griffdaten.");
    return { id: h.id, x: h.x, y: h.y, r: h.r, type: h.type, ...(h.n === undefined ? {} : { n: h.n }) };
  });
}

function parseBoulder(data: Record<string, unknown>) {
  if (typeof data.grade !== "string" || !GRADES.has(data.grade)) throw new HttpError(400, "Ungültiger Grad.");
  return {
    name: text(data.name, "Name", 80),
    grade: data.grade,
    description: text(data.description ?? "", "Beschreibung", 500, 0),
    holds: JSON.stringify(parseHolds(data.holds)),
  };
}

function jpeg(value: unknown, max: number) {
  if (typeof value !== "string" || value.length === 0) throw new HttpError(400, "Das Foto fehlt.");
  if (value.length > max * 1.4) throw new HttpError(413, "Das Foto ist zu groß.");
  const data = Buffer.from(value, "base64");
  if (data.length > max) throw new HttpError(413, "Das Foto ist zu groß.");
  if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) throw new HttpError(400, "Das Foto muss ein JPEG sein.");
  return new Blob([data], { type: "image/jpeg" });
}

const dimension = (n: unknown) => {
  if (typeof n !== "number" || !Number.isInteger(n) || n < 50 || n > 10000) throw new HttpError(400, "Ungültige Bildgröße.");
  return n;
};

// ------------------------------------------------------------------- routes

async function walls(req: Request, user: User, id?: string) {
  if (!id) {
    if (req.method === "GET") return json(await selectWalls(null));
    if (req.method === "POST") {
      const data = await body(req);
      const name = text(data.name, "Name der Wand", 80);
      const width = dimension(data.width);
      const height = dimension(data.height);
      const image = jpeg(data.image, MAX_IMAGE);
      const thumb = jpeg(data.thumb, MAX_THUMB);
      const key = randomUUID();
      await Promise.all([photos().set(`${key}/full`, image), photos().set(`${key}/thumb`, thumb)]);
      const rows = await sql()<{ id: string }>`
        INSERT INTO walls (name, image_key, width, height, created_by)
        VALUES (${name}, ${key}, ${width}, ${height}, ${user.id}) RETURNING id`;
      return json(one(await selectWalls(rows[0].id), "Wand"), 201);
    }
  } else {
    uuid(id, "Wand");
    if (req.method === "GET") return json(one(await selectWalls(id), "Wand"));
    if (req.method === "DELETE") {
      const rows = await sql()<WallRow>`
        DELETE FROM walls WHERE id = ${id} AND created_by = ${user.id} RETURNING image_key`;
      if (!rows[0]) throw new HttpError(403, "Nur wer die Wand hochgeladen hat, kann sie löschen.");
      const key = rows[0].image_key;
      await Promise.all([photos().delete(`${key}/full`), photos().delete(`${key}/thumb`)]);
      return json({ ok: true });
    }
  }
  throw new HttpError(405, "Methode nicht erlaubt.");
}

async function boulders(req: Request, user: User, id?: string, sub?: string) {
  if (!id && req.method === "POST") {
    const data = await body(req);
    const wallId = uuid(data.wall_id, "Wand");
    const b = parseBoulder(data);
    one(await sql()`SELECT 1 FROM walls WHERE id = ${wallId}`, "Wand");
    const rows = await sql()<{ id: string }>`
      INSERT INTO boulders (wall_id, name, grade, description, holds, created_by)
      VALUES (${wallId}, ${b.name}, ${b.grade}, ${b.description}, ${b.holds}::jsonb, ${user.id}) RETURNING id`;
    return json(one(await selectBoulders(rows[0].id, null), "Boulder"), 201);
  }
  if (id) {
    uuid(id, "Boulder");
    if (sub === "ascents" && req.method === "GET") return json(await selectAscents(id, null));
    if (!sub && req.method === "GET") return json(one(await selectBoulders(id, null), "Boulder"));
    if (!sub && req.method === "PUT") {
      const b = parseBoulder(await body(req));
      const rows = await sql()`
        UPDATE boulders SET name = ${b.name}, grade = ${b.grade}, description = ${b.description}, holds = ${b.holds}::jsonb
        WHERE id = ${id} AND created_by = ${user.id} RETURNING id`;
      if (!rows[0]) throw new HttpError(403, "Du kannst nur deine eigenen Boulder bearbeiten.");
      return json(one(await selectBoulders(id, null), "Boulder"));
    }
    if (!sub && req.method === "DELETE") {
      const rows = await sql()`DELETE FROM boulders WHERE id = ${id} AND created_by = ${user.id} RETURNING id`;
      if (!rows[0]) throw new HttpError(403, "Du kannst nur deine eigenen Boulder löschen.");
      return json({ ok: true });
    }
  }
  throw new HttpError(405, "Methode nicht erlaubt.");
}

async function ascents(req: Request, user: User, id?: string) {
  if (id === "mine" && req.method === "GET") return json(await selectAscents(null, user.id));
  if (!id && req.method === "POST") {
    const data = await body(req);
    const boulderId = uuid(data.boulder_id, "Boulder");
    if (typeof data.style !== "string" || !STYLES.has(data.style)) throw new HttpError(400, "Ungültige Art der Begehung.");
    const attempts = data.attempts ?? null;
    if (attempts !== null && !(Number.isInteger(attempts) && (attempts as number) > 0 && (attempts as number) < 1000)) {
      throw new HttpError(400, "Ungültige Anzahl Versuche.");
    }
    const date = typeof data.climbed_at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.climbed_at) ? data.climbed_at : "";
    if (!date || Number.isNaN(Date.parse(date))) throw new HttpError(400, "Ungültiges Datum.");
    const notes = text(data.notes ?? "", "Notiz", 500, 0);
    one(await sql()`SELECT 1 FROM boulders WHERE id = ${boulderId}`, "Boulder");
    await sql()`
      INSERT INTO ascents (boulder_id, user_id, style, attempts, notes, climbed_at)
      VALUES (${boulderId}, ${user.id}, ${data.style}, ${attempts as number | null}, ${notes}, ${date}::date)`;
    return json({ ok: true }, 201);
  }
  if (id && req.method === "DELETE") {
    uuid(id);
    await sql()`DELETE FROM ascents WHERE id = ${id} AND user_id = ${user.id}`;
    return json({ ok: true });
  }
  throw new HttpError(405, "Methode nicht erlaubt.");
}

export default handler(async (req, context) => {
  const user = await requireUser(context);
  const [, , resource, id, sub] = new URL(req.url).pathname.split("/");
  if (resource === "walls" && sub === "boulders" && req.method === "GET") {
    return json(await selectBoulders(null, uuid(id, "Wand")));
  }
  if (resource === "walls" && !sub) return walls(req, user, id);
  if (resource === "boulders") return boulders(req, user, id, sub);
  if (resource === "ascents" && !sub) return ascents(req, user, id);
  throw new HttpError(404, "Nicht gefunden.");
});

export const config: Config = { path: "/api/*", excludedPath: "/api/auth/*" };

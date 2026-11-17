import { randomUUID } from "node:crypto";
import type { Config } from "@netlify/functions";
import { forgetSessions, hashPassword, requireUser, type User } from "../lib/auth";
import { HttpError, body, handler, json, sql, text, uuid } from "../lib/http";
import { photos } from "../lib/photos";

const GRADE_LIST = [
  "3", "4", "4+", "5", "5+", "6A", "6A+", "6B", "6B+", "6C", "6C+",
  "7A", "7A+", "7B", "7B+", "7C", "7C+", "8A", "8A+", "8B", "8B+", "8C",
];
const GRADES = new Set(GRADE_LIST);
const HOLD_TYPES = new Set(["start", "hold", "foot", "top"]);
const STYLES = new Set(["flash", "top", "project"]);
const KINDS = new Set(["max", "tokt", "endurance"]);
const MAX_IMAGE = 4 * 1024 * 1024;
const MAX_THUMB = 400 * 1024;
/** Grade suggestions needed before the displayed grade follows the community. */
const MIN_GRADE_VOTES = 3;

// ------------------------------------------------------------------ queries

interface Owned {
  id: string;
  created_by: string | null;
}
interface WallRow extends Owned {
  image_key: string;
}

const GONE = "Gelöschtes Konto";

const withUrls = <T extends { image_key: string }>({ image_key, ...wall }: T) => ({
  ...wall,
  image_url: `/img/${image_key}/full`,
  thumb_url: `/img/${image_key}/thumb`,
});

/** Site admins manage everything; gym admins manage their own gym. */
async function canManageGym(user: User, gymId: string) {
  if (user.is_admin) return true;
  const rows = await sql()`SELECT 1 FROM gym_admins WHERE gym_id = ${gymId} AND user_id = ${user.id}`;
  return rows.length > 0;
}

async function requireGymManager(user: User, gymId: string, what: string) {
  if (!(await canManageGym(user, gymId))) throw new HttpError(403, `${what} dürfen nur Admins dieser Halle.`);
}

const selectGyms = (user: User, id: string | null) => sql()<Owned>`
  SELECT g.id, g.name, g.location, g.created_by, g.created_at,
         coalesce(u.username, ${GONE}) AS creator_name,
         (SELECT count(*)::int FROM walls w WHERE w.gym_id = g.id) AS wall_count,
         (SELECT count(*)::int FROM boulders b JOIN walls w ON w.id = b.wall_id WHERE w.gym_id = g.id) AS boulder_count,
         (${user.is_admin}::boolean OR EXISTS
            (SELECT 1 FROM gym_admins ga WHERE ga.gym_id = g.id AND ga.user_id = ${user.id}::uuid)) AS can_manage
  FROM gyms g LEFT JOIN users u ON u.id = g.created_by
  WHERE ${id}::uuid IS NULL OR g.id = ${id}::uuid
  ORDER BY g.name ASC`;

/** `shapes` adds the wall's hold outlines, which are large and only needed for editing. */
const selectWalls = async (user: User, id: string | null, gymId: string | null, shapes = false) =>
  (
    await sql()<WallRow>`
      SELECT w.id, w.gym_id, w.name, w.image_key, w.width, w.height, w.created_by, w.created_at,
             g.name AS gym_name, g.location AS gym_location,
             coalesce(u.username, ${GONE}) AS creator_name,
             (SELECT count(*)::int FROM boulders b WHERE b.wall_id = w.id) AS boulder_count,
             jsonb_array_length(w.hold_shapes) AS shape_count,
             CASE WHEN ${shapes}::boolean THEN w.hold_shapes END AS hold_shapes,
             (${user.is_admin}::boolean OR EXISTS
                (SELECT 1 FROM gym_admins ga WHERE ga.gym_id = w.gym_id AND ga.user_id = ${user.id}::uuid)) AS can_manage
      FROM walls w JOIN gyms g ON g.id = w.gym_id LEFT JOIN users u ON u.id = w.created_by
      WHERE (${id}::uuid IS NULL OR w.id = ${id}::uuid)
        AND (${gymId}::uuid IS NULL OR w.gym_id = ${gymId}::uuid)
      ORDER BY w.created_at ASC`
  ).map(withUrls);

interface BoulderFilter {
  id?: string;
  wallId?: string;
  likedBy?: string;
  playlistId?: string;
}

interface BoulderRow extends Owned {
  wall_id: string;
  grade: string | null;
  grade_votes: string[];
}

/** The grade most loggers agree on, once enough of them have suggested one. */
function communityGrade(votes: string[]) {
  const ranks = votes.map((g) => GRADE_LIST.indexOf(g)).filter((i) => i >= 0).sort((a, b) => a - b);
  if (ranks.length < MIN_GRADE_VOTES) return null;
  return GRADE_LIST[ranks[Math.floor((ranks.length - 1) / 2)]];
}

const selectBoulders = async (user: User, f: BoulderFilter = {}) => {
  const id = f.id ?? null;
  const wallId = f.wallId ?? null;
  const likedBy = f.likedBy ?? null;
  const playlistId = f.playlistId ?? null;
  const rows = await sql()<BoulderRow>`
    SELECT b.id, b.wall_id, b.name, b.grade, b.kind, b.match_allowed, b.description, b.holds,
           b.created_by, b.created_at,
           coalesce(u.username, ${GONE}) AS creator_name,
           w.name AS wall_name, w.gym_id, g.name AS gym_name,
           (SELECT count(*)::int FROM ascents a WHERE a.boulder_id = b.id AND a.style <> 'project') AS ascent_count,
           (SELECT count(*)::int FROM likes l WHERE l.boulder_id = b.id) AS like_count,
           EXISTS (SELECT 1 FROM likes l WHERE l.boulder_id = b.id AND l.user_id = ${user.id}::uuid) AS liked,
           (SELECT round(avg(a.rating), 1)::float FROM ascents a WHERE a.boulder_id = b.id AND a.rating IS NOT NULL) AS rating_avg,
           (SELECT count(*)::int FROM ascents a WHERE a.boulder_id = b.id AND a.rating IS NOT NULL) AS rating_count,
           (SELECT coalesce(json_agg(v.suggested_grade), '[]'::json)
              FROM (SELECT DISTINCT ON (a.user_id) a.suggested_grade
                    FROM ascents a
                    WHERE a.boulder_id = b.id AND a.suggested_grade IS NOT NULL
                    ORDER BY a.user_id, a.created_at DESC) v) AS grade_votes,
           (${user.is_admin}::boolean OR EXISTS
              (SELECT 1 FROM gym_admins ga WHERE ga.gym_id = w.gym_id AND ga.user_id = ${user.id}::uuid)) AS can_moderate
    FROM boulders b
    JOIN walls w ON w.id = b.wall_id
    JOIN gyms g ON g.id = w.gym_id
    LEFT JOIN users u ON u.id = b.created_by
    WHERE (${id}::uuid IS NULL OR b.id = ${id}::uuid)
      AND (${wallId}::uuid IS NULL OR b.wall_id = ${wallId}::uuid)
      AND (${likedBy}::uuid IS NULL OR EXISTS
            (SELECT 1 FROM likes l WHERE l.boulder_id = b.id AND l.user_id = ${likedBy}::uuid))
      AND (${playlistId}::uuid IS NULL OR EXISTS
            (SELECT 1 FROM playlist_items p WHERE p.boulder_id = b.id AND p.playlist_id = ${playlistId}::uuid))
    ORDER BY b.created_at DESC`;
  return rows.map(({ grade_votes, ...b }) => {
    const voted = communityGrade(grade_votes);
    return {
      ...b,
      // `grade` is what the app shows; `set_grade` is what the setter chose.
      set_grade: b.grade,
      grade: voted ?? b.grade,
      grade_vote_count: grade_votes.length,
      grade_by_community: voted !== null && voted !== b.grade,
    };
  });
};

const selectAscents = (boulderId: string | null, userId: string | null) => sql()`
  SELECT a.id, a.boulder_id, a.user_id, a.style, a.attempts, a.notes, a.rating, a.suggested_grade, a.created_at,
         to_char(a.climbed_at, 'YYYY-MM-DD') AS climbed_at,
         u.username AS user_name,
         json_build_object('id', b.id, 'name', b.name, 'grade', b.grade, 'wall_id', b.wall_id) AS boulder
  FROM ascents a
  JOIN users u ON u.id = a.user_id
  JOIN boulders b ON b.id = a.boulder_id
  WHERE (${boulderId}::uuid IS NULL OR a.boulder_id = ${boulderId}::uuid)
    AND (${userId}::uuid IS NULL OR a.user_id = ${userId}::uuid)
  ORDER BY a.climbed_at DESC, a.created_at DESC`;

/** Playlists of one user; `contains` tells whether the given boulder is in each. */
const selectPlaylists = (userId: string, boulderId: string | null, id: string | null = null) => sql()<{ id: string }>`
  SELECT p.id, p.name, p.created_at,
         (SELECT count(*)::int FROM playlist_items i WHERE i.playlist_id = p.id) AS item_count,
         EXISTS (SELECT 1 FROM playlist_items i WHERE i.playlist_id = p.id AND i.boulder_id = ${boulderId}::uuid) AS contains
  FROM playlists p
  WHERE p.user_id = ${userId}::uuid AND (${id}::uuid IS NULL OR p.id = ${id}::uuid)
  ORDER BY p.created_at ASC`;

function one<T>(rows: T[], what: string) {
  if (!rows[0]) throw new HttpError(404, `${what} nicht gefunden.`);
  return rows[0];
}

const removePhotos = (keys: string[]) =>
  Promise.all(keys.flatMap((key) => [photos().delete(`${key}/full`), photos().delete(`${key}/thumb`)]));

// --------------------------------------------------------------- validation

const unit = (v: unknown) => typeof v === "number" && v >= 0 && v <= 1;
const round4 = (v: number) => Math.round(v * 10000) / 10000;

/** A polygon as [[x, y], ...] with coordinates from 0 to 1. */
function parsePoints(value: unknown) {
  const ok =
    Array.isArray(value) && value.length >= 3 && value.length <= 120 &&
    value.every((p) => Array.isArray(p) && p.length === 2 && unit(p[0]) && unit(p[1]));
  if (!ok) throw new HttpError(400, "Ungültiger Griff-Umriss.");
  return (value as number[][]).map(([x, y]) => [round4(x), round4(y)]);
}

function parseShapes(value: unknown) {
  if (!Array.isArray(value) || value.length > 800) throw new HttpError(400, "Zu viele Griff-Umrisse (maximal 800).");
  return value.map((shape) => {
    if (!shape || typeof shape !== "object" || typeof shape.id !== "string" || shape.id.length > 40) {
      throw new HttpError(400, "Ungültiger Griff-Umriss.");
    }
    return { id: shape.id, pts: parsePoints(shape.pts) };
  });
}

function parseHolds(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) throw new HttpError(400, "Markiere mindestens einen Griff.");
  if (value.length > 300) throw new HttpError(400, "Zu viele Griffe (maximal 300).");
  return value.map((h) => {
    const ok =
      h && typeof h === "object" && typeof h.id === "string" && h.id.length <= 40 &&
      unit(h.x) && unit(h.y) && typeof h.r === "number" && h.r > 0 && h.r <= 0.5 && HOLD_TYPES.has(h.type) &&
      (h.type2 === undefined || (HOLD_TYPES.has(h.type2) && h.type2 !== h.type)) &&
      (h.n === undefined || (Number.isInteger(h.n) && h.n > 0 && h.n < 1000));
    if (!ok) throw new HttpError(400, "Ungültige Griffdaten.");
    return {
      id: h.id, x: h.x, y: h.y, r: h.r, type: h.type,
      ...(h.type2 === undefined ? {} : { type2: h.type2 }),
      ...(h.n === undefined ? {} : { n: h.n }),
      ...(h.pts === undefined ? {} : { pts: parsePoints(h.pts) }),
    };
  });
}

function parseBoulder(data: Record<string, unknown>) {
  // No grade means the boulder is an open project.
  const grade = data.grade ?? null;
  if (grade !== null && (typeof grade !== "string" || !GRADES.has(grade))) throw new HttpError(400, "Ungültiger Grad.");
  const kind = data.kind ?? null;
  if (kind !== null && (typeof kind !== "string" || !KINDS.has(kind))) throw new HttpError(400, "Ungültige Boulder-Art.");
  return {
    name: text(data.name, "Name", 80),
    grade: grade as string | null,
    kind: kind as string | null,
    matchAllowed: data.match_allowed !== false,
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

const notAllowed = () => new HttpError(405, "Methode nicht erlaubt.");

const gymOfWall = async (wallId: string) =>
  one(await sql()<{ gym_id: string }>`SELECT gym_id FROM walls WHERE id = ${wallId}`, "Wand").gym_id;

const gymOfBoulder = async (boulderId: string) =>
  one(
    await sql()<{ gym_id: string }>`
      SELECT w.gym_id FROM boulders b JOIN walls w ON w.id = b.wall_id WHERE b.id = ${boulderId}`,
    "Boulder",
  ).gym_id;

async function gyms(req: Request, user: User, id?: string, sub?: string, subId?: string) {
  if (!id) {
    if (req.method === "GET") return json(await selectGyms(user, null));
    if (req.method === "POST") {
      const data = await body(req);
      const rows = await sql()<{ id: string }>`
        INSERT INTO gyms (name, location, created_by)
        VALUES (${text(data.name, "Name der Halle", 80)}, ${text(data.location ?? "", "Ort", 80, 0)}, ${user.id})
        RETURNING id`;
      // Whoever opens a gym looks after it.
      await sql()`INSERT INTO gym_admins (gym_id, user_id) VALUES (${rows[0].id}, ${user.id}) ON CONFLICT DO NOTHING`;
      return json(one(await selectGyms(user, rows[0].id), "Halle"), 201);
    }
    throw notAllowed();
  }
  uuid(id, "Halle");
  if (sub === "walls" && req.method === "GET") return json(await selectWalls(user, null, id));
  if (sub === "admins") {
    // Only the site admin decides who manages a gym.
    if (!user.is_admin) throw new HttpError(403, "Nur für Admins.");
    if (!subId && req.method === "GET") {
      return json(await sql()`
        SELECT u.id, u.username, u.email FROM gym_admins ga JOIN users u ON u.id = ga.user_id
        WHERE ga.gym_id = ${id} ORDER BY u.username`);
    }
    if (subId && (req.method === "PUT" || req.method === "DELETE")) {
      uuid(subId, "Konto");
      if (req.method === "PUT") {
        one(await sql()`SELECT 1 FROM users WHERE id = ${subId}`, "Konto");
        one(await sql()`SELECT 1 FROM gyms WHERE id = ${id}`, "Halle");
        await sql()`INSERT INTO gym_admins (gym_id, user_id) VALUES (${id}, ${subId}) ON CONFLICT DO NOTHING`;
      } else {
        await sql()`DELETE FROM gym_admins WHERE gym_id = ${id} AND user_id = ${subId}`;
      }
      return json({ ok: true });
    }
    throw notAllowed();
  }
  if (!sub && req.method === "GET") return json(one(await selectGyms(user, id), "Halle"));
  if (!sub && req.method === "PUT") {
    await requireGymManager(user, id, "Hallen bearbeiten");
    const data = await body(req);
    const rows = await sql()`
      UPDATE gyms SET name = ${text(data.name, "Name der Halle", 80)}, location = ${text(data.location ?? "", "Ort", 80, 0)}
      WHERE id = ${id} RETURNING id`;
    one(rows, "Halle");
    return json(one(await selectGyms(user, id), "Halle"));
  }
  if (!sub && req.method === "DELETE") {
    if (!user.is_admin) throw new HttpError(403, "Hallen können nur Admins löschen.");
    const keys = await sql()<WallRow>`SELECT image_key FROM walls WHERE gym_id = ${id}`;
    await sql()`DELETE FROM gyms WHERE id = ${id}`;
    await removePhotos(keys.map((k) => k.image_key));
    return json({ ok: true });
  }
  throw notAllowed();
}

async function walls(req: Request, user: User, id?: string, sub?: string) {
  if (!id && req.method === "POST") {
    const data = await body(req);
    const gymId = uuid(data.gym_id, "Halle");
    const name = text(data.name, "Name der Wand", 80);
    const width = dimension(data.width);
    const height = dimension(data.height);
    const image = jpeg(data.image, MAX_IMAGE);
    const thumb = jpeg(data.thumb, MAX_THUMB);
    const shapes = JSON.stringify(parseShapes(data.hold_shapes ?? []));
    one(await sql()`SELECT 1 FROM gyms WHERE id = ${gymId}`, "Halle");
    await requireGymManager(user, gymId, "Wände anlegen");
    const key = randomUUID();
    await Promise.all([photos().set(`${key}/full`, image), photos().set(`${key}/thumb`, thumb)]);
    const rows = await sql()<{ id: string }>`
      INSERT INTO walls (gym_id, name, image_key, width, height, hold_shapes, created_by)
      VALUES (${gymId}, ${name}, ${key}, ${width}, ${height}, ${shapes}::jsonb, ${user.id}) RETURNING id`;
    return json(one(await selectWalls(user, rows[0].id, null), "Wand"), 201);
  }
  if (id) {
    uuid(id, "Wand");
    if (sub === "boulders" && req.method === "GET") return json(await selectBoulders(user, { wallId: id }));
    if (!sub && req.method === "GET") {
      const shapes = new URL(req.url).searchParams.get("shapes") === "1";
      return json(one(await selectWalls(user, id, null, shapes), "Wand"));
    }
    if (!sub && req.method === "PUT") {
      await requireGymManager(user, await gymOfWall(id), "Wände bearbeiten");
      const data = await body(req);
      if (data.name !== undefined) {
        await sql()`UPDATE walls SET name = ${text(data.name, "Name der Wand", 80)} WHERE id = ${id}`;
      }
      if (data.hold_shapes !== undefined) {
        // Boulders keep their own copy of each outline, so changing the wall never alters them.
        await sql()`UPDATE walls SET hold_shapes = ${JSON.stringify(parseShapes(data.hold_shapes))}::jsonb WHERE id = ${id}`;
      }
      return json(one(await selectWalls(user, id, null), "Wand"));
    }
    if (!sub && req.method === "DELETE") {
      await requireGymManager(user, await gymOfWall(id), "Wände löschen");
      const rows = await sql()<WallRow>`DELETE FROM walls WHERE id = ${id} RETURNING image_key`;
      if (rows[0]) await removePhotos([rows[0].image_key]);
      return json({ ok: true });
    }
  }
  throw notAllowed();
}

async function boulders(req: Request, user: User, id?: string, sub?: string) {
  if (!id && req.method === "POST") {
    const data = await body(req);
    const wallId = uuid(data.wall_id, "Wand");
    const b = parseBoulder(data);
    one(await sql()`SELECT 1 FROM walls WHERE id = ${wallId}`, "Wand");
    const rows = await sql()<{ id: string }>`
      INSERT INTO boulders (wall_id, name, grade, kind, match_allowed, description, holds, created_by)
      VALUES (${wallId}, ${b.name}, ${b.grade}, ${b.kind}, ${b.matchAllowed}, ${b.description}, ${b.holds}::jsonb, ${user.id})
      RETURNING id`;
    return json(one(await selectBoulders(user, { id: rows[0].id }), "Boulder"), 201);
  }
  if (id) {
    uuid(id, "Boulder");
    if (sub === "ascents" && req.method === "GET") return json(await selectAscents(id, null));
    if (sub === "like" && (req.method === "PUT" || req.method === "DELETE")) {
      one(await sql()`SELECT 1 FROM boulders WHERE id = ${id}`, "Boulder");
      if (req.method === "PUT") {
        await sql()`INSERT INTO likes (user_id, boulder_id) VALUES (${user.id}, ${id}) ON CONFLICT DO NOTHING`;
      } else {
        await sql()`DELETE FROM likes WHERE user_id = ${user.id} AND boulder_id = ${id}`;
      }
      return json({ ok: true });
    }
    if (!sub && req.method === "GET") {
      const boulder = one(await selectBoulders(user, { id }), "Boulder");
      // The boulder page needs its wall too; sending both saves the client a second request.
      if (new URL(req.url).searchParams.get("with") !== "wall") return json(boulder);
      return json({ boulder, wall: one(await selectWalls(user, boulder.wall_id, null), "Wand") });
    }
    if (!sub && req.method === "PUT") {
      const b = parseBoulder(await body(req));
      const rows = await sql()`
        UPDATE boulders
        SET name = ${b.name}, grade = ${b.grade}, kind = ${b.kind}, match_allowed = ${b.matchAllowed},
            description = ${b.description}, holds = ${b.holds}::jsonb
        WHERE id = ${id} AND created_by = ${user.id} RETURNING id`;
      if (!rows[0]) throw new HttpError(403, "Du kannst nur deine eigenen Boulder bearbeiten.");
      return json(one(await selectBoulders(user, { id }), "Boulder"));
    }
    if (!sub && req.method === "DELETE") {
      const moderator = await canManageGym(user, await gymOfBoulder(id));
      const rows = await sql()`
        DELETE FROM boulders WHERE id = ${id} AND (created_by = ${user.id} OR ${moderator}::boolean) RETURNING id`;
      if (!rows[0]) throw new HttpError(403, "Du kannst nur deine eigenen Boulder löschen.");
      return json({ ok: true });
    }
  }
  throw notAllowed();
}

async function ascents(req: Request, user: User, id?: string, sub?: string) {
  if (id === "mine" && !sub && req.method === "GET") return json(await selectAscents(null, user.id));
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
    const notes = text(data.notes ?? "", "Kommentar", 500, 0);
    const rating = data.rating ?? null;
    if (rating !== null && !(Number.isInteger(rating) && (rating as number) >= 1 && (rating as number) <= 5)) {
      throw new HttpError(400, "Die Bewertung geht von 1 bis 5 Sternen.");
    }
    const suggested = data.suggested_grade ?? null;
    if (suggested !== null && (typeof suggested !== "string" || !GRADES.has(suggested))) {
      throw new HttpError(400, "Ungültiger Grad-Vorschlag.");
    }
    one(await sql()`SELECT 1 FROM boulders WHERE id = ${boulderId}`, "Boulder");
    await sql()`
      INSERT INTO ascents (boulder_id, user_id, style, attempts, notes, rating, suggested_grade, climbed_at)
      VALUES (${boulderId}, ${user.id}, ${data.style}, ${attempts as number | null}, ${notes},
              ${rating as number | null}, ${suggested as string | null}, ${date}::date)`;
    return json({ ok: true }, 201);
  }
  if (id && sub === "feedback" && req.method === "DELETE") {
    // Moderation: remove comment, rating and grade suggestion but keep the logbook entry.
    uuid(id);
    const row = one(await sql()<{ boulder_id: string }>`SELECT boulder_id FROM ascents WHERE id = ${id}`, "Eintrag");
    await requireGymManager(user, await gymOfBoulder(row.boulder_id), "Kommentare und Bewertungen entfernen");
    await sql()`UPDATE ascents SET notes = '', rating = NULL, suggested_grade = NULL WHERE id = ${id}`;
    return json({ ok: true });
  }
  if (id && !sub && req.method === "DELETE") {
    uuid(id);
    await sql()`DELETE FROM ascents WHERE id = ${id} AND user_id = ${user.id}`;
    return json({ ok: true });
  }
  throw notAllowed();
}

async function playlists(req: Request, user: User, id?: string, sub?: string, boulderId?: string) {
  if (!id) {
    if (req.method === "GET") {
      const boulder = new URL(req.url).searchParams.get("boulder");
      return json(await selectPlaylists(user.id, boulder ? uuid(boulder, "Boulder") : null));
    }
    if (req.method === "POST") {
      const name = text((await body(req)).name, "Name der Playlist", 60);
      const rows = await sql()<{ id: string }>`
        INSERT INTO playlists (user_id, name) VALUES (${user.id}, ${name}) RETURNING id`;
      return json(one(await selectPlaylists(user.id, null, rows[0].id), "Playlist"), 201);
    }
    throw notAllowed();
  }
  uuid(id, "Playlist");
  const playlist = one(await selectPlaylists(user.id, null, id), "Playlist");
  if (!sub && req.method === "GET") {
    return json({ ...playlist, boulders: await selectBoulders(user, { playlistId: id }) });
  }
  if (!sub && req.method === "DELETE") {
    await sql()`DELETE FROM playlists WHERE id = ${id} AND user_id = ${user.id}`;
    return json({ ok: true });
  }
  if (sub === "items" && boulderId && (req.method === "PUT" || req.method === "DELETE")) {
    uuid(boulderId, "Boulder");
    if (req.method === "PUT") {
      one(await sql()`SELECT 1 FROM boulders WHERE id = ${boulderId}`, "Boulder");
      await sql()`INSERT INTO playlist_items (playlist_id, boulder_id) VALUES (${id}, ${boulderId}) ON CONFLICT DO NOTHING`;
    } else {
      await sql()`DELETE FROM playlist_items WHERE playlist_id = ${id} AND boulder_id = ${boulderId}`;
    }
    return json({ ok: true });
  }
  throw notAllowed();
}

async function admin(req: Request, user: User, section?: string, id?: string) {
  if (!user.is_admin) throw new HttpError(403, "Nur für Admins.");
  if (section === "overview" && req.method === "GET") {
    const users = await sql()`
      SELECT u.id, u.email, u.username, u.is_admin, u.created_at,
             (SELECT count(*)::int FROM boulders b WHERE b.created_by = u.id) AS boulder_count,
             (SELECT count(*)::int FROM ascents a WHERE a.user_id = u.id) AS ascent_count
      FROM users u ORDER BY u.created_at ASC`;
    const gymAdmins = await sql()<{ gym_id: string; user_id: string }>`SELECT gym_id, user_id FROM gym_admins`;
    const gymList = (await selectGyms(user, null)).map((g) => ({
      ...g,
      admin_ids: gymAdmins.filter((a) => a.gym_id === g.id).map((a) => a.user_id),
    }));
    return json({ users, gyms: gymList, boulders: await selectBoulders(user) });
  }
  if (section === "boulders" && id && req.method === "PUT") {
    // Hands a boulder to another account, e.g. when it was set on someone else's phone.
    uuid(id, "Boulder");
    const owner = (await body(req)).created_by;
    if (typeof owner !== "string") throw new HttpError(400, "Wähle ein Konto aus.");
    uuid(owner, "Konto");
    one(await sql()`SELECT id FROM users WHERE id = ${owner}`, "Konto");
    one(await sql()`UPDATE boulders SET created_by = ${owner} WHERE id = ${id} RETURNING id`, "Boulder");
    return json({ ok: true });
  }
  if (section === "users" && id) {
    uuid(id, "Konto");
    if (id === user.id) throw new HttpError(400, "Dein eigenes Konto kannst du hier nicht ändern.");
    if (req.method === "DELETE") {
      await sql()`DELETE FROM users WHERE id = ${id}`;
      forgetSessions();
      return json({ ok: true });
    }
    if (req.method === "PUT") {
      const data = await body(req);
      if (data.password !== undefined) {
        // Help for someone who is locked out: the admin sets a temporary password.
        const password = typeof data.password === "string" ? data.password : "";
        if (password.length < 8 || password.length > 200) throw new HttpError(400, "Das Passwort braucht mindestens 8 Zeichen.");
        const rows = await sql()`UPDATE users SET password_hash = ${await hashPassword(password)} WHERE id = ${id} RETURNING id`;
        one(rows, "Konto");
        await sql()`DELETE FROM sessions WHERE user_id = ${id}`;
      } else {
        await sql()`UPDATE users SET is_admin = ${data.is_admin === true} WHERE id = ${id}`;
      }
      forgetSessions();
      return json({ ok: true });
    }
  }
  throw notAllowed();
}

export default handler(async (req, context) => {
  const user = await requireUser(context);
  const [, , resource, id, sub, subId] = new URL(req.url).pathname.split("/");
  if (resource === "gyms") return gyms(req, user, id, sub, subId);
  if (resource === "walls") return walls(req, user, id, sub);
  if (resource === "boulders") return boulders(req, user, id, sub);
  if (resource === "ascents") return ascents(req, user, id, sub);
  if (resource === "likes" && !id && req.method === "GET") return json(await selectBoulders(user, { likedBy: user.id }));
  if (resource === "playlists") return playlists(req, user, id, sub, subId);
  if (resource === "admin") return admin(req, user, id, sub);
  throw new HttpError(404, "Nicht gefunden.");
});

export const config: Config = { path: "/api/*", excludedPath: "/api/auth/*" };

import type { Api, ApiUser, Ascent, Boulder, Wall } from "../types";

/**
 * Demo backend used when no Supabase project is configured.
 * Everything lives in this browser's IndexedDB — nothing is shared between devices.
 */

const SESSION_KEY = "spraylog-demo-user";

interface UserRow extends ApiUser {
  password: string;
}
type WallRow = Omit<Wall, "image_url" | "creator_name" | "boulder_count">;
type BoulderRow = Omit<Boulder, "creator_name" | "ascent_count">;
type AscentRow = Omit<Ascent, "user_name" | "boulder">;

let dbPromise: Promise<IDBDatabase> | null = null;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("spraylog-demo", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const store = (await db()).transaction("kv", mode).objectStore("kv");
  return new Promise((resolve, reject) => {
    const req = fn(store);
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}
const get = async <T>(key: string, fallback: T) => (await run<T | undefined>("readonly", (s) => s.get(key))) ?? fallback;
const set = (key: string, value: unknown) => run<void>("readwrite", (s) => s.put(value, key));
const del = (key: string) => run<void>("readwrite", (s) => s.delete(key));

const now = () => new Date().toISOString();

export function createLocalApi(): Api {
  const listeners = new Set<(u: ApiUser | null) => void>();
  const urls = new Map<string, string>();

  const users = () => get<UserRow[]>("users", []);
  const walls = () => get<WallRow[]>("walls", []);
  const boulders = () => get<BoulderRow[]>("boulders", []);
  const ascents = () => get<AscentRow[]>("ascents", []);

  const publicUser = ({ id, email, username }: UserRow): ApiUser => ({ id, email, username });

  const currentUser = async () => {
    const id = localStorage.getItem(SESSION_KEY);
    const row = id ? (await users()).find((u) => u.id === id) : undefined;
    return row ? publicUser(row) : null;
  };
  const requireUser = async () => {
    const user = await currentUser();
    if (!user) throw new Error("Bitte melde dich an.");
    return user;
  };
  const setSession = (user: ApiUser | null) => {
    if (user) localStorage.setItem(SESSION_KEY, user.id);
    else localStorage.removeItem(SESSION_KEY);
    listeners.forEach((cb) => cb(user));
  };

  const imageUrl = async (wallId: string) => {
    let url = urls.get(wallId);
    if (!url) {
      const blob = await get<Blob | null>(`img:${wallId}`, null);
      url = blob ? URL.createObjectURL(blob) : "";
      urls.set(wallId, url);
    }
    return url;
  };

  const nameOf = (list: UserRow[], id: string) => list.find((u) => u.id === id)?.username ?? "Unbekannt";

  const toWall = async (w: WallRow, us: UserRow[], bs: BoulderRow[]): Promise<Wall> => ({
    ...w,
    image_url: await imageUrl(w.id),
    creator_name: nameOf(us, w.created_by),
    boulder_count: bs.filter((b) => b.wall_id === w.id).length,
  });
  const toBoulder = (b: BoulderRow, us: UserRow[], as: AscentRow[]): Boulder => ({
    ...b,
    creator_name: nameOf(us, b.created_by),
    ascent_count: as.filter((a) => a.boulder_id === b.id).length,
  });

  const byNewest = <T extends { created_at: string }>(a: T, b: T) => b.created_at.localeCompare(a.created_at);
  const byClimbed = (a: AscentRow, b: AscentRow) =>
    b.climbed_at.localeCompare(a.climbed_at) || b.created_at.localeCompare(a.created_at);

  return {
    mode: "local",

    getUser: currentUser,
    onAuthChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async signIn(email, password) {
      const row = (await users()).find((u) => u.email === email.toLowerCase() && u.password === password);
      if (!row) throw new Error("E-Mail oder Passwort ist falsch.");
      setSession(publicUser(row));
    },
    async signUp(email, password, username) {
      const all = await users();
      if (all.some((u) => u.email === email.toLowerCase())) {
        throw new Error("Für diese E-Mail gibt es bereits ein Konto.");
      }
      const row: UserRow = { id: crypto.randomUUID(), email: email.toLowerCase(), username, password };
      await set("users", [...all, row]);
      setSession(publicUser(row));
      return { confirmEmail: false };
    },
    async signOut() {
      setSession(null);
    },

    async listWalls() {
      const [ws, us, bs] = await Promise.all([walls(), users(), boulders()]);
      return Promise.all(ws.sort(byNewest).map((w) => toWall(w, us, bs)));
    },
    async getWall(id) {
      const [ws, us, bs] = await Promise.all([walls(), users(), boulders()]);
      const w = ws.find((x) => x.id === id);
      if (!w) throw new Error("Wand nicht gefunden.");
      return toWall(w, us, bs);
    },
    async createWall({ name, image, width, height }) {
      const user = await requireUser();
      const row: WallRow = { id: crypto.randomUUID(), name, width, height, created_by: user.id, created_at: now() };
      await set(`img:${row.id}`, image);
      await set("walls", [...(await walls()), row]);
      return toWall(row, await users(), []);
    },
    async deleteWall(id) {
      const gone = new Set((await boulders()).filter((b) => b.wall_id === id).map((b) => b.id));
      await set("walls", (await walls()).filter((w) => w.id !== id));
      await set("boulders", (await boulders()).filter((b) => b.wall_id !== id));
      await set("ascents", (await ascents()).filter((a) => !gone.has(a.boulder_id)));
      await del(`img:${id}`);
    },

    async listBoulders(wallId) {
      const [bs, us, as] = await Promise.all([boulders(), users(), ascents()]);
      return bs
        .filter((b) => b.wall_id === wallId)
        .sort(byNewest)
        .map((b) => toBoulder(b, us, as));
    },
    async getBoulder(id) {
      const [bs, us, as] = await Promise.all([boulders(), users(), ascents()]);
      const b = bs.find((x) => x.id === id);
      if (!b) throw new Error("Boulder nicht gefunden.");
      return toBoulder(b, us, as);
    },
    async saveBoulder({ id, ...fields }) {
      const user = await requireUser();
      const all = await boulders();
      const existing = id ? all.find((b) => b.id === id) : undefined;
      const row: BoulderRow = existing
        ? { ...existing, ...fields }
        : { id: crypto.randomUUID(), ...fields, created_by: user.id, created_at: now() };
      await set("boulders", existing ? all.map((b) => (b.id === row.id ? row : b)) : [...all, row]);
      return toBoulder(row, await users(), await ascents());
    },
    async deleteBoulder(id) {
      await set("boulders", (await boulders()).filter((b) => b.id !== id));
      await set("ascents", (await ascents()).filter((a) => a.boulder_id !== id));
    },

    async listAscents(boulderId) {
      const [as, us] = await Promise.all([ascents(), users()]);
      return as
        .filter((a) => a.boulder_id === boulderId)
        .sort(byClimbed)
        .map((a) => ({ ...a, user_name: nameOf(us, a.user_id) }));
    },
    async listMyAscents() {
      const user = await requireUser();
      const [as, bs] = await Promise.all([ascents(), boulders()]);
      return as
        .filter((a) => a.user_id === user.id)
        .sort(byClimbed)
        .map((a) => {
          const b = bs.find((x) => x.id === a.boulder_id);
          return {
            ...a,
            user_name: user.username,
            boulder: b && { id: b.id, name: b.name, grade: b.grade, wall_id: b.wall_id },
          };
        });
    },
    async logAscent(input) {
      const user = await requireUser();
      const row: AscentRow = { id: crypto.randomUUID(), ...input, user_id: user.id, created_at: now() };
      await set("ascents", [...(await ascents()), row]);
    },
    async deleteAscent(id) {
      await set("ascents", (await ascents()).filter((a) => a.id !== id));
    },
  };
}

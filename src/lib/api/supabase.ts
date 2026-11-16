import { createClient, type User } from "@supabase/supabase-js";
import type { Api, ApiUser, Ascent, Boulder, Wall } from "../types";

const BUCKET = "walls";

type Counted = { count: number }[] | null;
type Named = { username: string } | null;
interface WallRow extends Omit<Wall, "image_url" | "creator_name" | "boulder_count"> {
  image_path: string;
  profiles: Named;
  boulders: Counted;
}
interface BoulderRow extends Omit<Boulder, "creator_name" | "ascent_count"> {
  profiles: Named;
  ascents: Counted;
}
interface AscentRow extends Omit<Ascent, "user_name" | "boulder"> {
  profiles: Named;
  boulders?: Ascent["boulder"] | null;
}

const WALL_COLS = "*, profiles(username), boulders(count)";
const BOULDER_COLS = "*, profiles(username), ascents(count)";

const AUTH_ERRORS: Record<string, string> = {
  "Invalid login credentials": "E-Mail oder Passwort ist falsch.",
  "Email not confirmed": "Bitte bestätige zuerst deine E-Mail-Adresse.",
  "User already registered": "Für diese E-Mail gibt es bereits ein Konto.",
};

export function createSupabaseApi(url: string, anonKey: string): Api {
  const sb = createClient(url, anonKey);

  const fail = (error: { message: string }): never => {
    throw new Error(AUTH_ERRORS[error.message] ?? error.message);
  };

  const toUser = (u: User | null | undefined): ApiUser | null =>
    u
      ? {
          id: u.id,
          email: u.email ?? "",
          username: (u.user_metadata?.username as string) || u.email?.split("@")[0] || "Kletterer",
        }
      : null;

  const uid = async () => {
    const { data } = await sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new Error("Bitte melde dich an.");
    return id;
  };

  const toWall = (r: WallRow): Wall => {
    const { image_path, profiles, boulders, ...rest } = r;
    return {
      ...rest,
      image_url: sb.storage.from(BUCKET).getPublicUrl(image_path).data.publicUrl,
      creator_name: profiles?.username ?? "Unbekannt",
      boulder_count: boulders?.[0]?.count ?? 0,
    };
  };

  const toBoulder = (r: BoulderRow): Boulder => {
    const { profiles, ascents, ...rest } = r;
    return {
      ...rest,
      description: rest.description ?? "",
      holds: rest.holds ?? [],
      creator_name: profiles?.username ?? "Unbekannt",
      ascent_count: ascents?.[0]?.count ?? 0,
    };
  };

  const toAscent = (r: AscentRow): Ascent => {
    const { profiles, boulders, ...rest } = r;
    return {
      ...rest,
      notes: rest.notes ?? "",
      user_name: profiles?.username ?? "Unbekannt",
      boulder: boulders ?? undefined,
    };
  };

  return {
    mode: "supabase",

    async getUser() {
      const { data } = await sb.auth.getSession();
      return toUser(data.session?.user);
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_event, session) => cb(toUser(session?.user)));
      return () => data.subscription.unsubscribe();
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) fail(error);
    },
    async signUp(email, password, username) {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { username }, emailRedirectTo: window.location.origin },
      });
      if (error) fail(error);
      return { confirmEmail: !data.session };
    },
    async signOut() {
      await sb.auth.signOut();
    },

    async listWalls() {
      const { data, error } = await sb.from("walls").select(WALL_COLS).order("created_at", { ascending: false });
      if (error) fail(error);
      return (data as unknown as WallRow[]).map(toWall);
    },
    async getWall(id) {
      const { data, error } = await sb.from("walls").select(WALL_COLS).eq("id", id).single();
      if (error) fail(error);
      return toWall(data as unknown as WallRow);
    },
    async createWall({ name, image, width, height }) {
      const path = `${await uid()}/${crypto.randomUUID()}.jpg`;
      const up = await sb.storage
        .from(BUCKET)
        .upload(path, image, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (up.error) fail(up.error);
      const { data, error } = await sb
        .from("walls")
        .insert({ name, image_path: path, width, height })
        .select(WALL_COLS)
        .single();
      if (error) {
        await sb.storage.from(BUCKET).remove([path]);
        fail(error);
      }
      return toWall(data as unknown as WallRow);
    },
    async deleteWall(id) {
      const { data, error } = await sb.from("walls").delete().eq("id", id).select("image_path");
      if (error) fail(error);
      if (!data?.length) throw new Error("Nur wer die Wand hochgeladen hat, kann sie löschen.");
      await sb.storage.from(BUCKET).remove(data.map((r) => r.image_path as string));
    },

    async listBoulders(wallId) {
      const { data, error } = await sb
        .from("boulders")
        .select(BOULDER_COLS)
        .eq("wall_id", wallId)
        .order("created_at", { ascending: false });
      if (error) fail(error);
      return (data as unknown as BoulderRow[]).map(toBoulder);
    },
    async getBoulder(id) {
      const { data, error } = await sb.from("boulders").select(BOULDER_COLS).eq("id", id).single();
      if (error) fail(error);
      return toBoulder(data as unknown as BoulderRow);
    },
    async saveBoulder({ id, ...fields }) {
      const query = id
        ? sb.from("boulders").update(fields).eq("id", id)
        : sb.from("boulders").insert(fields);
      const { data, error } = await query.select(BOULDER_COLS).single();
      if (error) fail(error);
      return toBoulder(data as unknown as BoulderRow);
    },
    async deleteBoulder(id) {
      const { error } = await sb.from("boulders").delete().eq("id", id);
      if (error) fail(error);
    },

    async listAscents(boulderId) {
      const { data, error } = await sb
        .from("ascents")
        .select("*, profiles(username)")
        .eq("boulder_id", boulderId)
        .order("climbed_at", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) fail(error);
      return (data as unknown as AscentRow[]).map(toAscent);
    },
    async listMyAscents() {
      const { data, error } = await sb
        .from("ascents")
        .select("*, profiles(username), boulders(id, name, grade, wall_id)")
        .eq("user_id", await uid())
        .order("climbed_at", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) fail(error);
      return (data as unknown as AscentRow[]).map(toAscent);
    },
    async logAscent(input) {
      const { error } = await sb.from("ascents").insert(input);
      if (error) fail(error);
    },
    async deleteAscent(id) {
      const { error } = await sb.from("ascents").delete().eq("id", id);
      if (error) fail(error);
    },
  };
}

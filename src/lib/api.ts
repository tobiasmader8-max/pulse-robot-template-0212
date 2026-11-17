import type { AdminGym, AdminUser, Api, ApiUser, Ascent, Boulder, Gym, Playlist, Wall } from "./types";

const listeners = new Set<(user: ApiUser | null) => void>();
const notify = (user: ApiUser | null) => listeners.forEach((cb) => cb(user));

async function request<T>(path: string, init: RequestInit = {}, signedIn = true): Promise<T> {
  const isJson = typeof init.body === "string";
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      credentials: "same-origin",
      headers: isJson ? { "content-type": "application/json" } : undefined,
    });
  } catch {
    throw new Error("Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && signedIn) notify(null);
    if (res.status === 429) throw new Error("Zu viele Versuche. Bitte warte einen Moment.");
    throw new Error(data?.error ?? "Etwas ist schiefgelaufen.");
  }
  return data as T;
}

const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Das Foto konnte nicht gelesen werden."));
    reader.readAsDataURL(blob);
  });

const send = (method: string, data?: unknown): RequestInit => ({
  method,
  body: data === undefined ? undefined : JSON.stringify(data),
});

export const api: Api = {
  async getUser() {
    return (await request<{ user: ApiUser | null }>("/api/auth/me")).user;
  },
  onAuthChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
  async signIn(email, password) {
    notify((await request<{ user: ApiUser }>("/api/auth/login", send("POST", { email, password }), false)).user);
  },
  async signUp(email, password, username) {
    const body = send("POST", { email, password, username });
    notify((await request<{ user: ApiUser }>("/api/auth/signup", body, false)).user);
  },
  async updateUsername(username) {
    notify((await request<{ user: ApiUser }>("/api/auth/profile", send("PUT", { username }))).user);
  },
  async changePassword(current, next) {
    await request("/api/auth/password", send("PUT", { current, next }), false);
  },
  async deleteAccount(password) {
    await request("/api/auth/account", send("DELETE", { password }), false);
    notify(null);
  },
  async signOut() {
    await request("/api/auth/logout", send("POST")).catch(() => undefined);
    notify(null);
  },

  listGyms: () => request<Gym[]>("/api/gyms"),
  getGym: (id) => request<Gym>(`/api/gyms/${id}`),
  createGym: (input) => request<Gym>("/api/gyms", send("POST", input)),
  updateGym: (id, input) => request<Gym>(`/api/gyms/${id}`, send("PUT", input)),
  async deleteGym(id) {
    await request(`/api/gyms/${id}`, send("DELETE"));
  },

  listWalls: (gymId) => request<Wall[]>(`/api/gyms/${gymId}/walls`),
  getWall: (id) => request<Wall>(`/api/walls/${id}`),
  getWallShapes: (id) => request<Wall>(`/api/walls/${id}?shapes=1`),
  saveWallShapes: (id, shapes) => request<Wall>(`/api/walls/${id}`, send("PUT", { hold_shapes: shapes })),
  async createWall({ image, thumb, ...fields }) {
    const [imageData, thumbData] = await Promise.all([base64(image), base64(thumb)]);
    return request<Wall>("/api/walls", send("POST", { ...fields, image: imageData, thumb: thumbData }));
  },
  renameWall: (id, name) => request<Wall>(`/api/walls/${id}`, send("PUT", { name })),
  async deleteWall(id) {
    await request(`/api/walls/${id}`, send("DELETE"));
  },

  listBoulders: (wallId) => request<Boulder[]>(`/api/walls/${wallId}/boulders`),
  getBoulder: (id) => request<Boulder>(`/api/boulders/${id}`),
  getBoulderPage: (id) => request<{ boulder: Boulder; wall: Wall }>(`/api/boulders/${id}?with=wall`),
  saveBoulder: ({ id, ...fields }) =>
    id ? request<Boulder>(`/api/boulders/${id}`, send("PUT", fields)) : request<Boulder>("/api/boulders", send("POST", fields)),
  async deleteBoulder(id) {
    await request(`/api/boulders/${id}`, send("DELETE"));
  },

  listAscents: (boulderId) => request<Ascent[]>(`/api/boulders/${boulderId}/ascents`),
  listMyAscents: () => request<Ascent[]>("/api/ascents/mine"),
  async logAscent(input) {
    await request("/api/ascents", send("POST", input));
  },
  async removeFeedback(ascentId) {
    await request(`/api/ascents/${ascentId}/feedback`, send("DELETE"));
  },
  async deleteAscent(id) {
    await request(`/api/ascents/${id}`, send("DELETE"));
  },

  async setLiked(boulderId, liked) {
    await request(`/api/boulders/${boulderId}/like`, send(liked ? "PUT" : "DELETE"));
  },
  listLiked: () => request<Boulder[]>("/api/likes"),
  listPlaylists: (boulderId) => request<Playlist[]>(`/api/playlists${boulderId ? `?boulder=${boulderId}` : ""}`),
  getPlaylist: (id) => request<Playlist & { boulders: Boulder[] }>(`/api/playlists/${id}`),
  createPlaylist: (name) => request<Playlist>("/api/playlists", send("POST", { name })),
  async deletePlaylist(id) {
    await request(`/api/playlists/${id}`, send("DELETE"));
  },
  async setInPlaylist(playlistId, boulderId, included) {
    await request(`/api/playlists/${playlistId}/items/${boulderId}`, send(included ? "PUT" : "DELETE"));
  },

  adminOverview: () => request<{ users: AdminUser[]; gyms: AdminGym[]; boulders: Boulder[] }>("/api/admin/overview"),
  async adminSetGymAdmin(gymId, userId, isAdmin) {
    await request(`/api/gyms/${gymId}/admins/${userId}`, send(isAdmin ? "PUT" : "DELETE"));
  },
  async adminDeleteUser(id) {
    await request(`/api/admin/users/${id}`, send("DELETE"));
  },
  async adminSetPassword(id, password) {
    await request(`/api/admin/users/${id}`, send("PUT", { password }));
  },
  async adminSetCreator(boulderId, userId) {
    await request(`/api/admin/boulders/${boulderId}`, send("PUT", { created_by: userId }));
  },
  async adminSetAdmin(id, isAdmin) {
    await request(`/api/admin/users/${id}`, send("PUT", { is_admin: isAdmin }));
  },
};

import type { Api, ApiUser, Ascent, Boulder, Wall } from "./types";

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
  async signOut() {
    await request("/api/auth/logout", send("POST")).catch(() => undefined);
    notify(null);
  },

  listWalls: () => request<Wall[]>("/api/walls"),
  getWall: (id) => request<Wall>(`/api/walls/${id}`),
  async createWall({ name, image, thumb, width, height }) {
    const [imageData, thumbData] = await Promise.all([base64(image), base64(thumb)]);
    return request<Wall>("/api/walls", send("POST", { name, width, height, image: imageData, thumb: thumbData }));
  },
  async deleteWall(id) {
    await request(`/api/walls/${id}`, send("DELETE"));
  },

  listBoulders: (wallId) => request<Boulder[]>(`/api/walls/${wallId}/boulders`),
  getBoulder: (id) => request<Boulder>(`/api/boulders/${id}`),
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
  async deleteAscent(id) {
    await request(`/api/ascents/${id}`, send("DELETE"));
  },
};

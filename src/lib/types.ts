export type HoldType = "start" | "hold" | "foot" | "top";

/** x/y are 0..1 relative to image width/height, r is relative to image width. */
export interface Hold {
  id: string;
  x: number;
  y: number;
  r: number;
  type: HoldType;
  n?: number;
}

export interface Gym {
  id: string;
  name: string;
  location: string;
  created_by: string | null;
  creator_name: string;
  created_at: string;
  wall_count: number;
  boulder_count: number;
}

export interface Playlist {
  id: string;
  name: string;
  created_at: string;
  item_count: number;
  contains: boolean;
}

export interface AdminUser extends ApiUser {
  created_at: string;
  boulder_count: number;
  ascent_count: number;
}

export interface Wall {
  id: string;
  gym_id: string;
  gym_name: string;
  name: string;
  image_url: string;
  thumb_url: string;
  width: number;
  height: number;
  created_by: string | null;
  creator_name: string;
  created_at: string;
  boulder_count: number;
}

export interface Boulder {
  id: string;
  wall_id: string;
  name: string;
  grade: string;
  description: string;
  holds: Hold[];
  created_by: string | null;
  creator_name: string;
  created_at: string;
  ascent_count: number;
  wall_name: string;
  gym_name: string;
  like_count: number;
  liked: boolean;
}

export type AscentStyle = "flash" | "top" | "project";

export interface Ascent {
  id: string;
  boulder_id: string;
  user_id: string;
  user_name: string;
  style: AscentStyle;
  attempts: number | null;
  notes: string;
  climbed_at: string;
  created_at: string;
  boulder?: { id: string; name: string; grade: string; wall_id: string };
}

export interface ApiUser {
  id: string;
  email: string;
  username: string;
  is_admin: boolean;
}

export interface BoulderInput {
  id?: string;
  wall_id: string;
  name: string;
  grade: string;
  description: string;
  holds: Hold[];
}

export interface AscentInput {
  boulder_id: string;
  style: AscentStyle;
  attempts: number | null;
  notes: string;
  climbed_at: string;
}

export interface Api {
  getUser(): Promise<ApiUser | null>;
  onAuthChange(cb: (user: ApiUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string, username: string): Promise<void>;
  signOut(): Promise<void>;
  updateUsername(username: string): Promise<void>;
  changePassword(current: string, next: string): Promise<void>;
  deleteAccount(password: string): Promise<void>;

  listGyms(): Promise<Gym[]>;
  getGym(id: string): Promise<Gym>;
  createGym(input: { name: string; location: string }): Promise<Gym>;
  updateGym(id: string, input: { name: string; location: string }): Promise<Gym>;
  deleteGym(id: string): Promise<void>;

  listWalls(gymId: string): Promise<Wall[]>;
  getWall(id: string): Promise<Wall>;
  createWall(input: {
    gym_id: string;
    name: string;
    image: Blob;
    thumb: Blob;
    width: number;
    height: number;
  }): Promise<Wall>;
  renameWall(id: string, name: string): Promise<Wall>;
  deleteWall(id: string): Promise<void>;

  listBoulders(wallId: string): Promise<Boulder[]>;
  getBoulder(id: string): Promise<Boulder>;
  /** Boulder together with its wall, in one request. */
  getBoulderPage(id: string): Promise<{ boulder: Boulder; wall: Wall }>;
  saveBoulder(input: BoulderInput): Promise<Boulder>;
  deleteBoulder(id: string): Promise<void>;

  listAscents(boulderId: string): Promise<Ascent[]>;
  listMyAscents(): Promise<Ascent[]>;
  logAscent(input: AscentInput): Promise<void>;
  deleteAscent(id: string): Promise<void>;

  setLiked(boulderId: string, liked: boolean): Promise<void>;
  listLiked(): Promise<Boulder[]>;
  listPlaylists(boulderId?: string): Promise<Playlist[]>;
  getPlaylist(id: string): Promise<Playlist & { boulders: Boulder[] }>;
  createPlaylist(name: string): Promise<Playlist>;
  deletePlaylist(id: string): Promise<void>;
  setInPlaylist(playlistId: string, boulderId: string, included: boolean): Promise<void>;

  adminOverview(): Promise<{ users: AdminUser[]; gyms: Gym[]; boulders: Boulder[] }>;
  adminDeleteUser(id: string): Promise<void>;
  adminSetAdmin(id: string, isAdmin: boolean): Promise<void>;
  adminSetPassword(id: string, password: string): Promise<void>;
}

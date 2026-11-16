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

export interface Wall {
  id: string;
  name: string;
  image_url: string;
  width: number;
  height: number;
  created_by: string;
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
  created_by: string;
  creator_name: string;
  created_at: string;
  ascent_count: number;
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
  mode: "supabase" | "local";
  getUser(): Promise<ApiUser | null>;
  onAuthChange(cb: (user: ApiUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string, username: string): Promise<{ confirmEmail: boolean }>;
  signOut(): Promise<void>;

  listWalls(): Promise<Wall[]>;
  getWall(id: string): Promise<Wall>;
  createWall(input: { name: string; image: Blob; width: number; height: number }): Promise<Wall>;
  deleteWall(id: string): Promise<void>;

  listBoulders(wallId: string): Promise<Boulder[]>;
  getBoulder(id: string): Promise<Boulder>;
  saveBoulder(input: BoulderInput): Promise<Boulder>;
  deleteBoulder(id: string): Promise<void>;

  listAscents(boulderId: string): Promise<Ascent[]>;
  listMyAscents(): Promise<Ascent[]>;
  logAscent(input: AscentInput): Promise<void>;
  deleteAscent(id: string): Promise<void>;
}

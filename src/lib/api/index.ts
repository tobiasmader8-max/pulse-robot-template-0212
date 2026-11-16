import type { Api } from "../types";
import { createLocalApi } from "./local";
import { createSupabaseApi } from "./supabase";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Supabase when configured, otherwise a device-local demo store. */
export const api: Api = url && anonKey ? createSupabaseApi(url, anonKey) : createLocalApi();

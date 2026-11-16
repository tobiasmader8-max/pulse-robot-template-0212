import type { Context } from "@netlify/functions";
import { getDatabase } from "@netlify/database";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let database: ReturnType<typeof getDatabase> | undefined;
export const sql = () => (database ??= getDatabase()).sql;

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuid = (value: unknown, what = "Eintrag") => {
  if (typeof value !== "string" || !UUID.test(value)) throw new HttpError(404, `${what} nicht gefunden.`);
  return value;
};

export const text = (value: unknown, label: string, max: number, min = 1) => {
  const s = typeof value === "string" ? value.trim() : "";
  if (s.length < min) throw new HttpError(400, `${label} fehlt.`);
  if (s.length > max) throw new HttpError(400, `${label} ist zu lang (maximal ${max} Zeichen).`);
  return s;
};

export async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const data = await req.json();
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {
    // handled below
  }
  throw new HttpError(400, "Ungültige Anfrage.");
}

/** Browsers send Origin on every state-changing request; reject foreign ones. */
function checkOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (!origin) return;
  const allowed = [new URL(req.url).host, req.headers.get("host"), req.headers.get("x-forwarded-host")];
  let host = "";
  try {
    host = new URL(origin).host;
  } catch {
    // treated as foreign
  }
  if (!allowed.includes(host)) throw new HttpError(403, "Anfrage nicht erlaubt.");
}

type Handler = (req: Request, context: Context) => Promise<Response>;

export const handler =
  (fn: Handler): Handler =>
  async (req, context) => {
    try {
      checkOrigin(req);
      return await fn(req, context);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Serverfehler. Bitte später erneut versuchen." }, 500);
    }
  };

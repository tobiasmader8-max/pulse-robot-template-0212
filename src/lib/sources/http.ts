export type ErrorKind = "offline" | "limit" | "notfound" | "auth" | "server";
export class SourceError extends Error {
  constructor(public kind: ErrorKind) {
    super(kind);
  }
}

export const errorText = (e: unknown) => {
  const kind = e instanceof SourceError ? e.kind : "server";
  return {
    offline: "Keine Verbindung zur Datenbank",
    limit: "Zu viele Anfragen, bitte in einer Minute noch einmal versuchen",
    auth: "Der USDA-Schlüssel wird nicht akzeptiert",
    notfound: "Nicht gefunden",
    server: "Die Datenbank antwortet gerade nicht",
  }[kind];
};

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const ctrl = new AbortController();
  const abort = () => ctrl.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort);
  const timer = setTimeout(abort, 12_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: "omit", referrerPolicy: "no-referrer" });
    if (res.status === 404) throw new SourceError("notfound");
    if (res.status === 401 || res.status === 403) throw new SourceError("auth");
    if (res.status === 429 || res.status === 503) throw new SourceError("limit");
    if (!res.ok) throw new SourceError("server");
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof SourceError || signal?.aborted) throw e;
    throw new SourceError(e instanceof SyntaxError ? "server" : "offline");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

/** Nicht negative Zahl oder undefined. */
export const num = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

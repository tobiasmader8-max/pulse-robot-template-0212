import type { Config } from "@netlify/functions";
import { requireUser } from "../lib/auth";
import { HttpError, handler } from "../lib/http";
import { photos } from "../lib/photos";

const KEY = /^[0-9a-f-]{36}\/(full|thumb)$/;

export default handler(async (_req, context) => {
  await requireUser(context);
  const key = `${context.params.id}/${context.params.size}`;
  if (!KEY.test(key)) throw new HttpError(404, "Bild nicht gefunden.");
  const data = await photos().get(key, { type: "stream" });
  if (!data) throw new HttpError(404, "Bild nicht gefunden.");
  return new Response(data, {
    headers: {
      "content-type": "image/jpeg",
      // Keys are never reused, so the browser may keep a photo forever.
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
});

export const config: Config = { path: "/img/:id/:size", method: "GET" };

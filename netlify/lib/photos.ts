import { getStore } from "@netlify/blobs";

export const photos = () => getStore({ name: "wall-photos", consistency: "strong" });

import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiError, aiOrder, estimate, estimateAny, loadModels, parseAnswer, sortModels, type AiId } from "@/lib/ai";
import { exportJson, importBackup, parseBackup } from "@/lib/backup";
import { db } from "@/lib/db";
import { ensureDefaults } from "@/lib/goal";

const good = '{"items":[{"name":"Reis","grams":180.4,"kcal":130,"protein":2.7,"carbs":28,"fat":0.3,"sugar":0.1,"satFat":0.1,"fiber":0.4,"salt":0}]}';
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const mock = (...answers: Response[]) => {
  const f = vi.fn<typeof fetch>();
  answers.forEach((a) => f.mockResolvedValueOnce(a));
  vi.stubGlobal("fetch", f);
  return { f, sent: (i = 0) => ({ url: String(f.mock.calls[i][0]), headers: f.mock.calls[i][1]!.headers as Record<string, string>, body: JSON.parse(String(f.mock.calls[i][1]!.body ?? "null")) }) };
};
const kind = (p: Promise<unknown>) => p.then(() => "ok", (e) => (e as AiError).kind);
afterEach(() => vi.unstubAllGlobals());

describe("Antworten lesen", () => {
  it("übernimmt Menge und Werte je 100 g", () => {
    expect(parseAnswer(good)[0]).toMatchObject({ name: "Reis", amount: 180, unit: "g", baseAmount: 100, base: { kcal: 130, carbs: 28, salt: 0 } });
  });
  it("findet das JSON zwischen Gedanken und Text", () => {
    expect(parseAnswer(`<think>{"items":1}</think>Hier:\n\`\`\`json\n${good}\n\`\`\``)).toHaveLength(1);
  });
  it("lässt unmögliche Werte weg statt sie zu übernehmen", () => {
    const [item] = parseAnswer('{"items":[{"name":"Öl","grams":10,"kcal":9000,"fat":"100","protein":-1}]}');
    expect(item.base).toEqual({ fat: 100 });
  });
  it("meldet unlesbare Antworten und erlaubt eine leere Liste", () => {
    for (const t of ["", "Kein Essen", '{"items":[{"name":"","grams":1}]}', '{"foo":1}']) expect(() => parseAnswer(t)).toThrow(AiError);
    expect(parseAnswer('{"items":[]}')).toEqual([]);
  });
});

describe("Anbieter", () => {
  it("Gemini", async () => {
    const m = mock(reply(200, { candidates: [{ content: { parts: [{ text: "denke", thought: true }, { text: good }] } }] }));
    expect(await estimate("gemini", { key: "k", model: "gemini-x" }, { jpeg: "QUJD", note: "mit Butter" })).toHaveLength(1);
    const { url, headers, body } = m.sent();
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-x:generateContent");
    expect(headers["x-goog-api-key"]).toBe("k");
    expect(body.contents[0].parts[0].inlineData).toEqual({ mimeType: "image/jpeg", data: "QUJD" });
    expect(body.contents[0].parts[1].text).toContain("mit Butter");
  });
  it("Gemini denkt kurz, ältere Modelle ohne diese Angabe", async () => {
    const m = mock(reply(400, { error: { message: "Thinking level is not supported" } }), reply(200, { candidates: [{ content: { parts: [{ text: good }] } }] }));
    expect(await estimate("gemini", { key: "k", model: "gemini-alt" }, { jpeg: "QUJD" })).toHaveLength(1);
    expect(m.sent(0).body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: "low" });
    expect(m.sent(1).body.generationConfig.thinkingConfig).toBeUndefined();
  });
  it.each([503, 429, 404])("Gemini wechselt bei %i auf ein anderes Flash-Modell", async (status) => {
    const models = ["gemini-flash-latest", "gemini-3.8-pro", "gemini-3.9-flash-preview", "gemini-3.7-flash", "gemini-3.8-flash-lite"].map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ["generateContent"] }));
    const m = mock(reply(status, {}), reply(200, { models }), reply(503, {}), reply(200, { candidates: [{ content: { parts: [{ text: good }] } }] }));
    expect(await estimate("gemini", { key: "k", model: "gemini-flash-latest" }, { jpeg: "QUJD" })).toHaveLength(1);
    expect([2, 3].map((i) => m.sent(i).url.split("/").pop())).toEqual(["gemini-3.8-flash-lite:generateContent", "gemini-3.7-flash:generateContent"]);
  });
  it("Gemini versucht bei falschem Schlüssel kein anderes Modell", async () => {
    const { f } = mock(reply(401, {}));
    expect(await kind(estimate("gemini", { key: "k", model: "m" }, { jpeg: "QUJD" }))).toBe("auth");
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("Claude", async () => {
    const m = mock(reply(200, { content: [{ type: "thinking", thinking: "" }, { type: "text", text: good }] }));
    expect(await estimate("anthropic", { key: "k", model: "c" }, { jpeg: "QUJD" })).toHaveLength(1);
    expect(m.sent().headers).toMatchObject({ "x-api-key": "k", "anthropic-dangerous-direct-browser-access": "true" });
    expect(m.sent().body.output_config.format.type).toBe("json_schema");
  });
  it.each(["groq", "openrouter", "openai"] as AiId[])("%s, auch ohne JSON-Modus", async (id) => {
    const m = mock(reply(400, { error: { message: "json mode not supported" } }), reply(200, { choices: [{ message: { content: good } }] }));
    expect(await estimate(id, { key: "k", model: "m" }, { jpeg: "QUJD" })).toHaveLength(1);
    expect(m.sent(0).headers.authorization).toBe("Bearer k");
    expect(m.sent(0).body.response_format).toBeDefined();
    expect(m.sent(1).body.response_format).toBeUndefined();
    expect(m.sent(1).body.messages[0].content[1].image_url.url).toBe("data:image/jpeg;base64,QUJD");
  });
  it("ordnet Fehler zu", async () => {
    const run = (r: Response) => { mock(r); return kind(loadModels("gemini", "k")); };
    expect(await run(reply(400, { error: { message: "x", details: [{ reason: "API_KEY_INVALID" }] } }))).toBe("auth");
    expect(await run(reply(401, {}))).toBe("auth");
    expect(await run(reply(429, {}))).toBe("limit");
    expect(await run(reply(404, {}))).toBe("model");
    expect(await run(reply(503, {}))).toBe("server");
    expect(await run(reply(200, { models: [] }))).toBe("model");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("net")));
    expect(await kind(loadModels("groq", "k"))).toBe("offline");
  });
  it("prüft den Schlüssel bei OpenRouter gesondert", async () => {
    mock(reply(401, {}));
    expect(await kind(loadModels("openrouter", "k"))).toBe("auth");
  });
});

describe("Modellauswahl", () => {
  const ids = (id: AiId, raw: unknown) => sortModels(id, raw).map((m) => m.id);
  const data = (...x: string[]) => ({ data: x.map((id) => ({ id })) });
  it("Gemini: nur Textmodelle, Flash zuerst", () => {
    const m = (n: string, how = "generateContent") => ({ name: `models/${n}`, supportedGenerationMethods: [how] });
    expect(ids("gemini", { models: [m("gemini-3.8-pro"), m("gemini-3.6-flash"), m("gemini-3.8-flash"), m("gemini-3.1-flash-image"), m("gemma-3"), m("gemini-embedding", "embedContent")] })).toEqual(["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.8-pro"]);
  });
  it("Groq: Bildmodelle zuerst, ohne Sprachmodelle für Ton", () => {
    expect(ids("groq", data("openai/gpt-oss-120b", "whisper-large-v3", "qwen/qwen3.6-27b", "qwen/qwen3.8-27b"))).toEqual(["qwen/qwen3.8-27b", "qwen/qwen3.6-27b", "openai/gpt-oss-120b"]);
  });
  it("OpenRouter: nur Bildeingabe, kostenlose zuerst", () => {
    const m = (id: string, ...input: string[]) => ({ id, name: id, architecture: { input_modalities: input, output_modalities: ["text"] } });
    expect(ids("openrouter", { data: [m("a/x", "text"), m("google/gemini-3.8-flash", "text", "image"), m("google/gemini-3.8-flash:batch", "image"), m("b/y:free", "image", "text"), m("google/gemma-4:free", "image")] })).toEqual(["google/gemma-4:free", "b/y:free", "google/gemini-3.8-flash"]);
  });
  it("OpenAI und Claude", () => {
    expect(ids("openai", data("gpt-6.3-astra", "gpt-5.6-luna", "gpt-6-luna", "gpt-6-luna-2026-09-01", "gpt-image-2", "whisper-1"))).toEqual(["gpt-6-luna", "gpt-5.6-luna", "gpt-6.3-astra"]);
    expect(ids("anthropic", data("claude-haiku-5-5", "claude-opus-5-5", "claude-opus-5-6"))[0]).toBe("claude-opus-5-6");
  });
});

it("Schlüssel stehen nicht im Backup und überleben das Einspielen", async () => {
  await ensureDefaults();
  const ai = { active: "groq" as const, keys: { groq: { key: "geheim-123", model: "m" } } };
  await db.settings.update("me", { ai, usdaKey: "geheim-456" });
  const json = await exportJson();
  expect(json).not.toContain("geheim");
  await importBackup(parseBackup(json)!);
  expect(await db.settings.get("me")).toMatchObject({ ai, usdaKey: "geheim-456" });
});

describe("Nächster Anbieter", () => {
  const k = { key: "k", model: "m" };
  const ai = { active: "groq" as const, keys: { gemini: k, groq: k, openai: k } };
  const ok = () => reply(200, { choices: [{ message: { content: good } }] });
  const go = async (signal = new AbortController().signal) => {
    const tried: AiId[] = [];
    const res = await estimateAny(ai, { jpeg: "QUJD" }, signal, (id) => tried.push(id));
    return { ...res, tried };
  };
  it("beginnt mit dem gewählten und nimmt nur eingerichtete", () => {
    expect(aiOrder(ai)).toEqual(["groq", "gemini", "openai"]);
    expect(aiOrder({ active: "anthropic", keys: { groq: k } })).toEqual(["groq"]);
    expect(aiOrder()).toEqual([]);
  });
  it("bleibt beim ersten, wenn er antwortet", async () => {
    const { f } = mock(ok());
    expect(await go()).toMatchObject({ id: "groq", failed: [], tried: ["groq"] });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("geht bei ungültigem Schlüssel und Limit weiter", async () => {
    mock(reply(401, {}), reply(429, {}), reply(200, { models: [] }), ok());
    const res = await go();
    expect(res).toMatchObject({ id: "openai", tried: ["groq", "gemini", "openai"] });
    expect(res.items).toHaveLength(1);
    expect(res.failed.map((x) => [x.id, (x.error as AiError).kind])).toEqual([["groq", "auth"], ["gemini", "limit"]]);
  });
  it("nennt alle Gründe, wenn keiner antwortet", async () => {
    mock(reply(401, {}), reply(503, {}), reply(200, { models: [] }), reply(429, {}));
    const res = await go();
    expect(res.items).toBeUndefined();
    expect(res.failed.map((x) => (x.error as AiError).kind)).toEqual(["auth", "server", "limit"]);
  });
  it("fragt nach einem Abbruch niemanden mehr", async () => {
    const ctrl = new AbortController();
    const f = vi.fn<typeof fetch>().mockImplementation(async () => { ctrl.abort(); throw new DOMException("x", "AbortError"); });
    vi.stubGlobal("fetch", f);
    await expect(go(ctrl.signal)).rejects.toBeDefined();
    expect(f).toHaveBeenCalledTimes(1);
  });
});

it("schickt eingefügten Text ohne Bild und lässt fehlende Werte weg", async () => {
  for (const [id, wrap] of [["gemini", (t: string) => ({ candidates: [{ content: { parts: [{ text: t }] } }] })], ["anthropic", (t: string) => ({ content: [{ text: t }] })], ["groq", (t: string) => ({ choices: [{ message: { content: t } }] })]] as const) {
    const { sent } = mock(reply(200, wrap('{"items":[{"name":"Döner","grams":350,"kcal":200,"protein":-1}]}')));
    expect((await estimate(id, { key: "k", model: "m" }, { text: "Döner 700 kcal" }))[0].base).toEqual({ kcal: 200 });
    const body = JSON.stringify(sent().body);
    expect(body).toContain("Döner 700 kcal");
    expect(body).not.toMatch(/image\/jpeg|image_url|"image"/);
  }
});

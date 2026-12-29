// Getrennt von ai.ts, damit der Start nicht den ganzen KI-Teil lädt.
export const AI_IDS = ["gemini", "groq", "openrouter", "openai", "anthropic"] as const;
export type AiId = (typeof AI_IDS)[number];
/** Zugangsdaten je Anbieter. Sie bleiben auf dem Gerät und kommen nicht ins Backup. */
export type AiConfig = { active?: AiId; keys: Partial<Record<AiId, { key: string; model: string }>> };

/** Eingerichtete Anbieter, der gewählte zuerst. */
export const aiOrder = (ai?: AiConfig): AiId[] =>
  AI_IDS.filter((x) => ai?.keys[x]).sort((a, b) => Number(b === ai?.active) - Number(a === ai?.active));

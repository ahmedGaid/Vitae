/**
 * Per-user LLM key storage. The key lives in `user_setting.prefs.llm` (jsonb) so
 * a user can bring their own key from the Settings UI — no env edit, no restart.
 * Resolution order: the user's stored key first, then the server env key
 * (resolveLlmConfig). Callers (chat, CV) degrade to grounded extractive output
 * when neither exists, so the app never hallucinates without a key.
 *
 * Local-first, single-user: the key is stored in the local Postgres as-is
 * (same posture as the GitHub PAT in `connection.accessToken`). It's only ever
 * sent to the user's chosen AI provider over TLS.
 */
import { eq } from "drizzle-orm";
import { userSetting } from "@/db/schema";
import type { Db } from "@/lib/user";
import {
  detectProvider,
  llmConfigFromKey,
  resolveLlmConfig,
  type LlmConfig,
  type LlmProvider,
} from "@/lib/llm";

type LlmPrefs = { apiKey?: string; provider?: LlmProvider };

export type LlmStatus = {
  configured: boolean;
  source: "user" | "env" | "none";
  provider: LlmProvider | null;
  masked: string | null;
};

/** Show enough of the key to recognize it, without leaking it. */
export function maskKey(key: string): string {
  const k = key.trim();
  if (k.length <= 10) return "••••";
  return `${k.slice(0, 5)}••••${k.slice(-4)}`;
}

async function readLlmPrefs(db: Db, userId: string): Promise<LlmPrefs> {
  const [row] = await db
    .select({ prefs: userSetting.prefs })
    .from(userSetting)
    .where(eq(userSetting.userId, userId));
  const prefs = (row?.prefs ?? {}) as Record<string, unknown>;
  return (prefs.llm ?? {}) as LlmPrefs;
}

/** The active LLM config for this user: their stored key, else the env key. */
export async function getUserLlmConfig(db: Db, userId: string): Promise<LlmConfig | null> {
  const llm = await readLlmPrefs(db, userId);
  if (llm.apiKey) {
    const cfg = llmConfigFromKey(llm.apiKey, llm.provider, process.env.VITAE_LLM_MODEL);
    if (cfg) return cfg;
  }
  return resolveLlmConfig();
}

/** Masked status for the Settings UI (never returns the raw key). */
export async function getUserLlmStatus(db: Db, userId: string): Promise<LlmStatus> {
  const llm = await readLlmPrefs(db, userId);
  if (llm.apiKey) {
    return {
      configured: true,
      source: "user",
      provider: llm.provider ?? detectProvider(llm.apiKey),
      masked: maskKey(llm.apiKey),
    };
  }
  const env = resolveLlmConfig();
  if (env) return { configured: true, source: "env", provider: env.provider, masked: null };
  return { configured: false, source: "none", provider: null, masked: null };
}

/** Store the user's key (merging into prefs); throws if the provider is unknown. */
export async function setUserLlmKey(
  db: Db,
  userId: string,
  key: string,
  providerOverride?: LlmProvider,
): Promise<LlmProvider> {
  const k = key.trim();
  const provider = providerOverride ?? detectProvider(k);
  if (!k || !provider) throw new Error("unrecognized-provider");
  await db.insert(userSetting).values({ userId }).onConflictDoNothing();
  const [row] = await db
    .select({ prefs: userSetting.prefs })
    .from(userSetting)
    .where(eq(userSetting.userId, userId));
  const prefs = { ...((row?.prefs ?? {}) as Record<string, unknown>), llm: { apiKey: k, provider } };
  await db.update(userSetting).set({ prefs, updatedAt: new Date() }).where(eq(userSetting.userId, userId));
  return provider;
}

/** Remove the stored key (falls back to env, if any). */
export async function clearUserLlmKey(db: Db, userId: string): Promise<void> {
  const [row] = await db
    .select({ prefs: userSetting.prefs })
    .from(userSetting)
    .where(eq(userSetting.userId, userId));
  if (!row) return;
  const prefs = { ...((row.prefs ?? {}) as Record<string, unknown>) };
  delete prefs.llm;
  await db.update(userSetting).set({ prefs, updatedAt: new Date() }).where(eq(userSetting.userId, userId));
}

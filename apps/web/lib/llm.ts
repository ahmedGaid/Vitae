/**
 * Cloud LLM adapter — the TypeScript counterpart of the Python worker's
 * reconstruct.py LLM lane. Picks a provider by which API key is set
 * (Groq → Anthropic → OpenAI), with exponential backoff on rate-limit /
 * transient errors. Used by /api/chat for career Q&A.
 *
 * The same egress discipline applies here as in the agent/worker: callers only
 * ever pass *derived* career facts (project names, descriptions, skills) — never
 * raw file bodies.
 */

export type LlmProvider = "groq" | "anthropic" | "openai";

export type LlmConfig = {
  provider: LlmProvider;
  model: string;
  key: string;
};

const DEFAULT_MODELS: Record<LlmProvider, string> = {
  groq: "llama-3.3-70b-versatile",
  anthropic: "claude-sonnet-4-6",
  openai: "gpt-4o-mini",
};

/**
 * Resolve the active provider from the environment, or null if no key is set
 * (callers degrade to an extractive, no-LLM answer so the feature still works
 * in dev without a key — and never hallucinates).
 */
export function resolveLlmConfig(env: NodeJS.ProcessEnv = process.env): LlmConfig | null {
  const override = env.VITAE_LLM_MODEL;
  if (env.GROQ_API_KEY) {
    return { provider: "groq", model: override || DEFAULT_MODELS.groq, key: env.GROQ_API_KEY };
  }
  if (env.ANTHROPIC_API_KEY) {
    return { provider: "anthropic", model: override || DEFAULT_MODELS.anthropic, key: env.ANTHROPIC_API_KEY };
  }
  if (env.OPENAI_API_KEY) {
    return { provider: "openai", model: override || DEFAULT_MODELS.openai, key: env.OPENAI_API_KEY };
  }
  return null;
}

// Provider detection by key prefix (sk-ant- before sk- so Anthropic wins).
const KEY_PREFIXES: { prefix: string; provider: LlmProvider }[] = [
  { prefix: "sk-ant-", provider: "anthropic" },
  { prefix: "gsk_", provider: "groq" },
  { prefix: "sk-", provider: "openai" },
];

/** Guess the provider from an API key's prefix; null if unrecognized. */
export function detectProvider(key: string): LlmProvider | null {
  const k = key.trim();
  for (const { prefix, provider } of KEY_PREFIXES) if (k.startsWith(prefix)) return provider;
  return null;
}

/** Build a config from a raw key (+ optional explicit provider / model). */
export function llmConfigFromKey(
  key: string,
  provider?: LlmProvider,
  override?: string,
): LlmConfig | null {
  const k = key.trim();
  const p = provider ?? detectProvider(k);
  if (!k || !p) return null;
  return { provider: p, model: override || DEFAULT_MODELS[p], key: k };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * fetch() with exponential backoff on 429/5xx. Groq's free tier 429s on bursts;
 * honoring Retry-After (or doubling the delay) keeps Q&A responsive.
 */
async function fetchRetry(
  url: string,
  init: RequestInit,
  { retries = 4, timeoutMs = 60_000 }: { retries?: number; timeoutMs?: number } = {},
): Promise<Response> {
  let delay = 2_000;
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { ...init, signal: ctrl.signal });
      if ([429, 500, 502, 503].includes(resp.status) && attempt < retries) {
        const ra = resp.headers.get("retry-after");
        const wait = ra && /^\d+(\.\d+)?$/.test(ra) ? Number(ra) * 1000 : delay;
        await sleep(Math.min(wait, 30_000));
        delay *= 2;
        continue;
      }
      if (!resp.ok) throw new Error(`LLM HTTP ${resp.status}: ${await resp.text()}`);
      return resp;
    } catch (err) {
      // AbortError / network error: retry with backoff, then give up.
      if (attempt < retries) {
        await sleep(Math.min(delay, 30_000));
        delay *= 2;
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

type ChatArgs = { system: string; user: string; maxTokens?: number; temperature?: number };

/**
 * Single-turn completion against the resolved provider. Returns the model's
 * text. Throws if no provider is configured or the call ultimately fails — the
 * caller decides how to degrade.
 */
export async function llmComplete(args: ChatArgs, cfg = resolveLlmConfig()): Promise<string> {
  if (!cfg) throw new Error("no LLM API key configured");
  const { provider, model, key } = cfg;
  const maxTokens = args.maxTokens ?? 700;
  const temperature = args.temperature ?? 0.2;
  const ua = "vitae-web/0.1"; // Cloudflare bans the default fetch UA on some hosts

  if (provider === "anthropic") {
    const resp = await fetchRetry("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
        "user-agent": ua,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system: args.system,
        messages: [{ role: "user", content: args.user }],
      }),
    });
    const data = await resp.json();
    return data.content?.[0]?.text ?? "";
  }

  // Groq + OpenAI share the OpenAI chat-completions shape.
  const url =
    provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://api.openai.com/v1/chat/completions";
  const resp = await fetchRetry(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      "user-agent": ua,
    },
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: args.system },
        { role: "user", content: args.user },
      ],
    }),
  });
  const data = await resp.json();
  return data.choices?.[0]?.message?.content ?? "";
}

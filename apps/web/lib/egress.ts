/**
 * Server-side egress guard (defense-in-depth for the spec's egress contract).
 *
 * The agent is supposed to send only DERIVED signals (metadata + a capped,
 * secret-scrubbed snippet) — never a raw file body. This guard rejects any
 * uploaded signal whose snippet exceeds the cap or that carries a field that
 * looks like full file content, so a buggy/old agent can't leak raw bodies.
 */

// Must match the agent's SNIPPET_CAP (vitae_agent/redact + scanner).
export const SNIPPET_CAP = 500;

// Keys that would imply a raw body slipped in.
const FORBIDDEN_KEYS = ["content", "body", "raw", "full", "filebytes", "bytes"];

export type IncomingSignal = {
  kind: string;
  source_path?: string | null;
  captured_at: string;
  dedupe_key: string;
  payload: Record<string, unknown>;
};

export type GuardResult = { ok: true } | { ok: false; reason: string };

export function checkSignal(sig: unknown): GuardResult {
  if (typeof sig !== "object" || sig === null) {
    return { ok: false, reason: "signal is not an object" };
  }
  const s = sig as Record<string, unknown>;
  if (typeof s.kind !== "string" || !s.kind) {
    return { ok: false, reason: "missing kind" };
  }
  if (typeof s.captured_at !== "string") {
    return { ok: false, reason: "missing captured_at" };
  }
  if (typeof s.dedupe_key !== "string" || !s.dedupe_key) {
    return { ok: false, reason: "missing dedupe_key" };
  }
  if (typeof s.payload !== "object" || s.payload === null) {
    return { ok: false, reason: "missing payload" };
  }
  const payload = s.payload as Record<string, unknown>;

  for (const key of Object.keys(payload)) {
    if (FORBIDDEN_KEYS.includes(key.toLowerCase())) {
      return { ok: false, reason: `forbidden field in payload: ${key}` };
    }
  }
  const snippet = payload.snippet;
  if (snippet !== undefined && snippet !== null) {
    if (typeof snippet !== "string") {
      return { ok: false, reason: "snippet must be a string" };
    }
    // Count Unicode code points, not UTF-16 units: the agent caps the snippet
    // with Python slicing (code points), so `string.length` (UTF-16) would
    // over-count any snippet containing non-BMP chars (emoji/CJK) and falsely
    // reject a conforming payload. Both sides must measure the cap identically.
    const length = [...snippet].length;
    if (length > SNIPPET_CAP) {
      return {
        ok: false,
        reason: `snippet exceeds cap (${length} > ${SNIPPET_CAP})`,
      };
    }
  }
  return { ok: true };
}

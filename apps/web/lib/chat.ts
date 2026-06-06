/**
 * Pure helpers for the career Q&A chat (C6). No DB / no network here so they're
 * unit-testable: question validation, prompt assembly, citation parsing, and the
 * grounding rules that keep answers honest (cite only retrieved projects; say
 * "I don't know" when retrieval is empty).
 */

export const NO_DATA_ANSWER =
  "I don't have anything in your timeline about that yet. Once you've captured " +
  "and approved the relevant work, ask me again.";

export const MAX_QUESTION_LEN = 1000;

export class ChatError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/** A retrieved project, numbered for citation ([1], [2], ...) in the prompt. */
export type ChatContext = {
  projectId: string;
  name: string;
  description: string | null;
  skills: string[];
  dateStart: string | null;
  dateEnd: string | null;
};

export type Citation = { index: number; projectId: string; name: string };

/** Validate + normalize the inbound question. Throws ChatError on bad input. */
export function validateQuestion(raw: unknown): string {
  if (typeof raw !== "string") throw new ChatError("question must be a string");
  const q = raw.trim();
  if (!q) throw new ChatError("question is required");
  if (q.length > MAX_QUESTION_LEN) {
    throw new ChatError(`question too long (max ${MAX_QUESTION_LEN} chars)`);
  }
  return q;
}

/**
 * Generic words a career question is built from — kept out of the search query
 * so they don't over-match (otherwise "what finance project did I do" would hit
 * EVERY project via the word "project"). English stopwords plus career filler.
 */
const STOPWORDS = new Set([
  // english filler
  "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "at",
  "by", "from", "as", "is", "are", "was", "were", "be", "been", "do", "did",
  "does", "doing", "done", "have", "has", "had", "what", "which", "who", "whom",
  "where", "when", "why", "how", "that", "this", "these", "those", "my", "me",
  "i", "you", "your", "it", "its", "any", "all", "ever", "about", "into", "over",
  "than", "then", "there", "here", "can", "could", "would", "should", "will",
  // career filler that would match almost everything
  "project", "projects", "work", "working", "worked", "use", "used", "using",
  "build", "building", "built", "make", "making", "made", "create", "created",
  "creating", "tell", "show", "list", "give", "find", "skill", "skills",
  "experience", "tech", "technology", "technologies", "thing", "things",
]);

/**
 * Turn a natural-language question into deduped lowercase search terms: split on
 * non-alphanumerics ("PL/SQL" → pl, sql), drop stopwords and 1-char tokens.
 * Pure so it's unit-testable and shared by the retrieval SQL builder.
 */
export function buildSearchTerms(question: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tok of question.toLowerCase().split(/[^a-z0-9]+/)) {
    if (tok.length < 2 || STOPWORDS.has(tok) || seen.has(tok)) continue;
    seen.add(tok);
    out.push(tok);
  }
  return out;
}

/**
 * Build a Postgres OR tsquery string from terms, each prefix-matched for stem
 * tolerance: ["pl","sql"] -> "pl:* | sql:*". Empty when there are no terms (the
 * retrieval then returns nothing → the caller answers "I don't know").
 */
export function toTsQuery(terms: string[]): string {
  return terms.map((t) => `${t}:*`).join(" | ");
}

export const SYSTEM_PROMPT =
  "You are Vitae, a private assistant that answers questions about the user's " +
  "own career using ONLY the evidence provided. Each piece of evidence is a " +
  "project numbered like [1]. Rules: (1) Answer ONLY from the evidence — never " +
  "invent projects, clients, dates, or skills. (2) When you use a project, cite " +
  "it inline with its number, e.g. [1] or [2][3]. (3) If the evidence does not " +
  "answer the question, say you don't have that information. Keep answers concise.";

/** Render the numbered evidence + question into the user-turn prompt. */
export function buildChatPrompt(question: string, contexts: ChatContext[]): string {
  const lines = contexts.map((c, i) => {
    const n = i + 1;
    const dates =
      c.dateStart || c.dateEnd ? ` (${c.dateStart ?? "?"} → ${c.dateEnd ?? "present"})` : "";
    const skills = c.skills.length ? ` Skills: ${c.skills.join(", ")}.` : "";
    const desc = c.description ? ` ${c.description}` : "";
    return `[${n}] ${c.name}${dates}.${desc}${skills}`;
  });
  return `EVIDENCE:\n${lines.join("\n")}\n\nQUESTION: ${question}`;
}

/**
 * Parse the inline citation markers ([1], [2]) the model emitted, keeping only
 * those that point at a real retrieved context. Order = first appearance.
 */
export function parseCitedIndices(answer: string, contextCount: number): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  for (const m of answer.matchAll(/\[(\d+)\]/g)) {
    const n = Number(m[1]);
    if (n >= 1 && n <= contextCount && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}

/**
 * Map cited indices back to citations. If the model cited nothing specific but
 * we did retrieve evidence, fall back to citing everything we passed (the answer
 * is still grounded in exactly those projects).
 */
export function resolveCitations(answer: string, contexts: ChatContext[]): Citation[] {
  const cited = parseCitedIndices(answer, contexts.length);
  const indices = cited.length > 0 ? cited : contexts.map((_, i) => i + 1);
  return indices.map((n) => ({
    index: n,
    projectId: contexts[n - 1].projectId,
    name: contexts[n - 1].name,
  }));
}

/**
 * No-LLM extractive answer: used when no API key is configured. Purely lists the
 * projects retrieval matched — grounded, never hallucinated.
 */
export function fallbackAnswer(contexts: ChatContext[]): string {
  if (contexts.length === 0) return NO_DATA_ANSWER;
  const names = contexts.map((c, i) => `[${i + 1}] ${c.name}`).join(", ");
  return (
    `Based on your timeline, these projects look relevant: ${names}. ` +
    `(LLM not configured, so this is a direct match list rather than a written answer.)`
  );
}

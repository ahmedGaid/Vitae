import { test } from "node:test";
import assert from "node:assert/strict";
import {
  validateQuestion,
  buildChatPrompt,
  parseCitedIndices,
  resolveCitations,
  buildSearchTerms,
  toTsQuery,
  fallbackAnswer,
  ChatError,
  NO_DATA_ANSWER,
  SYSTEM_PROMPT,
  CAREER_PROMPTS,
  isChatIntent,
  intentInstruction,
  systemPromptFor,
  type ChatContext,
} from "../lib/chat";

const ctx = (id: string, name: string, extra: Partial<ChatContext> = {}): ChatContext => ({
  projectId: id,
  name,
  description: null,
  skills: [],
  dateStart: null,
  dateEnd: null,
  ...extra,
});

test("validateQuestion trims and rejects empties / non-strings", () => {
  assert.equal(validateQuestion("  hi  "), "hi");
  assert.throws(() => validateQuestion(""), ChatError);
  assert.throws(() => validateQuestion("   "), ChatError);
  assert.throws(() => validateQuestion(42 as unknown), ChatError);
  assert.throws(() => validateQuestion("x".repeat(1001)), ChatError);
});

test("buildSearchTerms splits on non-alphanumerics and drops stopwords", () => {
  assert.deepEqual(buildSearchTerms("What projects used PL/SQL?"), ["pl", "sql"]);
  // generic career words removed -> nothing left to over-match on
  assert.deepEqual(buildSearchTerms("what projects did I work on"), []);
  assert.deepEqual(buildSearchTerms("Oracle ERP migration"), ["oracle", "erp", "migration"]);
});

test("toTsQuery prefix-matches and ORs terms; empty when no terms", () => {
  assert.equal(toTsQuery(["pl", "sql"]), "pl:* | sql:*");
  assert.equal(toTsQuery([]), "");
});

test("buildChatPrompt numbers contexts and includes the question", () => {
  const prompt = buildChatPrompt("What used SQL?", [
    ctx("p1", "Billing Engine", { description: "Invoicing", skills: ["SQL", "PL/SQL"], dateStart: "2021-01-01" }),
    ctx("p2", "Portal"),
  ]);
  assert.match(prompt, /\[1\] Billing Engine/);
  assert.match(prompt, /Skills: SQL, PL\/SQL/);
  assert.match(prompt, /\[2\] Portal/);
  assert.match(prompt, /QUESTION: What used SQL\?/);
});

test("parseCitedIndices keeps in-range, deduped, first-seen order", () => {
  assert.deepEqual(parseCitedIndices("uses [2] and [1], again [2] and bogus [9]", 3), [2, 1]);
  assert.deepEqual(parseCitedIndices("no citations here", 3), []);
});

test("resolveCitations maps cited indices; falls back to all when none cited", () => {
  const contexts = [ctx("p1", "A"), ctx("p2", "B")];
  assert.deepEqual(resolveCitations("answer cites [2]", contexts), [
    { index: 2, projectId: "p2", name: "B" },
  ]);
  // no inline markers -> cite everything retrieved (answer is grounded in them)
  assert.deepEqual(resolveCitations("plain answer", contexts), [
    { index: 1, projectId: "p1", name: "A" },
    { index: 2, projectId: "p2", name: "B" },
  ]);
});

test("fallbackAnswer lists matches, or says no data when empty", () => {
  assert.equal(fallbackAnswer([]), NO_DATA_ANSWER);
  assert.match(fallbackAnswer([ctx("p1", "Billing")]), /\[1\] Billing/);
});

test("isChatIntent accepts known intents, rejects everything else", () => {
  assert.equal(isChatIntent("leadership"), true);
  assert.equal(isChatIntent("interview"), true);
  assert.equal(isChatIntent("bogus"), false);
  assert.equal(isChatIntent(""), false);
  assert.equal(isChatIntent(undefined), false);
  assert.equal(isChatIntent(42), false);
});

test("intentInstruction returns a clause for known intents, '' otherwise", () => {
  assert.ok(intentInstruction("strongest").length > 0);
  assert.equal(intentInstruction("nope"), "");
  assert.equal(intentInstruction(undefined), "");
});

test("systemPromptFor folds intent focus onto the base prompt", () => {
  assert.equal(systemPromptFor(undefined), SYSTEM_PROMPT, "no intent → base prompt unchanged");
  assert.equal(systemPromptFor("bogus"), SYSTEM_PROMPT, "unknown intent → base prompt unchanged");
  const tailored = systemPromptFor("leadership");
  assert.ok(tailored.startsWith(SYSTEM_PROMPT), "always grounded by the base rules");
  assert.match(tailored, /Focus for this question:/);
  assert.match(tailored, /leadership|ownership/i);
});

test("CAREER_PROMPTS are well-formed and all carry valid intents", () => {
  assert.ok(CAREER_PROMPTS.length >= 4);
  for (const p of CAREER_PROMPTS) {
    assert.ok(p.label && p.question, "label + question present");
    assert.equal(isChatIntent(p.intent), true, `valid intent: ${p.intent}`);
  }
});

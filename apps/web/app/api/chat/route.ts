import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import {
  validateQuestion,
  buildChatPrompt,
  resolveCitations,
  fallbackAnswer,
  ChatError,
  NO_DATA_ANSWER,
  SYSTEM_PROMPT,
} from "@/lib/chat";
import { retrieveContexts } from "@/lib/retrieval";
import { llmComplete, resolveLlmConfig } from "@/lib/llm";

/**
 * Career Q&A: retrieve the user's relevant projects via Postgres FTS, ground the
 * cloud LLM in ONLY that evidence, and return an answer + citations linking back
 * to project pages. No evidence -> honest "I don't know" (no hallucination).
 */
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let question: string;
  try {
    const body = (await req.json()) as { question?: unknown };
    question = validateQuestion(body?.question);
  } catch (e) {
    if (e instanceof ChatError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const contexts = await retrieveContexts(db, userId, question);

  // Grounding guarantee: nothing retrieved -> say so, never call the LLM.
  if (contexts.length === 0) {
    return NextResponse.json({ answer: NO_DATA_ANSWER, citations: [], method: "no-data" });
  }

  const cfg = resolveLlmConfig();
  if (!cfg) {
    // No API key: extractive answer straight from the matched projects.
    return NextResponse.json({
      answer: fallbackAnswer(contexts),
      citations: resolveCitations("", contexts),
      method: "fallback",
    });
  }

  let answer: string;
  try {
    answer = await llmComplete(
      { system: SYSTEM_PROMPT, user: buildChatPrompt(question, contexts) },
      cfg,
    );
  } catch {
    // LLM failed: degrade to the grounded extractive answer rather than error.
    return NextResponse.json({
      answer: fallbackAnswer(contexts),
      citations: resolveCitations("", contexts),
      method: "fallback-llm-error",
    });
  }

  return NextResponse.json({
    answer: answer.trim() || fallbackAnswer(contexts),
    citations: resolveCitations(answer, contexts),
    method: `llm:${cfg.provider}/${cfg.model}`,
  });
}

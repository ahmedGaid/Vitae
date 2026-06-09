import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import {
  extractiveCv,
  buildCvPrompt,
  groundClaims,
  CV_SYSTEM_PROMPT,
  MAX_TARGET_LEN,
  MAX_JD_LEN,
  type Cv,
} from "@/lib/cv";
import { assembleCv } from "@/lib/cv-build";
import { llmComplete } from "@/lib/llm";
import { getUserLlmConfig } from "@/lib/llm-key";

const NO_DATA_MESSAGE =
  "There aren't enough approved projects to build a CV yet. Approve your reconstructed " +
  "work in Review, then come back — every line here is backed by real evidence, so the " +
  "CV grows as your timeline does.";

/**
 * Evidence-based CV generation. Assembles the user's approved projects + skills,
 * then either returns deterministic extractive bullets (no key / mode=extractive)
 * or LLM-polished prose. The LLM path is GROUNDED: groundClaims() drops any bullet
 * that doesn't cite a real project, and we fall back to extractive if nothing
 * survives. No project ever appears without its receipts.
 */
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let targetRole = "";
  let jobDescription = "";
  let mode: "auto" | "extractive" = "auto";
  try {
    const body = (await req.json().catch(() => ({}))) as {
      targetRole?: unknown;
      jobDescription?: unknown;
      mode?: unknown;
    };
    if (typeof body.targetRole === "string") targetRole = body.targetRole.trim().slice(0, MAX_TARGET_LEN);
    if (typeof body.jobDescription === "string") jobDescription = body.jobDescription.trim().slice(0, MAX_JD_LEN);
    if (body.mode === "extractive") mode = "extractive";
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const { bundles, skills } = await assembleCv(db, userId);

  // Grounding: no approved projects → say so, never generate.
  if (bundles.length === 0) {
    return NextResponse.json({
      summary: null,
      experience: [],
      skills: [],
      method: "no-data",
      message: NO_DATA_MESSAGE,
    });
  }

  const extractive = extractiveCv(bundles, skills);
  const cfg = mode === "extractive" ? null : await getUserLlmConfig(db, userId);

  // No key (or extractive mode): deterministic, never-hallucinated bullets.
  if (!cfg) {
    return NextResponse.json({ ...extractive, method: cfg === null && mode === "extractive" ? "extractive" : "fallback" });
  }

  const target = [targetRole, jobDescription].filter(Boolean).join("\n");
  let cv: Cv;
  let method: string;
  try {
    const text = await llmComplete(
      { system: CV_SYSTEM_PROMPT, user: buildCvPrompt(bundles, target), maxTokens: 1200 },
      cfg,
    );
    const grounded = groundClaims(text, bundles);
    // If the model ignored the format and nothing survived grounding, degrade to
    // the extractive CV rather than return an empty result.
    if (grounded.experience.length > 0) {
      cv = { ...grounded, skills };
      method = `llm:${cfg.provider}/${cfg.model}`;
    } else {
      cv = extractive;
      method = "extractive-llm-empty";
    }
  } catch {
    cv = extractive;
    method = "fallback-llm-error";
  }

  return NextResponse.json({ ...cv, method });
}

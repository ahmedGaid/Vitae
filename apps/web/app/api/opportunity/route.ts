import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { assembleCv } from "@/lib/cv-build";
import { getUserLlmConfig } from "@/lib/llm-key";
import { llmComplete } from "@/lib/llm";
import { OPP_SYSTEM_PROMPT, MAX_JD_LEN, buildOppPrompt, parseOpp, fallbackOpp } from "@/lib/opportunity";

// Grade how the user's real evidence fits a job description.
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let jd = "";
  try {
    const body = (await req.json().catch(() => ({}))) as { jobDescription?: unknown };
    if (typeof body.jobDescription === "string") jd = body.jobDescription.trim().slice(0, MAX_JD_LEN);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (jd.length < 20) return NextResponse.json({ error: "Paste a job description (at least a sentence)." }, { status: 400 });

  const { bundles, skills } = await assembleCv(db, userId);
  if (bundles.length === 0) {
    return NextResponse.json({ score: null, method: "no-data", message: "Reconstruct and approve some work first so there's evidence to match against." });
  }

  const cfg = await getUserLlmConfig(db, userId);
  if (cfg) {
    try {
      const text = await llmComplete({ system: OPP_SYSTEM_PROMPT, user: buildOppPrompt(jd, bundles, skills), maxTokens: 800 }, cfg);
      const parsed = parseOpp(text);
      if (parsed) return NextResponse.json({ ...parsed, method: `llm:${cfg.provider}/${cfg.model}` });
    } catch {
      // fall through
    }
  }
  return NextResponse.json(fallbackOpp(jd, skills));
}

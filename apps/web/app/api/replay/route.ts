import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { assembleCv } from "@/lib/cv-build";
import { getUserLlmConfig } from "@/lib/llm-key";
import { llmComplete } from "@/lib/llm";
import { REPLAY_SYSTEM_PROMPT, buildReplayPrompt, parseReplay, fallbackReplay } from "@/lib/career-replay";

// Narrate the user's career from their chronological projects.
export async function POST() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const { bundles } = await assembleCv(db, userId);
  if (bundles.length === 0) {
    return NextResponse.json({ chapters: [], method: "no-data", message: "Reconstruct and approve some projects first — your story is built from real work." });
  }

  const cfg = await getUserLlmConfig(db, userId);
  if (cfg) {
    try {
      const text = await llmComplete({ system: REPLAY_SYSTEM_PROMPT, user: buildReplayPrompt(bundles), maxTokens: 1100 }, cfg);
      const chapters = parseReplay(text);
      if (chapters.length > 0) return NextResponse.json({ chapters, method: `llm:${cfg.provider}/${cfg.model}` });
    } catch {
      // fall through
    }
  }
  return NextResponse.json(fallbackReplay(bundles));
}

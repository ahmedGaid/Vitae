import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { assembleCv } from "@/lib/cv-build";
import { getUserLlmConfig } from "@/lib/llm-key";
import { llmComplete } from "@/lib/llm";
import { DNA_SYSTEM_PROMPT, buildDnaPrompt, parseDna, fallbackDna, type CareerDna } from "@/lib/career-dna";

// Infer the user's Career DNA from their approved projects + skills. LLM when a
// key is set; deterministic heuristic otherwise. Grounded in real evidence.
export async function POST() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const { bundles, skills } = await assembleCv(db, userId);
  if (bundles.length === 0) {
    return NextResponse.json({ archetype: null, method: "no-data", message: "Reconstruct and approve some work first — your DNA is read from real projects." });
  }

  const cfg = await getUserLlmConfig(db, userId);
  if (cfg) {
    try {
      const text = await llmComplete({ system: DNA_SYSTEM_PROMPT, user: buildDnaPrompt(bundles, skills), maxTokens: 500 }, cfg);
      const parsed = parseDna(text);
      if (parsed && parsed.traits.length > 0) {
        const dna: CareerDna = { ...parsed, method: `llm:${cfg.provider}/${cfg.model}` };
        return NextResponse.json(dna);
      }
    } catch {
      // fall through to deterministic
    }
  }
  return NextResponse.json(fallbackDna(bundles, skills));
}

/**
 * Career Replay — the user's journey told as a narrative, in chapters, built
 * from their real projects in chronological order. LLM-written when a key is set;
 * a deterministic chronological summary otherwise. Grounded: every chapter is
 * anchored to actual projects — no invented arcs.
 */
import { formatEvidence } from "@/lib/evidence";
import type { CvBundle } from "@/lib/cv";

export type ReplayChapter = { period: string; title: string; story: string };
export type CareerReplay = { chapters: ReplayChapter[]; method: string };

export const REPLAY_SYSTEM_PROMPT =
  "You are Vitae, narrating the user's career as a short, honest story from their REAL " +
  "projects (given oldest-first). Output EXACTLY this format and nothing else, one line per chapter:\n" +
  "CHAPTER: <period, e.g. 2019-2021> | <short title> | <2-3 sentence story that names the real projects and skills>\n" +
  "(3 to 6 chapters). Use ONLY the provided projects; never invent roles, employers, or outcomes. " +
  "Write in second person (\"You…\").";

const year = (d: string | null) => (d ? d.slice(0, 4) : null);

/** Oldest-first ordering for storytelling (assembleCv returns newest-first). */
export function chronological(bundles: CvBundle[]): CvBundle[] {
  return [...bundles].sort((a, b) => {
    const ay = a.dateStart ?? "9999";
    const by = b.dateStart ?? "9999";
    return ay < by ? -1 : ay > by ? 1 : 0;
  });
}

export function buildReplayPrompt(bundles: CvBundle[]): string {
  const lines = chronological(bundles).map((b) => {
    const yr = [year(b.dateStart), year(b.dateEnd)].filter(Boolean).join("–") || "undated";
    return `- (${yr}) ${b.name}${b.role ? ` [${b.role}]` : ""}: ${b.description ?? "no description"} Skills: ${b.skills.join(", ") || "—"}. ${formatEvidence(b.evidence) ?? ""}`;
  });
  return `MY PROJECTS (oldest first):\n${lines.join("\n")}\n\nNarrate the journey now.`;
}

export function parseReplay(text: string): ReplayChapter[] {
  const chapters: ReplayChapter[] = [];
  for (const m of text.matchAll(/CHAPTER:\s*([^|\n]+)\|\s*([^|\n]+)\|\s*(.+)/gi)) {
    chapters.push({ period: m[1].trim().slice(0, 40), title: m[2].trim().slice(0, 80), story: m[3].trim().slice(0, 400) });
  }
  return chapters.slice(0, 6);
}

/** Deterministic chapters: one per project, oldest-first (no LLM). */
export function fallbackReplay(bundles: CvBundle[]): CareerReplay {
  const chapters = chronological(bundles).map((b) => {
    const yr = [year(b.dateStart), year(b.dateEnd)].filter(Boolean).join("–") || "Undated";
    const skills = b.skills.length ? ` using ${b.skills.slice(0, 4).join(", ")}` : "";
    const ev = formatEvidence(b.evidence);
    return {
      period: yr,
      title: b.name,
      story: `${b.description ? b.description + " " : ""}You worked on ${b.name}${skills}.${ev ? ` Backed by ${ev}.` : ""}`.trim(),
    };
  });
  return { chapters, method: "extractive" };
}

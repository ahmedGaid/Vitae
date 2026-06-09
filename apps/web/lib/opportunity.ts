/**
 * Opportunity Matching — compare a job description against the user's real
 * evidence: a match score, evidenced strengths, and honest gaps. LLM-graded when
 * a key is set; deterministic keyword-overlap otherwise. Grounded: strengths must
 * cite real projects/skills, and gaps are stated plainly rather than papered over.
 */
import { formatEvidence } from "@/lib/evidence";
import { buildSearchTerms } from "@/lib/chat";
import type { CvBundle, CvSkill } from "@/lib/cv";

export type OppStrength = { point: string; evidence: string };
export type OppMatch = {
  score: number; // 0..100
  summary: string;
  strengths: OppStrength[];
  gaps: string[];
  method: string;
};

export const MAX_JD_LEN = 5000;

export const OPP_SYSTEM_PROMPT =
  "You are Vitae, assessing how well the user's REAL career fits a job description. " +
  "Be honest — overstating fit helps no one. Output EXACTLY this format and nothing else:\n" +
  "SCORE: <integer 0-100>\n" +
  "SUMMARY: <one sentence>\n" +
  "STRENGTH: <what the user brings> | <evidence: the real project/skill that proves it>\n" +
  "(2 to 5 STRENGTH lines)\n" +
  "GAP: <a requirement the evidence does NOT support>\n" +
  "(0 to 5 GAP lines). Use ONLY the provided evidence for strengths; never invent experience.";

export function buildOppPrompt(jd: string, bundles: CvBundle[], skills: CvSkill[]): string {
  const projLines = bundles.map((b) => `- ${b.name}${b.role ? ` (${b.role})` : ""}: ${b.skills.join(", ") || "—"}; ${formatEvidence(b.evidence) ?? "no counts"}`);
  const skillLine = skills.slice(0, 20).map((s) => `${s.name} (${s.projectCount})`).join(", ");
  return `MY EVIDENCE\nProjects:\n${projLines.join("\n")}\nSkills: ${skillLine || "—"}\n\nJOB DESCRIPTION:\n${jd}\n\nAssess the fit now.`;
}

export function parseOpp(text: string): OppMatch | null {
  const scoreRaw = /SCORE:\s*(\d{1,3})/i.exec(text)?.[1];
  if (scoreRaw === undefined) return null;
  const score = Math.max(0, Math.min(100, Number(scoreRaw)));
  const summary = /SUMMARY:\s*(.+)/i.exec(text)?.[1]?.trim().slice(0, 240) ?? "";
  const strengths: OppStrength[] = [];
  for (const m of text.matchAll(/STRENGTH:\s*([^|\n]+)\|\s*(.+)/gi)) {
    strengths.push({ point: m[1].trim().slice(0, 160), evidence: m[2].trim().slice(0, 200) });
  }
  const gaps: string[] = [];
  for (const m of text.matchAll(/GAP:\s*(.+)/gi)) gaps.push(m[1].trim().slice(0, 160));
  return { score, summary, strengths: strengths.slice(0, 6), gaps: gaps.slice(0, 6), method: "llm" };
}

/** Deterministic overlap between JD terms and the user's skills (no LLM). */
export function fallbackOpp(jd: string, skills: CvSkill[]): OppMatch {
  const jdTerms = new Set(buildSearchTerms(jd));
  const tokenize = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 2);

  const matchedSkills: CvSkill[] = [];
  const matchedTerms = new Set<string>();
  for (const s of skills) {
    const toks = tokenize(s.name);
    const hit = toks.filter((t) => jdTerms.has(t));
    if (hit.length) {
      matchedSkills.push(s);
      hit.forEach((t) => matchedTerms.add(t));
    }
  }
  const denom = Math.max(1, Math.min(jdTerms.size, 25));
  const score = Math.min(100, Math.round((matchedTerms.size / denom) * 100));
  const gaps = [...jdTerms].filter((t) => !matchedTerms.has(t) && t.length >= 4).slice(0, 6);

  return {
    score,
    summary:
      matchedSkills.length > 0
        ? `Keyword overlap on ${matchedSkills.length} of your skills. Add an AI key in Settings for a graded, evidence-aware assessment.`
        : "No keyword overlap found with your recorded skills. Add an AI key in Settings for a deeper read.",
    strengths: matchedSkills.slice(0, 6).map((s) => ({
      point: s.name,
      evidence: `In ${s.projectCount} of your project${s.projectCount === 1 ? "" : "s"}.`,
    })),
    gaps,
    method: "extractive",
  };
}

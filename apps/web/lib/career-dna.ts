/**
 * Career DNA — infers the user's professional archetype + defining traits from
 * their REAL projects and skills. LLM-polished when a key is set, deterministic
 * heuristic otherwise. Grounded: traits must reference actual evidence; we never
 * invent a persona the work doesn't support.
 */
import { formatEvidence } from "@/lib/evidence";
import type { CvBundle, CvSkill } from "@/lib/cv";

export type DnaTrait = { name: string; evidence: string };
export type CareerDna = { archetype: string; tagline: string; traits: DnaTrait[]; method: string };

export const DNA_SYSTEM_PROMPT =
  "You are Vitae. From the user's REAL projects and skills, infer their professional " +
  "archetype and defining traits. Output EXACTLY this format and nothing else:\n" +
  "ARCHETYPE: <1-3 words>\n" +
  "TAGLINE: <one sentence, max 14 words>\n" +
  "TRAIT: <name> | <one sentence of evidence referencing real projects or skills>\n" +
  "(give 2 to 4 TRAIT lines). Use ONLY the provided evidence — never invent projects, " +
  "skills, employers, or claims.";

export function buildDnaPrompt(bundles: CvBundle[], skills: CvSkill[]): string {
  const projLines = bundles.map(
    (b) => `- ${b.name}${b.role ? ` (${b.role})` : ""}: skills ${b.skills.join(", ") || "—"}; ${formatEvidence(b.evidence) ?? "no evidence counts"}`,
  );
  const skillLine = skills.slice(0, 14).map((s) => `${s.name} (${s.projectCount})`).join(", ");
  return `PROJECTS:\n${projLines.join("\n")}\n\nTOP SKILLS (with project counts): ${skillLine || "—"}\n\nInfer the archetype now.`;
}

export function parseDna(text: string): { archetype: string; tagline: string; traits: DnaTrait[] } | null {
  const arch = /ARCHETYPE:\s*(.+)/i.exec(text)?.[1]?.trim();
  if (!arch) return null;
  const tag = /TAGLINE:\s*(.+)/i.exec(text)?.[1]?.trim() ?? "";
  const traits: DnaTrait[] = [];
  for (const m of text.matchAll(/TRAIT:\s*([^|\n]+)\|\s*(.+)/gi)) {
    traits.push({ name: m[1].trim().slice(0, 60), evidence: m[2].trim().slice(0, 240) });
  }
  return { archetype: arch.slice(0, 40), tagline: tag.slice(0, 140), traits: traits.slice(0, 4) };
}

// Deterministic archetype from dominant skill/project themes (no LLM needed).
const THEMES: { archetype: string; tagline: string; match: RegExp }[] = [
  { archetype: "Migration Specialist", tagline: "You move complex systems and data without breaking them.", match: /migrat|\beam\b|\bebs\b|oracle|pl\/?sql|cutover|asset/i },
  { archetype: "Data Practitioner", tagline: "You make messy data trustworthy and useful.", match: /data|cleansing|\betl\b|pipeline|excel|spreadsheet/i },
  { archetype: "Builder", tagline: "You turn ideas into working software, end to end.", match: /react|typescript|javascript|python|\bapi\b|node|next|html|css/i },
];

export function fallbackDna(bundles: CvBundle[], skills: CvSkill[]): CareerDna {
  const blob = `${skills.map((s) => s.name).join(" ")} ${bundles.map((b) => `${b.name} ${b.skills.join(" ")}`).join(" ")}`;
  const theme = THEMES.find((t) => t.match.test(blob)) ?? {
    archetype: "Generalist",
    tagline: "You span many tools and adapt to what each project needs.",
  };
  const traits: DnaTrait[] = skills.slice(0, 3).map((s) => ({
    name: s.name,
    evidence: `Used across ${s.projectCount} project${s.projectCount === 1 ? "" : "s"}${s.firstUse ? ` since ${s.firstUse.slice(0, 4)}` : ""}.`,
  }));
  return { archetype: theme.archetype, tagline: theme.tagline, traits, method: "extractive" };
}

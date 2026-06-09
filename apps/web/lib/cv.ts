/**
 * Pure core for the evidence-based CV generator. No DB / no network so it's
 * unit-testable. Two generation paths share these helpers:
 *   - extractiveCv(): deterministic bullets straight from approved facts (works
 *     with no LLM key, never invents anything).
 *   - the LLM path (in /api/cv): buildCvPrompt() → llmComplete() → groundClaims(),
 *     where groundClaims DROPS any bullet that doesn't cite a real project.
 *
 * The non-negotiable rule — "no claim ships without ≥1 backing project" — lives in
 * groundClaims() so it's enforced in code, not just asked of the model.
 */
import { formatEvidence } from "@/lib/evidence";

/** A project's approved facts, assembled from the DB by lib/cv-build.ts. */
export type CvBundle = {
  projectId: string;
  name: string;
  description: string | null;
  role: string | null;
  category: string | null;
  dateStart: string | null;
  dateEnd: string | null;
  skills: string[];
  evidence: unknown; // raw project.evidence jsonb
};

/** A skill with its usage computed from project_skill links (not skill.usageCount). */
export type CvSkill = {
  name: string;
  projectCount: number;
  firstUse: string | null;
  lastUse: string | null;
};

/** The receipts attached to a claim → rendered as a chip linking to the project. */
export type EvidenceRef = {
  projectId: string;
  name: string;
  summary: string | null; // "212 commits · 37 documents", or null
};

/** A single CV bullet plus the project(s) that back it. */
export type CvClaim = { text: string; refs: EvidenceRef[] };

export type Cv = {
  summary: string | null;
  experience: CvClaim[];
  skills: CvSkill[];
};

export const MAX_TARGET_LEN = 200;
export const MAX_JD_LEN = 5000;

export function bundleRef(b: CvBundle): EvidenceRef {
  return { projectId: b.projectId, name: b.name, summary: formatEvidence(b.evidence) };
}

/** "(2021 → 2024)" / "(2021 → present)" / "" — years only, for compact bullets. */
function yearRange(start: string | null, end: string | null): string {
  const y = (d: string | null) => (d ? d.slice(0, 4) : null);
  const a = y(start);
  const b = y(end);
  if (!a && !b) return "";
  if (a && b) return a === b ? ` (${a})` : ` (${a} → ${b})`;
  if (a) return ` (${a} → present)`;
  return ` (${b})`;
}

/** Deterministic, never-hallucinated bullet from a project's facts. */
export function extractiveClaim(b: CvBundle): CvClaim {
  const parts: string[] = [`${b.name}${yearRange(b.dateStart, b.dateEnd)}`];
  if (b.role) parts.push(`role: ${b.role}`);
  if (b.skills.length) parts.push(b.skills.join(", "));
  return { text: parts.join(" — "), refs: [bundleRef(b)] };
}

/**
 * No-LLM CV: one grounded bullet per project, ordered most-recent-first, plus the
 * skills section. Summary is a plain factual line (no prose claims we can't back).
 */
export function extractiveCv(bundles: CvBundle[], skills: CvSkill[]): Cv {
  const experience = bundles.map(extractiveClaim);
  const years = bundles
    .flatMap((b) => [b.dateStart, b.dateEnd])
    .filter((d): d is string => !!d)
    .map((d) => d.slice(0, 4))
    .sort();
  const span = years.length ? `${years[0]}–${years[years.length - 1]}` : null;
  const summary =
    bundles.length === 0
      ? null
      : `${bundles.length} ${bundles.length === 1 ? "project" : "projects"}` +
        `${span ? ` spanning ${span}` : ""}, ` +
        `${skills.length} ${skills.length === 1 ? "skill" : "skills"} — reconstructed from your own files and git history.`;
  return { summary, experience, skills };
}

export const CV_SYSTEM_PROMPT =
  "You are Vitae, writing an evidence-based CV from ONLY the numbered projects " +
  "below. Each project is real, reconstructed from the user's files and git. " +
  "Rules: (1) Use ONLY these projects — never invent employers, clients, metrics, " +
  "dates, or skills. (2) Every bullet MUST end with the citation(s) of the " +
  "project(s) it draws from, e.g. [1] or [2][3]. A bullet with no citation will be " +
  "discarded. (3) Do not fabricate quantified impact; if the evidence doesn't state " +
  "a number, don't invent one. Output format EXACTLY:\nSUMMARY: <2-3 sentence " +
  "professional summary>\n- <experience bullet> [n]\n- <experience bullet> [n]\n" +
  "Keep bullets concise and results-oriented.";

/** Numbered evidence for the LLM prompt — mirrors buildChatPrompt. */
export function buildCvPrompt(bundles: CvBundle[], target: string): string {
  const lines = bundles.map((b, i) => {
    const dates = yearRange(b.dateStart, b.dateEnd);
    const role = b.role ? ` Role: ${b.role}.` : "";
    const skills = b.skills.length ? ` Skills: ${b.skills.join(", ")}.` : "";
    const desc = b.description ? ` ${b.description}` : "";
    const ev = formatEvidence(b.evidence);
    const receipts = ev ? ` Evidence: ${ev}.` : "";
    return `[${i + 1}] ${b.name}${dates}.${role}${desc}${skills}${receipts}`;
  });
  const aim = target.trim()
    ? `Tailor the CV toward this target role/description: ${target.trim()}\n\n`
    : "";
  return `${aim}PROJECTS:\n${lines.join("\n")}`;
}

const CITE_RE = /\[(\d+)\]/g;

/**
 * Parse the LLM output into a grounded Cv. The summary is taken from the SUMMARY:
 * line; each "- ..." bullet keeps ONLY if it cites at least one real project —
 * the citation indices are mapped back to bundles as EvidenceRefs and stripped
 * from the visible text. This is the grounding guarantee, enforced in code.
 */
export function groundClaims(llmText: string, bundles: CvBundle[]): Cv {
  let summary: string | null = null;
  const experience: CvClaim[] = [];

  for (const rawLine of llmText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const sm = /^summary\s*:\s*(.+)$/i.exec(line);
    if (sm) {
      summary = sm[1].trim() || null;
      continue;
    }

    const bm = /^[-*•]\s+(.*)$/.exec(line);
    if (!bm) continue;
    const body = bm[1];

    const refs: EvidenceRef[] = [];
    const seen = new Set<number>();
    for (const m of body.matchAll(CITE_RE)) {
      const n = Number(m[1]);
      if (n >= 1 && n <= bundles.length && !seen.has(n)) {
        seen.add(n);
        refs.push(bundleRef(bundles[n - 1]));
      }
    }
    if (refs.length === 0) continue; // GROUNDING: drop unbacked bullets

    const text = body.replace(CITE_RE, "").replace(/\s{2,}/g, " ").trim().replace(/[—–-]\s*$/, "").trim();
    if (text) experience.push({ text, refs });
  }

  return { summary, experience, skills: [] };
}

/** Render a Cv to clean Markdown for copy/export. */
export function toMarkdown(cv: Cv, target = ""): string {
  const out: string[] = [];
  out.push(`# ${target.trim() ? `CV — ${target.trim()}` : "Career summary"}`);
  out.push("");
  if (cv.summary) {
    out.push(cv.summary);
    out.push("");
  }
  if (cv.experience.length) {
    out.push("## Experience");
    for (const c of cv.experience) {
      const receipts = c.refs.map((r) => r.summary).filter(Boolean).join(" · ");
      out.push(`- ${c.text}${receipts ? ` _(${receipts})_` : ""}`);
    }
    out.push("");
  }
  if (cv.skills.length) {
    out.push("## Skills");
    for (const s of cv.skills) {
      const span =
        s.firstUse || s.lastUse
          ? `, ${(s.firstUse ?? "?").slice(0, 4)}–${(s.lastUse ?? "present").slice(0, 4)}`
          : "";
      out.push(`- ${s.name} — ${s.projectCount} ${s.projectCount === 1 ? "project" : "projects"}${span}`);
    }
    out.push("");
  }
  return out.join("\n").trim() + "\n";
}

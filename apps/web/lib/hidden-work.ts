/**
 * Hidden Work Detector — surfaces work the user likely forgot, derived purely
 * from evidence already in Vitae (no new capture). This is reconstruction, not a
 * form: it presents findings ("you have 980 files here but only 6 skills — likely
 * under-represented"), each with a one-click way to fix it.
 *
 * Pure `detectHiddenWork` (unit-testable) + a DB assembler below.
 */
import { count, eq } from "drizzle-orm";
import { achievement, project, projectSkill, signal } from "@/db/schema";
import { evidenceWeight, parseEvidence } from "@/lib/evidence";
import type { Db } from "@/lib/user";

export type HiddenKind = "orphan-signals" | "skill-thin" | "no-achievements" | "timeline-gap";

export type HiddenFinding = {
  id: string;
  kind: HiddenKind;
  title: string;
  detail: string;
  href: string;
  cta: string;
  score: number; // higher = more notable; drives ordering
};

export type HiddenFacts = {
  orphanSignals: number;
  projects: { id: string; name: string; weight: number; skillCount: number; startYear: number | null }[];
  achievements: number;
};

// A project is "substantial" if it carries this much evidence (files + commits).
const SUBSTANTIAL = 25;

export function detectHiddenWork(f: HiddenFacts): HiddenFinding[] {
  const out: HiddenFinding[] = [];

  // 1) Captured but never reconstructed into a project.
  if (f.orphanSignals > 0) {
    out.push({
      id: "orphan-signals",
      kind: "orphan-signals",
      title: `${f.orphanSignals} captured item${f.orphanSignals === 1 ? "" : "s"} aren't in any project`,
      detail: `Vitae captured ${f.orphanSignals} file${f.orphanSignals === 1 ? "" : "s"} or commit${f.orphanSignals === 1 ? "" : "s"} that never became part of a reconstructed project. Run the worker or open the review queue to fold them in.`,
      href: "/review",
      cta: "Review queue",
      score: 60 + Math.min(40, f.orphanSignals),
    });
  }

  // 2) Heavy evidence, thin skills → expertise almost certainly under-represented.
  const thin = f.projects
    .filter((p) => p.weight >= SUBSTANTIAL && p.skillCount <= 2)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);
  for (const p of thin) {
    out.push({
      id: `skill-thin:${p.id}`,
      kind: "skill-thin",
      title: `“${p.name}” has heavy evidence but only ${p.skillCount} skill${p.skillCount === 1 ? "" : "s"}`,
      detail: `${p.weight} files and commits back this project, yet only ${p.skillCount} skill${p.skillCount === 1 ? "" : "s"} surfaced. You almost certainly used more — open it and add what's missing.`,
      href: `/projects/${p.id}/edit`,
      cta: "Add skills",
      score: 45 + Math.min(25, Math.floor(p.weight / 20)),
    });
  }

  // 3) No achievements captured at all (the achievement table sits unused).
  if (f.achievements === 0 && f.projects.length > 0) {
    const strongest = [...f.projects].sort((a, b) => b.weight - a.weight)[0];
    out.push({
      id: "no-achievements",
      kind: "no-achievements",
      title: "No achievements captured yet",
      detail: "Your strongest projects almost certainly have measurable wins — records migrated, time saved, systems shipped. None are recorded, so your CV can't cite them. Start with your biggest project.",
      href: strongest ? `/projects/${strongest.id}` : "/timeline",
      cta: "Open strongest project",
      score: 38,
    });
  }

  // 4) Quiet years between your first and last project.
  const years = f.projects.map((p) => p.startYear).filter((y): y is number => y != null).sort((a, b) => a - b);
  if (years.length >= 2) {
    const min = years[0];
    const max = years[years.length - 1];
    const have = new Set(years);
    const gaps: number[] = [];
    for (let y = min + 1; y < max; y++) if (!have.has(y)) gaps.push(y);
    if (gaps.length) {
      const shown = gaps.slice(0, 5);
      out.push({
        id: "timeline-gap",
        kind: "timeline-gap",
        title: `Quiet ${gaps.length === 1 ? "year" : "years"}: ${shown.join(", ")}${gaps.length > shown.length ? "…" : ""}`,
        detail: `No reconstructed work starts in ${gaps.length === 1 ? "that year" : "those years"}. If you worked then, point Vitae at the folders or repos from that period and it'll rebuild them.`,
        href: "/projects/import",
        cta: "Add a folder",
        score: 22 + gaps.length,
      });
    }
  }

  return out.sort((a, b) => b.score - a.score);
}

/** Compute the facts from the DB and run the detector. */
export async function assembleHiddenWork(db: Db, userId: string): Promise<HiddenFinding[]> {
  const [projs, skillLinks, sigs, achRows] = await Promise.all([
    db.select({ id: project.id, name: project.name, evidence: project.evidence, startDate: project.startDate }).from(project).where(eq(project.userId, userId)),
    db.select({ pid: projectSkill.projectId }).from(projectSkill).innerJoin(project, eq(projectSkill.projectId, project.id)).where(eq(project.userId, userId)),
    db.select({ id: signal.id }).from(signal).where(eq(signal.userId, userId)),
    db.select({ c: count() }).from(achievement).where(eq(achievement.userId, userId)),
  ]);

  const skillCount = new Map<string, number>();
  for (const r of skillLinks) skillCount.set(r.pid, (skillCount.get(r.pid) ?? 0) + 1);

  const referenced = new Set<string>();
  for (const p of projs) for (const sid of parseEvidence(p.evidence).signalIds) referenced.add(sid);
  const orphanSignals = sigs.filter((s) => !referenced.has(s.id)).length;

  return detectHiddenWork({
    orphanSignals,
    achievements: achRows[0]?.c ?? 0,
    projects: projs.map((p) => ({
      id: p.id,
      name: p.name,
      weight: evidenceWeight(p.evidence),
      skillCount: skillCount.get(p.id) ?? 0,
      startYear: p.startDate ? Number(String(p.startDate).slice(0, 4)) || null : null,
    })),
  });
}

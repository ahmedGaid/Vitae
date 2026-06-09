/**
 * Global cross-entity Evidence Graph — the canonical "core asset". Unlike the
 * per-project radial graph (lib/graph.ts), this is ONE graph for the whole career:
 * You → companies → projects → skills/people. A skill used across several projects
 * (or companies) sits between them, so the graph surfaces how your work connects.
 *
 * Pure layout (deterministic, unit-testable) + a DB assembler below it. No graph
 * library (eng-review locked V1 to hand-rolled SVG geometry).
 */
import { eq } from "drizzle-orm";
import { company, person, project, projectPerson, projectSkill, skill } from "@/db/schema";
import { evidenceWeight } from "@/lib/evidence";
import type { Db } from "@/lib/user";

export type GlobalNodeKind = "self" | "company" | "project" | "skill" | "person";

export type GlobalNode = {
  id: string;
  kind: GlobalNodeKind;
  label: string;
  sub?: string;
  href?: string;
  x: number;
  y: number;
  weight: number; // 0..1 → node radius
};

export type GlobalEdge = { from: string; to: string };

export type GlobalGraph = {
  nodes: GlobalNode[];
  edges: GlobalEdge[];
  width: number;
  height: number;
  stats: { projects: number; companies: number; skills: number; people: number };
};

export type GlobalGraphInput = {
  projects: { id: string; name: string; companyId: string | null; weight: number }[];
  companies: { id: string; name: string }[];
  skills: { id: string; name: string; projectIds: string[] }[];
  people: { id: string; name: string; kind: string | null; projectIds: string[] }[];
};

const round = (x: number) => Math.round(x * 100) / 100;
const clamp01 = (x: number) => (!Number.isFinite(x) || x < 0 ? 0 : x > 1 ? 1 : x);

/** Circular mean of angles (radians) — lets a shared skill sit between its projects. */
function meanAngle(angles: number[]): number {
  if (angles.length === 0) return -Math.PI / 2;
  const s = angles.reduce((a, t) => a + Math.sin(t), 0);
  const c = angles.reduce((a, t) => a + Math.cos(t), 0);
  return Math.atan2(s, c);
}

export function buildGlobalGraph(input: GlobalGraphInput): GlobalGraph {
  const width = 960;
  const height = 720;
  const cx = width / 2;
  const cy = height / 2;
  const R_COMPANY = 120;
  const R_PROJECT = 215;
  const R_SAT = 300; // skills + people ring

  const nodes: GlobalNode[] = [];
  const edges: GlobalEdge[] = [];
  const at = (r: number, a: number) => ({ x: round(cx + r * Math.cos(a)), y: round(cy + r * Math.sin(a)) });

  nodes.push({ id: "self", kind: "self", label: "You", x: cx, y: cy, weight: 1 });

  const companylessProjects = input.projects.filter((p) => !p.companyId);
  const anchorCount = Math.max(1, input.companies.length + companylessProjects.length);
  let anchor = 0;
  const angleFor = (i: number) => (i / anchorCount) * 2 * Math.PI - Math.PI / 2;
  const projectAngle = new Map<string, number>();
  const placedProjects = new Set<string>();

  // Companies, each fanning out its projects in a small arc.
  for (const c of input.companies) {
    const base = angleFor(anchor++);
    const cp = at(R_COMPANY, base);
    const comProjects = input.projects.filter((p) => p.companyId === c.id);
    nodes.push({
      id: `company:${c.id}`,
      kind: "company",
      label: c.name,
      sub: comProjects.length ? `${comProjects.length} project${comProjects.length === 1 ? "" : "s"}` : undefined,
      href: `/timeline?companyId=${c.id}`,
      x: cp.x,
      y: cp.y,
      weight: clamp01(0.5 + 0.08 * comProjects.length),
    });
    edges.push({ from: "self", to: `company:${c.id}` });
    const span = Math.min((2 * Math.PI) / anchorCount, 0.7);
    comProjects.forEach((p, j) => {
      const a = comProjects.length === 1 ? base : base - span / 2 + (span * j) / (comProjects.length - 1);
      projectAngle.set(p.id, a);
      placedProjects.add(p.id);
      const pp = at(R_PROJECT, a);
      nodes.push({ id: `project:${p.id}`, kind: "project", label: p.name, href: `/projects/${p.id}`, x: pp.x, y: pp.y, weight: clamp01(0.35 + 0.65 * p.weight) });
      edges.push({ from: `company:${c.id}`, to: `project:${p.id}` });
    });
  }

  // Companyless projects hang straight off "You".
  for (const p of companylessProjects) {
    const a = angleFor(anchor++);
    projectAngle.set(p.id, a);
    placedProjects.add(p.id);
    const pp = at(R_PROJECT, a);
    nodes.push({ id: `project:${p.id}`, kind: "project", label: p.name, href: `/projects/${p.id}`, x: pp.x, y: pp.y, weight: clamp01(0.35 + 0.65 * p.weight) });
    edges.push({ from: "self", to: `project:${p.id}` });
  }

  // Skills, positioned at the circular mean of their projects' angles (so a skill
  // shared across companies bridges them). Radius staggered to reduce overlap.
  input.skills.forEach((s, i) => {
    const angles = s.projectIds.map((id) => projectAngle.get(id)).filter((a): a is number => a !== undefined);
    if (angles.length === 0) return;
    const a = meanAngle(angles);
    const sp = at(R_SAT + (i % 2 ? 26 : 0), a);
    nodes.push({
      id: `skill:${s.id}`,
      kind: "skill",
      label: s.name,
      sub: angles.length > 1 ? `${angles.length} projects` : undefined,
      href: `/timeline?skillId=${s.id}`,
      x: sp.x,
      y: sp.y,
      weight: clamp01(0.3 + 0.18 * angles.length),
    });
    for (const pid of s.projectIds) if (placedProjects.has(pid)) edges.push({ from: `project:${pid}`, to: `skill:${s.id}` });
  });

  // People, on the same outer ring, pushed out a touch further than skills.
  input.people.forEach((pn, i) => {
    const angles = pn.projectIds.map((id) => projectAngle.get(id)).filter((a): a is number => a !== undefined);
    if (angles.length === 0) return;
    const a = meanAngle(angles);
    const sp = at(R_SAT + 52 + (i % 2 ? 26 : 0), a);
    nodes.push({ id: `person:${pn.id}`, kind: "person", label: pn.name, sub: pn.kind ?? undefined, x: sp.x, y: sp.y, weight: clamp01(0.35 + 0.12 * angles.length) });
    for (const pid of pn.projectIds) if (placedProjects.has(pid)) edges.push({ from: `project:${pid}`, to: `person:${pn.id}` });
  });

  return {
    nodes,
    edges,
    width,
    height,
    stats: { projects: input.projects.length, companies: input.companies.length, skills: input.skills.length, people: input.people.length },
  };
}

/** Pull the whole career from the DB and build the global graph. */
export async function assembleGlobalGraph(db: Db, userId: string): Promise<GlobalGraph> {
  const [projs, comps, skillRows, personRows] = await Promise.all([
    db.select({ id: project.id, name: project.name, companyId: project.companyId, evidence: project.evidence }).from(project).where(eq(project.userId, userId)),
    db.select({ id: company.id, name: company.name }).from(company).where(eq(company.userId, userId)),
    db
      .select({ sid: skill.id, sname: skill.name, pid: projectSkill.projectId })
      .from(projectSkill)
      .innerJoin(skill, eq(projectSkill.skillId, skill.id))
      .where(eq(skill.userId, userId)),
    db
      .select({ pid: person.id, pname: person.name, kind: person.kind, projId: projectPerson.projectId })
      .from(projectPerson)
      .innerJoin(person, eq(projectPerson.personId, person.id))
      .where(eq(person.userId, userId)),
  ]);

  const maxW = Math.max(1, ...projs.map((p) => evidenceWeight(p.evidence)));
  const projects = projs.map((p) => ({
    id: p.id,
    name: p.name,
    companyId: p.companyId,
    weight: evidenceWeight(p.evidence) / maxW,
  }));

  const skillMap = new Map<string, { id: string; name: string; projectIds: string[] }>();
  for (const r of skillRows) {
    const cur = skillMap.get(r.sid) ?? { id: r.sid, name: r.sname, projectIds: [] };
    if (r.pid) cur.projectIds.push(r.pid);
    skillMap.set(r.sid, cur);
  }
  const peopleMap = new Map<string, { id: string; name: string; kind: string | null; projectIds: string[] }>();
  for (const r of personRows) {
    const cur = peopleMap.get(r.pid) ?? { id: r.pid, name: r.pname, kind: r.kind, projectIds: [] };
    if (r.projId) cur.projectIds.push(r.projId);
    peopleMap.set(r.pid, cur);
  }

  return buildGlobalGraph({
    projects,
    companies: comps,
    skills: [...skillMap.values()],
    people: [...peopleMap.values()],
  });
}

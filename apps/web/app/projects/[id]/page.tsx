import { auth } from "@clerk/nextjs/server";
import { redirect, notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { achievement, company, document, person, project, projectPerson, projectSkill, skill } from "@/db/schema";
import { Container } from "@/app/components/ui/Page";
import { listProjectFiles } from "@/lib/files";
import { parseEvidence } from "@/lib/evidence";
import { assembleEvidenceOverview } from "@/lib/evidence-engine";
import { buildEvidenceGraph } from "@/lib/graph";
import ProjectView from "./ProjectView";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const { id } = await params;

  const [proj] = await db
    .select()
    .from(project)
    .where(and(eq(project.id, id), eq(project.userId, userId)));
  if (!proj) notFound();

  const [skills, people, documents, achievements, comp, overview, files] = await Promise.all([
    db
      .select({ id: skill.id, name: skill.name })
      .from(projectSkill)
      .innerJoin(skill, eq(projectSkill.skillId, skill.id))
      .where(eq(projectSkill.projectId, id)),
    db
      .select({ id: person.id, name: person.name, kind: person.kind, role: projectPerson.roleOnProject })
      .from(projectPerson)
      .innerJoin(person, eq(projectPerson.personId, person.id))
      .where(eq(projectPerson.projectId, id)),
    db.select({ id: document.id, path: document.path }).from(document).where(eq(document.projectId, id)),
    db.select({ id: achievement.id, description: achievement.description, impact: achievement.impact, occurredOn: achievement.occurredOn }).from(achievement).where(eq(achievement.projectId, id)),
    proj.companyId
      ? db.select({ id: company.id, name: company.name }).from(company).where(eq(company.id, proj.companyId))
      : Promise.resolve([] as { id: string; name: string }[]),
    assembleEvidenceOverview(db, userId),
    listProjectFiles(db, userId, proj.evidence),
  ]);

  // Per-skill confidence (consistent with the Evidence page).
  const confById = new Map(overview.skills.map((s) => [s.id, s.confidence]));
  const skillsWithConfidence = skills.map((s) => ({ id: s.id, name: s.name, confidence: confById.get(s.id) ?? null }));

  const ev = parseEvidence(proj.evidence);
  const graph = buildEvidenceGraph({
    project: { id: proj.id, name: proj.name },
    company: comp[0] ?? null,
    skills: skills.map((s) => ({ id: s.id, name: s.name, sub: confById.get(s.id)?.level, weight: confById.get(s.id)?.score ?? 0.5 })),
    people: people.map((p) => ({ id: p.id, name: p.name, kind: p.kind })),
    achievements: achievements.map((a) => ({ id: a.id, label: a.description })),
    fileCount: ev.files || ev.signalIds.length,
    commitCount: ev.commits,
  });

  return (
    <Container size="lg" className="py-10">
      <ProjectView
        projectId={id}
        proj={{
          name: proj.name,
          category: proj.category,
          role: proj.role,
          tags: proj.tags,
          description: proj.description,
          source: proj.source,
          confidence: proj.confidence,
          startDate: proj.startDate,
          endDate: proj.endDate,
          evidence: proj.evidence,
        }}
        company={comp[0] ?? null}
        skills={skillsWithConfidence}
        people={people}
        achievements={achievements.map((a) => ({ id: a.id, description: a.description, impact: a.impact, occurredOn: a.occurredOn }))}
        documents={documents.map((d) => ({ id: d.id, path: d.path ?? "" }))}
        files={files}
        graph={graph}
        evidenceDetail={{ commits: ev.commits, documents: ev.files, signals: ev.signalIds.length, samplePaths: ev.samplePaths }}
      />
    </Container>
  );
}

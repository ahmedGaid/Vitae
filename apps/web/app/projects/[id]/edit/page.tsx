import { auth } from "@clerk/nextjs/server";
import { redirect, notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { achievement, company, person, project, projectPerson, projectSkill, skill } from "@/db/schema";
import { Container, PageHeader } from "@/app/components/ui/Page";
import ProjectEdit from "./ProjectEdit";

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const { id } = await params;

  const [proj] = await db
    .select()
    .from(project)
    .where(and(eq(project.id, id), eq(project.userId, userId)));
  if (!proj) notFound();

  const [skills, people, achievements, comp, companyList, peopleRoster] = await Promise.all([
    db
      .select({ name: skill.name })
      .from(projectSkill)
      .innerJoin(skill, eq(projectSkill.skillId, skill.id))
      .where(eq(projectSkill.projectId, id)),
    db
      .select({ name: person.name, kind: person.kind, role: projectPerson.roleOnProject })
      .from(projectPerson)
      .innerJoin(person, eq(projectPerson.personId, person.id))
      .where(eq(projectPerson.projectId, id)),
    db
      .select({ description: achievement.description, impact: achievement.impact, occurredOn: achievement.occurredOn })
      .from(achievement)
      .where(eq(achievement.projectId, id)),
    proj.companyId
      ? db.select({ name: company.name }).from(company).where(eq(company.id, proj.companyId))
      : Promise.resolve([] as { name: string }[]),
    db.select({ name: company.name }).from(company).where(eq(company.userId, userId)).orderBy(asc(company.name)),
    db.select({ name: person.name }).from(person).where(eq(person.userId, userId)).orderBy(asc(person.name)),
  ]);

  return (
    <Container className="py-10">
      <PageHeader title="Edit project" description="Fix anything Vitae reconstructed imperfectly — the company, the people you worked with, skills, or dates." />
      <div className="mt-6">
        <ProjectEdit
          id={id}
          initial={{
            name: proj.name,
            description: proj.description ?? "",
            category: proj.category ?? "",
            role: proj.role ?? "",
            company: comp[0]?.name ?? "",
            tags: proj.tags ?? [],
            skills: skills.map((s) => s.name),
            people: people.map((p) => ({ name: p.name, kind: p.kind ?? "", role: p.role ?? "" })),
            achievements: achievements.map((a) => ({ description: a.description, impact: a.impact ?? "", occurredOn: a.occurredOn ?? "" })),
            startDate: proj.startDate ?? "",
            endDate: proj.endDate ?? "",
          }}
          companyOptions={companyList.map((c) => c.name)}
          peopleOptions={peopleRoster.map((p) => p.name)}
        />
      </div>
    </Container>
  );
}

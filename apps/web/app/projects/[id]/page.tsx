import { auth } from "@clerk/nextjs/server";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { document, person, project, projectPerson, projectSkill, skill } from "@/db/schema";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const { id } = await params;

  const [proj] = await db
    .select()
    .from(project)
    .where(and(eq(project.id, id), eq(project.userId, userId)));
  if (!proj) notFound();

  const skills = await db
    .select({ id: skill.id, name: skill.name })
    .from(projectSkill)
    .innerJoin(skill, eq(projectSkill.skillId, skill.id))
    .where(eq(projectSkill.projectId, id));

  const people = await db
    .select({ id: person.id, name: person.name, kind: person.kind })
    .from(projectPerson)
    .innerJoin(person, eq(projectPerson.personId, person.id))
    .where(eq(projectPerson.projectId, id));

  const documents = await db
    .select({ id: document.id, path: document.path })
    .from(document)
    .where(eq(document.projectId, id));

  const range = [proj.startDate, proj.endDate].filter(Boolean).join(" → ") || "dates unknown";

  return (
    <div className="flex flex-1 flex-col px-6 py-12">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/timeline" className="text-sm hover:underline">← Timeline</Link>
          {proj.source === "ai_suggested" && (
            <span className="text-xs text-zinc-400">
              AI-reconstructed{proj.confidence != null ? ` · ${Math.round(proj.confidence * 100)}%` : ""}
            </span>
          )}
        </div>

        <h1 className="text-2xl font-semibold tracking-tight">{proj.name}</h1>
        <p className="mt-1 text-sm text-zinc-500">{range}</p>
        {proj.description && (
          <p className="mt-4 text-zinc-700 dark:text-zinc-300">{proj.description}</p>
        )}

        <Section title={`Skills (${skills.length})`}>
          {skills.length === 0 ? (
            <Empty>No skills linked.</Empty>
          ) : (
            <div className="flex flex-wrap gap-2">
              {skills.map((s) => (
                <span key={s.id} className="rounded-full bg-black/[.06] px-3 py-1 text-sm dark:bg-white/[.1]">
                  {s.name}
                </span>
              ))}
            </div>
          )}
        </Section>

        <Section title={`People (${people.length})`}>
          {people.length === 0 ? (
            <Empty>No people linked yet.</Empty>
          ) : (
            <ul className="list-disc pl-5 text-sm">
              {people.map((p) => (
                <li key={p.id}>{p.name}{p.kind ? ` — ${p.kind}` : ""}</li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={`Documents (${documents.length})`}>
          {documents.length === 0 ? (
            <Empty>No documents linked yet.</Empty>
          ) : (
            <ul className="list-disc pl-5 text-sm font-mono break-all">
              {documents.map((d) => (
                <li key={d.id}>{d.path}</li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">{title}</h2>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-zinc-400">{children}</p>;
}

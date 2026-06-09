import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@/db";
import { Container, PageHeader } from "@/app/components/ui/Page";
import { assembleHiddenWork, type HiddenKind } from "@/lib/hidden-work";

const KIND_LABEL: Record<HiddenKind, string> = {
  "orphan-signals": "Uncaptured",
  "skill-thin": "Under-represented",
  "no-achievements": "Missing wins",
  "timeline-gap": "Gap",
};

export default async function HiddenWorkPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const findings = await assembleHiddenWork(db, userId);

  return (
    <Container size="lg" className="py-10">
      <PageHeader
        title="Hidden work"
        description="Work you've probably forgotten — found in evidence Vitae already has. Nothing here is invented; each finding points at real gaps between what you captured and what made it into your story."
      />

      <div className="mt-6">
        {findings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-12 text-center">
            <div className="text-base font-semibold">Nothing hiding right now</div>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
              Your captured evidence is well-represented in your projects, skills, and achievements. Capture more work
              (<Link href="/projects/import" className="text-foreground underline">add a folder</Link> or run the agent) and Vitae will re-check.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {findings.map((f) => (
              <li key={f.id} className="rounded-2xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                      {KIND_LABEL[f.kind]}
                    </span>
                    <h2 className="mt-1 text-base font-bold tracking-[-0.01em]">{f.title}</h2>
                    <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">{f.detail}</p>
                  </div>
                  <Link
                    href={f.href}
                    className="shrink-0 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-px"
                  >
                    {f.cta}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Container>
  );
}

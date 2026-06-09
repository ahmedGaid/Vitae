import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { db } from "@/db";
import { Container, PageHeader } from "@/app/components/ui/Page";
import { assembleGlobalGraph } from "@/lib/global-graph";
import GlobalGraphView from "./GlobalGraphView";

// The global cross-entity Evidence Graph — your whole career as one connected map.
export default async function GraphPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const graph = await assembleGlobalGraph(db, userId);
  const empty = graph.stats.projects === 0;

  return (
    <Container size="lg" className="py-10">
      <PageHeader
        title="Your career graph"
        description="Everything Vitae has reconstructed, as one connected map — companies, projects, the skills that bridge them, and the people you worked with. Click any node to follow it."
      />
      <div className="mt-6">
        {empty ? (
          <div className="rounded-2xl border border-dashed border-border p-12 text-center">
            <div className="text-base font-semibold">Nothing to graph yet</div>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
              Reconstruct some work first —{" "}
              <Link href="/projects/import" className="text-foreground underline">add a folder as a project</Link>, or run the
              desktop agent and approve suggestions in{" "}
              <Link href="/review" className="text-foreground underline">review</Link>.
            </p>
          </div>
        ) : (
          <GlobalGraphView graph={graph} />
        )}
      </div>
    </Container>
  );
}

import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { and, eq, count } from "drizzle-orm";
import { db } from "@/db";
import { event, project, suggestion } from "@/db/schema";
import { Container, PageHeader } from "@/app/components/ui/Page";
import DashboardContent from "./DashboardContent";

// Protected shell. Middleware already gates /dashboard, but we resolve the user
// here to render their name and the real state of their career memory.
export default async function DashboardPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const user = await currentUser();
  const name =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    "there";

  const [{ pending } = { pending: 0 }] = await db
    .select({ pending: count() })
    .from(suggestion)
    .where(and(eq(suggestion.userId, userId), eq(suggestion.status, "pending")));
  const [{ projects } = { projects: 0 }] = await db
    .select({ projects: count() })
    .from(project)
    .where(eq(project.userId, userId));
  const [{ events } = { events: 0 }] = await db
    .select({ events: count() })
    .from(event)
    .where(eq(event.userId, userId));

  return (
    <Container size="lg" className="py-10">
      <PageHeader
        title={`Welcome, ${name}.`}
        description="Your career memory — captured from your files, understood, and searchable."
      />
      <DashboardContent pending={pending} projects={projects} events={events} />
    </Container>
  );
}

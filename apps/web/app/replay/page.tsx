import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/app/components/ui/Page";
import CareerReplayView from "./CareerReplayView";

export default async function ReplayPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  return (
    <Container size="lg" className="py-10">
      <PageHeader
        title="Career replay"
        description="Your career as a story, not a file list — written from your real projects, oldest to newest. Nothing invented; every chapter is anchored to work you did."
      />
      <div className="mt-6">
        <CareerReplayView />
      </div>
    </Container>
  );
}

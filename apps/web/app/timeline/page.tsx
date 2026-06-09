import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/app/components/ui/Page";
import Timeline from "./Timeline";

export default async function TimelinePage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <Container className="py-10">
      <PageHeader
        title="Your timeline"
        description="Everything you've approved, newest first. Open a project for its full detail."
      />
      <div className="mt-6">
        <Suspense fallback={null}>
          <Timeline />
        </Suspense>
      </div>
    </Container>
  );
}

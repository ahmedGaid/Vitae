import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/app/components/ui/Page";
import OpportunityView from "./OpportunityView";

export default async function OpportunityPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  return (
    <Container size="lg" className="py-10">
      <PageHeader
        title="Opportunity match"
        description="Paste a job description. Vitae scores the fit against your real evidence, names the strengths that back it, and flags honest gaps — then tailors a CV toward it."
      />
      <div className="mt-6">
        <OpportunityView />
      </div>
    </Container>
  );
}

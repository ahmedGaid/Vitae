import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/app/components/ui/Page";
import CareerDnaView from "./CareerDnaView";

export default async function DnaPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  return (
    <Container size="lg" className="py-10">
      <PageHeader
        title="Career DNA"
        description="The shape of how you work, inferred from your real projects and skills — not a quiz. Every trait points back to evidence Vitae already has."
      />
      <div className="mt-6">
        <CareerDnaView />
      </div>
    </Container>
  );
}

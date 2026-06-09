import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/app/components/ui/Page";
import CvBuilder from "./CvBuilder";

export default async function CvPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <Container className="py-10">
      <PageHeader
        title="Build a CV"
        description="Generated from your approved work — every line shows the evidence behind it, so you can stand behind it."
      />
      <div className="mt-6">
        <CvBuilder />
      </div>
    </Container>
  );
}

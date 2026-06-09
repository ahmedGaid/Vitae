import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { assembleEvidenceOverview } from "@/lib/evidence-engine";
import { Container } from "@/app/components/ui/Page";
import EvidenceView from "./EvidenceView";

export const metadata = { title: "Evidence · Vitae" };

export default async function EvidencePage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const overview = await assembleEvidenceOverview(db, userId);
  return (
    <Container size="lg" className="py-10">
      <EvidenceView overview={overview} />
    </Container>
  );
}

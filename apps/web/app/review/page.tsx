import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/app/components/ui/Page";
import ReviewQueue from "./ReviewQueue";

// Protected review queue — approve/edit/reject AI suggestions before they become
// real records.
export default async function ReviewPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <Container className="py-10">
      <PageHeader
        title="Review queue"
        description="Projects Vitae reconstructed from your captured work. Edit anything, then approve to add it to your timeline. Nothing is saved until you approve."
      />
      <div className="mt-6">
        <ReviewQueue />
      </div>
    </Container>
  );
}

import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/app/components/ui/Page";
import FolderImport from "./FolderImport";

export default async function ImportPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <Container className="py-10">
      <PageHeader
        title="Add a folder as a project"
        description="Pick a folder on this computer. Vitae records its files (names and paths only, never the contents) and creates a project you can browse, ask about, and put on a CV."
      />
      <div className="mt-6">
        <FolderImport />
      </div>
    </Container>
  );
}

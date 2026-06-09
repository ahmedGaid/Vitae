import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/app/components/ui/Page";
import Chat from "./Chat";

export default async function ChatPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <Container className="flex flex-1 flex-col py-10">
      <PageHeader
        title="Ask your career"
        description="Answers are grounded only in your approved timeline, with citations you can open."
      />
      <div className="mt-6 flex flex-1 flex-col">
        <Chat />
      </div>
    </Container>
  );
}

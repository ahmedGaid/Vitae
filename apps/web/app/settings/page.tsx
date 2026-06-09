import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Container, PageHeader } from "@/app/components/ui/Page";
import SettingsLists from "./SettingsLists";
import LlmKey from "./LlmKey";
import ConnectionsView from "@/app/connections/ConnectionsView";

// Per-user settings: the controlled lists (category, role, tag, skill) that drive
// the dropdowns in review/approve and manual entry, plus connected evidence sources.
export default async function SettingsPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <Container size="lg" className="py-10">
      <PageHeader
        title="Settings"
        description="Your controlled lists drive the dropdowns when you review suggestions and add projects. Connected sources bring in evidence from beyond this machine."
      />
      <SettingsLists />
      <div className="mt-10 border-t pt-10">
        <LlmKey />
      </div>
      <div className="mt-10 border-t pt-10">
        <ConnectionsView embedded />
      </div>
    </Container>
  );
}

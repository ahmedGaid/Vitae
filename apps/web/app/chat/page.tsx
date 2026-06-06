import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import Chat from "./Chat";

export default async function ChatPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <div className="flex flex-1 flex-col px-6 py-12">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">Ask your career</h1>
          <Link href="/dashboard" className="text-sm hover:underline">← Dashboard</Link>
        </div>
        <Chat />
      </div>
    </div>
  );
}

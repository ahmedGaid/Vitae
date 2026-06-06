import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import ReviewQueue from "./ReviewQueue";

// Protected review queue — approve/edit/reject AI suggestions before they become
// real records.
export default async function ReviewPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <div className="flex flex-1 flex-col px-6 py-12">
      <div className="mx-auto w-full max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">Review queue</h1>
          <Link href="/dashboard" className="text-sm hover:underline">
            ← Dashboard
          </Link>
        </div>
        <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
          AI-proposed projects from your captured work. Edit anything, then approve
          to add it to your timeline — or reject it. Nothing is saved until you
          approve.
        </p>
        <ReviewQueue />
      </div>
    </div>
  );
}

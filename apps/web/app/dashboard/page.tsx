import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, eq, count } from "drizzle-orm";
import { db } from "@/db";
import { suggestion } from "@/db/schema";
import DeviceKeys from "./DeviceKeys";

// Protected shell. Middleware already gates /dashboard, but we resolve the user
// here to render their name and confirm the authed round-trip.
export default async function DashboardPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const user = await currentUser();
  const name =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    "there";

  const [{ pending } = { pending: 0 }] = await db
    .select({ pending: count() })
    .from(suggestion)
    .where(and(eq(suggestion.userId, userId), eq(suggestion.status, "pending")));

  return (
    <div className="flex flex-1 flex-col gap-6 px-6 py-12">
      <div className="mx-auto w-full max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome, {name}.
        </h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          This is your Vitae dashboard shell (C1). Next milestones:
        </p>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-zinc-600 dark:text-zinc-400">
          <li>C2 — run the desktop agent to capture your files + git history.</li>
          <li>C3 — the understanding worker turns signals into suggestions.</li>
          <li>C4 — review &amp; approve suggestions.</li>
          <li>C5 — your timeline.</li>
          <li>C6 — ask your career questions.</li>
        </ul>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link
            href="/review"
            className="flex items-center justify-between rounded-lg border border-black/[.08] p-4 transition-colors hover:bg-black/[.03] dark:border-white/[.145] dark:hover:bg-white/[.05]"
          >
            <span className="font-medium">Review queue</span>
            <span className="text-sm text-zinc-500">
              {pending > 0 ? `${pending} pending →` : "none →"}
            </span>
          </Link>
          <Link
            href="/timeline"
            className="flex items-center justify-between rounded-lg border border-black/[.08] p-4 transition-colors hover:bg-black/[.03] dark:border-white/[.145] dark:hover:bg-white/[.05]"
          >
            <span className="font-medium">Timeline</span>
            <span className="text-sm text-zinc-500">your work →</span>
          </Link>
          <Link
            href="/chat"
            className="flex items-center justify-between rounded-lg border border-black/[.08] p-4 transition-colors hover:bg-black/[.03] dark:border-white/[.145] dark:hover:bg-white/[.05] sm:col-span-2"
          >
            <span className="font-medium">Ask your career</span>
            <span className="text-sm text-zinc-500">Q&amp;A over your timeline →</span>
          </Link>
        </div>

        <DeviceKeys />
      </div>
    </div>
  );
}

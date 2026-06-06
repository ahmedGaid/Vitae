import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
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
        <p className="mt-6 text-xs text-zinc-500">
          Verify the authed API:{" "}
          <code className="rounded bg-black/[.05] px-1 py-0.5 dark:bg-white/[.08]">
            GET /api/me
          </code>{" "}
          returns your app_user row.
        </p>

        <DeviceKeys />
      </div>
    </div>
  );
}

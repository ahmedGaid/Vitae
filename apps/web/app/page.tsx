import Link from "next/link";
import { Show, SignInButton } from "@clerk/nextjs";

export default function Home() {
  return (
    <div className="flex flex-1 items-center justify-center px-6">
      <main className="flex w-full max-w-2xl flex-col gap-6 py-24">
        <h1 className="text-4xl font-semibold leading-tight tracking-tight text-black dark:text-zinc-50">
          Your career memory, reconstructed.
        </h1>
        <p className="text-lg leading-8 text-zinc-600 dark:text-zinc-400">
          Point Vitae at your folders and git repos. It reconstructs years of work
          into an approvable timeline you can search and ask questions about.
        </p>
        {/* Egress-honest copy (spec egress contract): no "nothing leaves" claim. */}
        <p className="text-sm leading-6 text-zinc-500">
          Your raw files stay on your device; short snippets + metadata are sent to
          the AI to understand your work.
        </p>
        <div className="flex gap-3">
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="h-11 rounded-full bg-foreground px-6 text-background transition-colors hover:opacity-90">
                Get started
              </button>
            </SignInButton>
          </Show>
          <Show when="signed-in">
            <Link
              href="/dashboard"
              className="flex h-11 items-center rounded-full bg-foreground px-6 text-background transition-colors hover:opacity-90"
            >
              Go to dashboard
            </Link>
          </Show>
        </div>
      </main>
    </div>
  );
}

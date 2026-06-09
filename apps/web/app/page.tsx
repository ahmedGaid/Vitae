"use client";

import Link from "next/link";
import { ClerkLoaded, ClerkLoading, Show, SignInButton } from "@clerk/nextjs";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";

const STEPS = [
  { k: "Capture", d: "A desktop agent reads your folders and git history — derived signals only, never your raw files." },
  { k: "Understand", d: "Vitae reconstructs projects, skills, and dates, and proposes them for your approval." },
  { k: "Ask", d: "Search your timeline and ask questions, answered only from what you approved." },
];

export default function Home() {
  const [css, theme] = useStyletron();

  return (
    <div className={css({ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 24px" })}>
      <main className={css({ width: "100%", maxWidth: "46rem", padding: "88px 0" })}>
        <h1
          className={css({
            margin: 0,
            fontWeight: 800,
            fontSize: "clamp(2.5rem, 5.5vw, 4rem)",
            lineHeight: 1.03,
            letterSpacing: "-0.035em",
            textWrap: "balance",
          } as never)}
        >
          Your career memory, reconstructed.
        </h1>
        <p className={css({ marginTop: "22px", maxWidth: "56ch", fontSize: "19px", lineHeight: 1.55, color: theme.colors.contentSecondary, textWrap: "pretty" } as never)}>
          Point Vitae at your folders and git repos. It reconstructs years of work into an
          approvable timeline you can search and ask questions about.
        </p>

        <div className={css({ display: "inline-flex", alignItems: "center", gap: "8px", marginTop: "16px", padding: "6px 12px", borderRadius: "999px", border: `1px solid ${theme.colors.borderOpaque}`, ...theme.typography.LabelSmall, color: theme.colors.contentSecondary })}>
          <span className={css({ width: "6px", height: "6px", borderRadius: "50%", backgroundColor: theme.colors.positive })} aria-hidden />
          Raw files stay on your device. Only short snippets and metadata are sent to the AI.
        </div>

        {/* Reserve the CTA height so the page doesn't shift while Clerk resolves
            auth state; show a skeleton during load instead of an empty gap. */}
        <div className={css({ marginTop: "28px", display: "flex", gap: "12px", minHeight: "48px" })}>
          <ClerkLoading>
            <div
              aria-hidden
              className={css({ width: "152px", height: "48px", borderRadius: "8px", backgroundColor: theme.colors.backgroundSecondary })}
            />
          </ClerkLoading>
          <ClerkLoaded>
            <Show when="signed-out">
              <SignInButton mode="modal">
                <Button size="large">Get started</Button>
              </SignInButton>
            </Show>
            <Show when="signed-in">
              <Link href="/dashboard" className={css({ textDecoration: "none" })}>
                <Button size="large">Go to dashboard</Button>
              </Link>
            </Show>
          </ClerkLoaded>
        </div>

        <ol className={css({ margin: "64px 0 0", padding: "32px 0 0", listStyle: "none", borderTop: `1px solid ${theme.colors.borderOpaque}`, display: "grid", gridTemplateColumns: "1fr", gap: "24px", [theme.mediaQuery.medium]: { gridTemplateColumns: "repeat(3, 1fr)" } })}>
          {STEPS.map((s, i) => (
            <li key={s.k}>
              <div className={css({ display: "flex", alignItems: "center", gap: "8px", ...theme.typography.LabelMedium })}>
                <span className={css({ display: "grid", placeItems: "center", width: "20px", height: "20px", borderRadius: "50%", backgroundColor: theme.colors.backgroundSecondary, ...theme.typography.LabelXSmall, color: theme.colors.contentSecondary })}>
                  {i + 1}
                </span>
                {s.k}
              </div>
              <p className={css({ margin: "6px 0 0", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, lineHeight: 1.5 })}>{s.d}</p>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}

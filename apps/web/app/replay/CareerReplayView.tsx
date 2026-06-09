"use client";

import { useState } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { useToast } from "@/app/components/ui/Toast";
import type { ReplayChapter } from "@/lib/career-replay";

type ReplayResponse = { chapters?: ReplayChapter[]; method: string; message?: string };

export default function CareerReplayView() {
  const [css, theme] = useStyletron();
  const toast = useToast();
  const [data, setData] = useState<ReplayResponse | null>(null);
  const [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    try {
      const res = await fetch("/api/replay", { method: "POST" });
      const d = (await res.json()) as ReplayResponse;
      if (!res.ok) toast({ message: (d as { error?: string }).error ?? "Couldn't write your story.", variant: "danger" });
      else setData(d);
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  const card = css({ border: `1px solid ${theme.colors.borderOpaque}`, borderRadius: "14px", backgroundColor: theme.colors.backgroundPrimary, padding: "24px" });

  if (!data) {
    return (
      <div className={card}>
        <p className={css({ margin: "0 0 16px", ...theme.typography.ParagraphMedium, color: theme.colors.contentSecondary, maxWidth: "56ch" })}>
          Vitae will tell the story of your work, chapter by chapter, straight from your timeline.
        </p>
        <Button onClick={generate} isLoading={busy} disabled={busy} size="large">Play my career</Button>
      </div>
    );
  }

  if (data.method === "no-data" || !data.chapters || data.chapters.length === 0) {
    return (
      <div className={card}>
        <div className={css({ ...theme.typography.HeadingXSmall })}>No story yet</div>
        <p className={css({ marginTop: "8px", marginBottom: "16px", maxWidth: "52ch", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
          {data.message ?? "Reconstruct and approve some projects first."}
        </p>
        <Link href="/projects/import" className={css({ textDecoration: "none" })}><Button>Add a folder</Button></Link>
      </div>
    );
  }

  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "12px" })}>
      <ol className={css({ position: "relative", listStyle: "none", margin: 0, padding: 0, borderLeft: `2px solid ${theme.colors.borderOpaque}`, paddingLeft: "24px", display: "flex", flexDirection: "column", gap: "24px" })}>
        {data.chapters.map((c, i) => (
          <li key={i} className={css({ position: "relative" })}>
            <span className={css({ position: "absolute", left: "-30px", top: "5px", width: "11px", height: "11px", borderRadius: "50%", backgroundColor: theme.colors.contentPrimary, boxShadow: `0 0 0 4px ${theme.colors.backgroundPrimary}` })} />
            <div className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, fontVariantNumeric: "tabular-nums" })}>{c.period}</div>
            <h2 className={css({ margin: "2px 0 0", ...theme.typography.HeadingXSmall })}>{c.title}</h2>
            <p className={css({ margin: "8px 0 0", maxWidth: "64ch", ...theme.typography.ParagraphMedium, color: theme.colors.contentSecondary, lineHeight: 1.6 })}>{c.story}</p>
          </li>
        ))}
      </ol>
      <div className={css({ marginTop: "8px", display: "flex", alignItems: "center", gap: "12px" })}>
        <Button kind="tertiary" onClick={generate} isLoading={busy} disabled={busy}>Replay</Button>
        {!data.method?.startsWith("llm") && (
          <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>Plain summary — add an AI key in Settings for a written narrative.</span>
        )}
      </div>
    </div>
  );
}

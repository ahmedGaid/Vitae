"use client";

import { useState } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Textarea } from "baseui/textarea";
import { useToast } from "@/app/components/ui/Toast";
import type { OppMatch } from "@/lib/opportunity";

type OppResponse = Partial<OppMatch> & { method: string; message?: string };

export default function OpportunityView() {
  const [css, theme] = useStyletron();
  const toast = useToast();
  const [jd, setJd] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OppResponse | null>(null);

  async function match() {
    if (jd.trim().length < 20) {
      toast({ message: "Paste a fuller job description first.", variant: "danger" });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/opportunity", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobDescription: jd }),
      });
      const d = (await res.json()) as OppResponse;
      if (!res.ok) toast({ message: (d as { error?: string }).error ?? "Couldn't run the match.", variant: "danger" });
      else setResult(d);
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  const cardStyle = { border: `1px solid ${theme.colors.borderOpaque}`, borderRadius: "14px", backgroundColor: theme.colors.backgroundPrimary, padding: "20px" } as const;
  const card = css(cardStyle);
  const scoreColor = (n: number) => (n >= 70 ? theme.colors.contentPositive : n >= 40 ? theme.colors.contentWarning : theme.colors.contentNegative);

  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "16px" })}>
      <div className={card}>
        <Textarea
          value={jd}
          onChange={(e) => setJd(e.currentTarget.value)}
          aria-label="Job description"
          placeholder="Paste the job description here…"
          rows={7}
        />
        <div className={css({ marginTop: "12px" })}>
          <Button onClick={match} isLoading={busy} disabled={busy}>Match against my evidence</Button>
        </div>
      </div>

      {result && result.method === "no-data" && (
        <div className={card}>
          <div className={css({ ...theme.typography.HeadingXSmall })}>Nothing to match yet</div>
          <p className={css({ marginTop: "8px", maxWidth: "52ch", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>{result.message}</p>
        </div>
      )}

      {result && typeof result.score === "number" && (
        <>
          <div className={css({ ...cardStyle, display: "flex", alignItems: "center", gap: "24px", flexWrap: "wrap" })}>
            <div className={css({ textAlign: "center", minWidth: "120px" })}>
              <div className={css({ fontSize: "56px", fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1, color: scoreColor(result.score), fontVariantNumeric: "tabular-nums" })}>{result.score}</div>
              <div className={css({ ...theme.typography.LabelXSmall, textTransform: "uppercase", letterSpacing: "0.08em", color: theme.colors.contentTertiary, marginTop: "6px" })}>Match score</div>
            </div>
            {result.summary && <p className={css({ flex: 1, minWidth: "240px", margin: 0, ...theme.typography.ParagraphMedium, color: theme.colors.contentSecondary, lineHeight: 1.5 })}>{result.summary}</p>}
          </div>

          {result.strengths && result.strengths.length > 0 && (
            <div className={card}>
              <h2 className={css({ margin: "0 0 12px", ...theme.typography.HeadingXSmall })}>What backs you</h2>
              <ul className={css({ margin: 0, paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" })}>
                {result.strengths.map((s, i) => (
                  <li key={i}>
                    <span className={css({ ...theme.typography.LabelMedium })}>{s.point}</span>
                    <span className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}> — {s.evidence}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.gaps && result.gaps.length > 0 && (
            <div className={card}>
              <h2 className={css({ margin: "0 0 12px", ...theme.typography.HeadingXSmall })}>Honest gaps</h2>
              <div className={css({ display: "flex", flexWrap: "wrap", gap: "8px" })}>
                {result.gaps.map((g, i) => (
                  <span key={i} className={css({ border: `1px solid ${theme.colors.borderOpaque}`, borderRadius: "999px", padding: "4px 12px", ...theme.typography.LabelSmall, color: theme.colors.contentSecondary })}>{g}</span>
                ))}
              </div>
            </div>
          )}

          <div>
            <Link href="/cv" className={css({ textDecoration: "none" })}>
              <Button kind="secondary">Tailor a CV for this role →</Button>
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

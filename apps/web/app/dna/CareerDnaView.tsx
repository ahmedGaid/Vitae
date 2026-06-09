"use client";

import { useState } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { useToast } from "@/app/components/ui/Toast";
import type { CareerDna, DnaTrait } from "@/lib/career-dna";

type DnaResponse = Partial<CareerDna> & { method: string; message?: string };

export default function CareerDnaView() {
  const [css, theme] = useStyletron();
  const toast = useToast();
  const [dna, setDna] = useState<DnaResponse | null>(null);
  const [busy, setBusy] = useState(false);

  async function reveal() {
    setBusy(true);
    try {
      const res = await fetch("/api/dna", { method: "POST" });
      const d = (await res.json()) as DnaResponse;
      if (!res.ok) toast({ message: (d as { error?: string }).error ?? "Couldn't read your DNA.", variant: "danger" });
      else setDna(d);
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  const cardStyle = { border: `1px solid ${theme.colors.borderOpaque}`, borderRadius: "14px", backgroundColor: theme.colors.backgroundPrimary, padding: "24px" } as const;
  const card = css(cardStyle);

  if (!dna) {
    return (
      <div className={card}>
        <p className={css({ margin: "0 0 16px", ...theme.typography.ParagraphMedium, color: theme.colors.contentSecondary, maxWidth: "56ch" })}>
          Vitae will read your archetype straight from the projects and skills you&apos;ve reconstructed. Nothing to fill in.
        </p>
        <Button onClick={reveal} isLoading={busy} disabled={busy} size="large">Reveal my Career DNA</Button>
      </div>
    );
  }

  if (dna.method === "no-data" || !dna.archetype) {
    return (
      <div className={card}>
        <div className={css({ ...theme.typography.HeadingXSmall })}>Not enough work yet</div>
        <p className={css({ marginTop: "8px", marginBottom: "16px", maxWidth: "52ch", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
          {dna.message ?? "Reconstruct and approve some projects first."}
        </p>
        <Link href="/projects/import" className={css({ textDecoration: "none" })}><Button>Add a folder</Button></Link>
      </div>
    );
  }

  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "16px" })}>
      <div className={css({ ...cardStyle, padding: "32px", textAlign: "center" })}>
        <div className={css({ ...theme.typography.LabelXSmall, textTransform: "uppercase", letterSpacing: "0.1em", color: theme.colors.contentTertiary })}>Your archetype</div>
        <div className={css({ fontSize: "clamp(2rem, 5vw, 3.25rem)", fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.05, marginTop: "8px" })}>{dna.archetype}</div>
        {dna.tagline && <div className={css({ marginTop: "12px", ...theme.typography.ParagraphLarge, color: theme.colors.contentSecondary, maxWidth: "40ch", marginLeft: "auto", marginRight: "auto" })}>{dna.tagline}</div>}
      </div>

      {dna.traits && dna.traits.length > 0 && (
        <div className={css({ display: "grid", gridTemplateColumns: "1fr", gap: "12px", [theme.mediaQuery.medium]: { gridTemplateColumns: "1fr 1fr" } })}>
          {dna.traits.map((t: DnaTrait, i) => (
            <div key={i} className={card}>
              <div className={css({ ...theme.typography.LabelLarge })}>{t.name}</div>
              <p className={css({ margin: "6px 0 0", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, lineHeight: 1.5 })}>{t.evidence}</p>
            </div>
          ))}
        </div>
      )}

      <div className={css({ display: "flex", alignItems: "center", gap: "12px" })}>
        <Button kind="tertiary" onClick={reveal} isLoading={busy} disabled={busy}>Re-read</Button>
        {dna.method?.startsWith("llm") ? null : (
          <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>
            Heuristic read — add an AI key in Settings for a sharper profile.
          </span>
        )}
      </div>
    </div>
  );
}

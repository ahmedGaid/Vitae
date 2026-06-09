"use client";

import Link from "next/link";
import { useStyletron } from "baseui";
import { ConfidenceBar } from "@/app/components/bw/ConfidenceBar";
import type { EvidenceOverview } from "@/lib/evidence-engine";

function fmtNum(n: number): string {
  return n.toLocaleString();
}

export default function EvidenceView({ overview }: { overview: EvidenceOverview }) {
  const [css, theme] = useStyletron();
  const { totals, projects, skills } = overview;
  const empty = totals.projects === 0;

  const stats = [
    { label: "Documents", value: totals.documents },
    { label: "Commits", value: totals.commits },
    { label: "Signals", value: totals.signals },
    { label: "Projects", value: totals.projects },
    { label: "Skills", value: totals.skills },
  ];

  const sectionTitle = css({ ...theme.typography.LabelLarge, marginBottom: "12px" });
  const card = css({
    border: `1px solid ${theme.colors.borderOpaque}`,
    borderRadius: "14px",
    backgroundColor: theme.colors.backgroundPrimary,
    overflow: "hidden",
  });
  const maxWeight = Math.max(1, ...projects.map((p) => p.weight));

  return (
    <div>
      <header className={css({ marginBottom: "28px" })}>
        <h1 className={css({ ...theme.typography.HeadingLarge, margin: 0 })}>Evidence</h1>
        <p className={css({ ...theme.typography.ParagraphMedium, color: theme.colors.contentSecondary, marginTop: "6px", maxWidth: "44rem" })}>
          The receipts behind your career. Every project and skill below is backed by
          real files and commits Vitae captured from your machine — nothing here is
          asserted without evidence.
        </p>
      </header>

      {empty ? (
        <div
          className={css({
            border: `1px dashed ${theme.colors.borderOpaque}`,
            borderRadius: "14px",
            padding: "48px 20px",
            textAlign: "center",
          })}
        >
          <div className={css({ ...theme.typography.LabelMedium })}>No evidence yet</div>
          <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, maxWidth: "28rem", margin: "6px auto 0" })}>
            Point Vitae at a folder to start building evidence:{" "}
            <Link href="/projects/import" className={css({ color: theme.colors.contentPrimary, textDecoration: "underline" })}>
              add a folder as a project
            </Link>
            , or run the desktop agent and approve suggestions in{" "}
            <Link href="/review" className={css({ color: theme.colors.contentPrimary, textDecoration: "underline" })}>
              review
            </Link>
            .
          </div>
        </div>
      ) : (
        <>
          {/* Totals strip */}
          <div
            className={css({
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              gap: "1px",
              backgroundColor: theme.colors.borderOpaque,
              border: `1px solid ${theme.colors.borderOpaque}`,
              borderRadius: "14px",
              overflow: "hidden",
              marginBottom: "32px",
              [theme.mediaQuery.medium]: { gridTemplateColumns: "repeat(5, 1fr)" },
            })}
          >
            {stats.map((s) => (
              <div key={s.label} className={css({ backgroundColor: theme.colors.backgroundPrimary, padding: "18px 18px 16px" })}>
                <div className={css({ fontSize: "28px", fontWeight: 800, letterSpacing: "-0.025em", lineHeight: 1.05, fontVariantNumeric: "tabular-nums" })}>{fmtNum(s.value)}</div>
                <div className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, marginTop: "6px", textTransform: "uppercase", letterSpacing: "0.06em" })}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* Strongest evidence (projects by weight) */}
          <section className={css({ marginBottom: "36px" })}>
            <h2 className={sectionTitle}>Strongest evidence</h2>
            <div className={card}>
              {projects.slice(0, 8).map((p, i) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className={css({
                    display: "block",
                    padding: "14px 18px",
                    textDecoration: "none",
                    color: "inherit",
                    borderTop: i === 0 ? "none" : `1px solid ${theme.colors.borderOpaque}`,
                    ":hover": { backgroundColor: theme.colors.backgroundSecondary },
                  })}
                >
                  <div className={css({ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "12px" })}>
                    <span className={css({ ...theme.typography.LabelMedium, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>{p.name}</span>
                    <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, flexShrink: 0, fontVariantNumeric: "tabular-nums" })}>
                      {[
                        p.commits ? `${fmtNum(p.commits)} commits` : null,
                        p.documents ? `${fmtNum(p.documents)} docs` : null,
                        !p.commits && !p.documents && p.signals ? `${fmtNum(p.signals)} signals` : null,
                      ].filter(Boolean).join(" · ") || "no evidence"}
                    </span>
                  </div>
                  <div
                    className={css({ marginTop: "8px", height: "5px", borderRadius: "3px", backgroundColor: theme.colors.backgroundTertiary, overflow: "hidden" })}
                  >
                    <span className={css({ display: "block", height: "100%", width: `${Math.round((p.weight / maxWeight) * 100)}%`, backgroundColor: theme.colors.contentPrimary })} />
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Skills by confidence */}
          <section>
            <div className={css({ display: "flex", alignItems: "baseline", gap: "8px", marginBottom: "12px" })}>
              <h2 className={css({ ...theme.typography.LabelLarge, margin: 0 })}>Skills by confidence</h2>
              <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, fontVariantNumeric: "tabular-nums" })}>{skills.length}</span>
            </div>
            <div className={card}>
              {skills.map((s, i) => (
                <div
                  key={s.id}
                  className={css({
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "16px",
                    padding: "12px 18px",
                    borderTop: i === 0 ? "none" : `1px solid ${theme.colors.borderOpaque}`,
                  })}
                >
                  <div className={css({ minWidth: 0 })}>
                    <div className={css({ ...theme.typography.LabelMedium, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>{s.name}</div>
                    <div className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, marginTop: "2px" })}>{s.confidence.reason}</div>
                  </div>
                  <div className={css({ flexShrink: 0 })}>
                    <ConfidenceBar confidence={s.confidence} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

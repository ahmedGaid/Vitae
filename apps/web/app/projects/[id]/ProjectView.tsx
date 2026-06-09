"use client";

import { useState } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";
import { Tag } from "baseui/tag";
import { formatEvidence } from "@/lib/evidence";
import { CONFIDENCE_LABEL, type SkillConfidence } from "@/lib/confidence";
import type { EvidenceGraph } from "@/lib/graph";
import FileTree from "./FileTree";
import EvidenceGraphView from "./EvidenceGraphView";

type Proj = {
  name: string;
  category: string | null;
  role: string | null;
  tags: string[] | null;
  description: string | null;
  source: string | null;
  confidence: number | null;
  startDate: string | null;
  endDate: string | null;
  evidence: unknown;
};

type SkillWithConfidence = { id: string; name: string; confidence: SkillConfidence | null };
type TabId = "overview" | "files" | "graph" | "evidence";

function Empty({ children }: { children: React.ReactNode }) {
  const [css, theme] = useStyletron();
  return <p className={css({ margin: 0, ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>{children}</p>;
}

export default function ProjectView({
  projectId,
  proj,
  company,
  skills,
  people,
  achievements,
  documents,
  files,
  graph,
  evidenceDetail,
}: {
  projectId: string;
  proj: Proj;
  company: { id: string; name: string } | null;
  skills: SkillWithConfidence[];
  people: { id: string; name: string; kind: string | null; role: string | null }[];
  achievements: { id: string; description: string; impact: string | null; occurredOn: string | null }[];
  documents: { id: string; path: string }[];
  files: { signalId: string; path: string; name: string }[];
  graph: EvidenceGraph;
  evidenceDetail: { commits: number; documents: number; signals: number; samplePaths: string[] };
}) {
  const [css, theme] = useStyletron();
  const [tab, setTab] = useState<TabId>("overview");
  const meta = [proj.category, proj.role].filter(Boolean) as string[];
  const range = [proj.startDate, proj.endDate].filter(Boolean).join(" → ") || "dates unknown";
  const evidence = formatEvidence(proj.evidence);

  const levelColor = (lvl: SkillConfidence["level"]) =>
    lvl === "high" ? theme.colors.contentPositive : lvl === "medium" ? theme.colors.contentWarning : theme.colors.contentTertiary;

  const TABS: { id: TabId; label: string; count?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "files", label: "Files", count: files.length },
    { id: "graph", label: "Graph" },
    { id: "evidence", label: "Evidence" },
  ];

  const sectionTitle = css({ margin: "0 0 12px", ...theme.typography.LabelMedium });

  return (
    <>
      {/* Header / identity (shared across tabs) */}
      <div className={css({ display: "flex", alignItems: "center", justifyContent: "space-between" })}>
        <Link href="/timeline" className={css({ ...theme.typography.LabelSmall, color: theme.colors.contentSecondary, textDecoration: "none" })}>
          ← Timeline
        </Link>
        <div className={css({ display: "flex", alignItems: "center", gap: "12px" })}>
          {proj.source === "ai_suggested" && (
            <Tag closeable={false} kind="neutral">
              AI-reconstructed{proj.confidence != null ? ` · ${Math.round(proj.confidence * 100)}%` : ""}
            </Tag>
          )}
          <Link href={`/projects/${projectId}/edit`} className={css({ ...theme.typography.LabelSmall, color: theme.colors.contentSecondary, textDecoration: "none", ":hover": { color: theme.colors.contentPrimary } })}>
            Edit
          </Link>
        </div>
      </div>

      <header className={css({ marginTop: "20px" })}>
        <h1 className={css({ margin: 0, ...theme.typography.HeadingLarge, textWrap: "balance" } as never)}>{proj.name}</h1>
        <div className={css({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px", marginTop: "8px", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
          {company && (
            <>
              <Link href={`/timeline?companyId=${company.id}`} title={`See everything from ${company.name}`} className={css({ color: theme.colors.contentPrimary, textDecoration: "none", fontWeight: 500, ":hover": { textDecoration: "underline" } })}>
                {company.name}
              </Link>
              <span aria-hidden className={css({ color: theme.colors.borderOpaque })}>·</span>
            </>
          )}
          {meta.map((m) => (
            <span key={m} className={css({ ":not(:last-child):after": { content: '"·"', marginLeft: "8px", color: theme.colors.borderOpaque } })}>{m}</span>
          ))}
          <span className={css({ fontVariantNumeric: "tabular-nums" })}>{range}</span>
        </div>
        {evidence && (
          <button
            type="button"
            onClick={() => setTab("evidence")}
            title="See the captured signals this project was reconstructed from"
            className={css({
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              marginTop: "12px",
              padding: "4px 10px",
              border: "none",
              cursor: "pointer",
              borderRadius: "999px",
              backgroundColor: theme.colors.backgroundSecondary,
              ...theme.typography.LabelXSmall,
              color: theme.colors.contentSecondary,
              ":hover": { color: theme.colors.contentPrimary },
            })}
          >
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
              <path d="M2.5 6l2.5 2.5L9.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Backed by {evidence} →
          </button>
        )}
        {proj.tags && proj.tags.length > 0 && (
          <div className={css({ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "12px" })}>
            {proj.tags.map((t) => (
              <Tag key={t} closeable={false} kind="accent">{t}</Tag>
            ))}
          </div>
        )}
        {proj.description && (
          <p className={css({ marginTop: "16px", maxWidth: "70ch", ...theme.typography.ParagraphMedium, lineHeight: 1.6, textWrap: "pretty" } as never)}>
            {proj.description}
          </p>
        )}
      </header>

      {/* Tab strip */}
      <div
        role="tablist"
        aria-label="Project sections"
        className={css({ display: "flex", gap: "4px", marginTop: "24px", borderBottom: `1px solid ${theme.colors.borderOpaque}` })}
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setTab(t.id)}
              className={css({
                position: "relative",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "10px 14px",
                border: "none",
                background: "transparent",
                cursor: "pointer",
                ...theme.typography.LabelSmall,
                color: active ? theme.colors.contentPrimary : theme.colors.contentSecondary,
                borderBottom: `2px solid ${active ? theme.colors.contentPrimary : "transparent"}`,
                marginBottom: "-1px",
                outline: "none",
                ":hover": { color: theme.colors.contentPrimary },
                ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "-2px" },
              })}
            >
              {t.label}
              {typeof t.count === "number" && (
                <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, fontVariantNumeric: "tabular-nums" })}>{t.count}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className={css({ paddingTop: "24px" })}>
        {/* OVERVIEW: skills (with confidence + click-through), people, documents */}
        {tab === "overview" && (
          <>
            <section>
              <h2 className={sectionTitle}>Skills</h2>
              {skills.length === 0 ? (
                <Empty>No skills linked.</Empty>
              ) : (
                <div className={css({ display: "flex", flexWrap: "wrap", gap: "8px" })}>
                  {skills.map((s) => (
                    <Link
                      key={s.id}
                      href={`/timeline?skillId=${s.id}`}
                      title={s.confidence ? `${CONFIDENCE_LABEL[s.confidence.level]} confidence — ${s.confidence.reason}. See it on the timeline.` : "See it on the timeline"}
                      className={css({
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "8px",
                        border: `1px solid ${theme.colors.borderOpaque}`,
                        borderRadius: "999px",
                        padding: "4px 12px",
                        textDecoration: "none",
                        color: theme.colors.contentPrimary,
                        ...theme.typography.LabelSmall,
                        ":hover": { backgroundColor: theme.colors.backgroundSecondary },
                      })}
                    >
                      {s.name}
                      {s.confidence && (
                        <span className={css({ display: "inline-flex", alignItems: "center", gap: "4px", color: theme.colors.contentTertiary, ...theme.typography.LabelXSmall })}>
                          <span className={css({ width: "7px", height: "7px", borderRadius: "50%", backgroundColor: levelColor(s.confidence.level) })} />
                          {CONFIDENCE_LABEL[s.confidence.level]}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section className={css({ marginTop: "28px" })}>
              <h2 className={sectionTitle}>People you worked with</h2>
              {people.length === 0 ? (
                <Empty>No one added yet. Use Edit to add colleagues, managers, clients, or mentors.</Empty>
              ) : (
                <ul className={css({ margin: 0, paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" })}>
                  {people.map((p) => (
                    <li key={p.id} className={css({ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "8px", ...theme.typography.ParagraphSmall })}>
                      <span className={css({ ...theme.typography.LabelSmall })}>{p.name}</span>
                      {p.kind && <Tag closeable={false} kind="neutral" overrides={{ Root: { style: { marginTop: 0, marginBottom: 0 } } }}>{p.kind}</Tag>}
                      {p.role && <span className={css({ color: theme.colors.contentSecondary })}>{p.role}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {achievements.length > 0 && (
              <section className={css({ marginTop: "28px" })}>
                <h2 className={sectionTitle}>Achievements</h2>
                <ul className={css({ margin: 0, paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" })}>
                  {achievements.map((a) => (
                    <li key={a.id}>
                      <div className={css({ display: "flex", gap: "8px", alignItems: "baseline", flexWrap: "wrap" })}>
                        <span className={css({ ...theme.typography.LabelMedium })}>{a.description}</span>
                        {a.occurredOn && <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, fontVariantNumeric: "tabular-nums" })}>{a.occurredOn.slice(0, 7)}</span>}
                      </div>
                      {a.impact && <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, marginTop: "2px" })}>{a.impact}</div>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {documents.length > 0 && (
              <section className={css({ marginTop: "28px" })}>
                <h2 className={sectionTitle}>Documents</h2>
                <ul className={css({ margin: 0, paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "4px" })}>
                  {documents.map((d) => (
                    <li key={d.id} className={css({ wordBreak: "break-all", ...theme.typography.LabelXSmall, color: theme.colors.contentSecondary, fontFamily: "monospace" })}>
                      {d.path}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {/* FILES */}
        {tab === "files" && (
          files.length === 0 ? (
            <Empty>No files linked. (Files appear for projects reconstructed from your captured work.)</Empty>
          ) : (
            <FileTree projectId={projectId} files={files} skills={skills.map((s) => s.name)} />
          )
        )}

        {/* GRAPH (embedded) */}
        {tab === "graph" && <EvidenceGraphView graph={graph} projectName={proj.name} embedded />}

        {/* EVIDENCE detail */}
        {tab === "evidence" && (
          <>
            <div className={css({ display: "flex", flexWrap: "wrap", gap: "24px", marginBottom: "20px" })}>
              {[
                { label: "Commits", value: evidenceDetail.commits },
                { label: "Documents", value: evidenceDetail.documents },
                { label: "Signals", value: evidenceDetail.signals },
              ].map((s) => (
                <div key={s.label}>
                  <div className={css({ ...theme.typography.HeadingSmall, fontVariantNumeric: "tabular-nums" })}>{s.value.toLocaleString()}</div>
                  <div className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>{s.label}</div>
                </div>
              ))}
            </div>
            {evidenceDetail.samplePaths.length > 0 && (
              <>
                <h2 className={sectionTitle}>Sample sources</h2>
                <ul className={css({ margin: "0 0 16px", paddingLeft: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "3px" })}>
                  {evidenceDetail.samplePaths.slice(0, 12).map((p) => (
                    <li key={p} className={css({ wordBreak: "break-all", ...theme.typography.LabelXSmall, color: theme.colors.contentSecondary, fontFamily: "monospace" })}>{p}</li>
                  ))}
                </ul>
              </>
            )}
            <Link href="/evidence" className={css({ ...theme.typography.LabelSmall, color: theme.colors.contentSecondary, textDecoration: "none", ":hover": { color: theme.colors.contentPrimary } })}>
              See all your evidence →
            </Link>
          </>
        )}
      </div>
    </>
  );
}

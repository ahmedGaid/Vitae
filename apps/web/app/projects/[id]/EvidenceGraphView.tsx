"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStyletron } from "baseui";
import type { EvidenceGraph, GraphNode, GraphNodeKind } from "@/lib/graph";

const KIND_LABEL: Record<GraphNodeKind, string> = {
  project: "Project",
  company: "Company",
  skill: "Skill",
  person: "Person",
  achievement: "Achievement",
  files: "Files",
  commits: "Commits",
};

export default function EvidenceGraphView({
  graph,
  projectName,
  embedded = false,
}: {
  graph: EvidenceGraph;
  projectName: string;
  embedded?: boolean;
}) {
  const [css, theme] = useStyletron();
  const router = useRouter();

  // Kind → color, drawn from the theme so light/dark both work.
  const color: Record<GraphNodeKind, string> = {
    project: theme.colors.contentPrimary,
    company: theme.colors.contentPrimary,
    skill: theme.colors.accent,
    person: theme.colors.contentPositive,
    achievement: theme.colors.contentWarning,
    files: theme.colors.contentSecondary,
    commits: theme.colors.contentSecondary,
  };

  const center = graph.nodes.find((n) => n.kind === "project")!;
  const satellites = graph.nodes.filter((n) => n.kind !== "project");
  const nodeRadius = (n: GraphNode) => (n.kind === "project" ? 9 : 5 + n.weight * 5);

  // Which kinds are actually present → legend.
  const presentKinds = [...new Set(graph.nodes.map((n) => n.kind))].filter((k) => k !== "project");

  return (
    <div>
      {!embedded && (
        <>
          <div className={css({ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px", flexWrap: "wrap", gap: "8px" })}>
            <div>
              <Link href={`/projects/${center.id}`} className={css({ ...theme.typography.LabelSmall, color: theme.colors.contentSecondary, textDecoration: "none" })}>
                ← {projectName}
              </Link>
              <h1 className={css({ ...theme.typography.HeadingMedium, margin: "8px 0 0" })}>Evidence graph</h1>
            </div>
          </div>
          <p className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, maxWidth: "44rem", marginTop: 0, marginBottom: "20px" })}>
            Everything Vitae connected to this project — the skills it exercised, the people
            and company involved, and the files and commits that prove it happened.
          </p>
        </>
      )}

      <div
        className={css({
          border: `1px solid ${theme.colors.borderOpaque}`,
          borderRadius: "12px",
          backgroundColor: theme.colors.backgroundPrimary,
          padding: "8px",
        })}
      >
        <svg
          viewBox={`0 0 ${graph.width} ${graph.height}`}
          width="100%"
          role="img"
          aria-label={`Evidence graph for ${projectName}: ${satellites.length} connected items`}
          className={css({ display: "block", maxHeight: "70vh" })}
        >
          {/* edges first, under nodes */}
          {graph.edges.map((e) => {
            const to = graph.nodes.find((n) => n.id === e.to);
            if (!to) return null;
            return (
              <line
                key={`${e.from}-${e.to}`}
                x1={center.x}
                y1={center.y}
                x2={to.x}
                y2={to.y}
                stroke={theme.colors.borderOpaque}
                strokeWidth={1}
              />
            );
          })}

          {graph.nodes.map((n) => {
            const r = nodeRadius(n);
            const isCenter = n.kind === "project";
            const labelRight = n.x >= center.x;
            const clickable = Boolean(n.href);
            return (
              <g
                key={n.id}
                onClick={n.href ? () => router.push(n.href!) : undefined}
                className={css({ cursor: clickable ? "pointer" : "default" })}
                tabIndex={clickable ? 0 : undefined}
                role={clickable ? "link" : undefined}
                onKeyDown={n.href ? (ev) => { if (ev.key === "Enter") router.push(n.href!); } : undefined}
              >
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={r}
                  fill={isCenter ? color[n.kind] : theme.colors.backgroundPrimary}
                  stroke={color[n.kind]}
                  strokeWidth={isCenter ? 2 : 1.5}
                />
                <text
                  x={isCenter ? n.x : labelRight ? n.x + r + 6 : n.x - r - 6}
                  y={isCenter ? n.y + r + 16 : n.y + 4}
                  textAnchor={isCenter ? "middle" : labelRight ? "start" : "end"}
                  className={css({
                    fontSize: isCenter ? "13px" : "11px",
                    fontWeight: isCenter ? 600 : 500,
                    fill: theme.colors.contentPrimary,
                  })}
                >
                  {n.label}
                </text>
                {n.sub && !isCenter && (
                  <text
                    x={labelRight ? n.x + r + 6 : n.x - r - 6}
                    y={n.y + 17}
                    textAnchor={labelRight ? "start" : "end"}
                    className={css({ fontSize: "9px", fill: theme.colors.contentTertiary })}
                  >
                    {n.sub}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className={css({ display: "flex", flexWrap: "wrap", gap: "14px", marginTop: "16px" })}>
        {presentKinds.map((k) => (
          <span key={k} className={css({ display: "inline-flex", alignItems: "center", gap: "6px", ...theme.typography.LabelXSmall, color: theme.colors.contentSecondary })}>
            <span className={css({ width: "10px", height: "10px", borderRadius: "50%", border: `1.5px solid ${color[k]}`, backgroundColor: theme.colors.backgroundPrimary })} />
            {KIND_LABEL[k]}
          </span>
        ))}
      </div>
    </div>
  );
}

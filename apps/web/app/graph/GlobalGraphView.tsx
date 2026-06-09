"use client";

import { useRouter } from "next/navigation";
import { useStyletron } from "baseui";
import type { GlobalGraph, GlobalNode, GlobalNodeKind } from "@/lib/global-graph";

const KIND_LABEL: Record<GlobalNodeKind, string> = {
  self: "You",
  company: "Company",
  project: "Project",
  skill: "Skill",
  person: "Person",
};

export default function GlobalGraphView({ graph }: { graph: GlobalGraph }) {
  const [css, theme] = useStyletron();
  const router = useRouter();

  const color: Record<GlobalNodeKind, string> = {
    self: theme.colors.contentPrimary,
    company: theme.colors.contentPrimary,
    project: theme.colors.contentPrimary,
    skill: theme.colors.accent,
    person: theme.colors.contentPositive,
  };
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const nodeRadius = (n: GlobalNode) => (n.kind === "self" ? 11 : 5 + n.weight * 7);
  const presentKinds = [...new Set(graph.nodes.map((n) => n.kind))];

  return (
    <div
      className={css({
        border: `1px solid ${theme.colors.borderOpaque}`,
        borderRadius: "14px",
        backgroundColor: theme.colors.backgroundPrimary,
        padding: "8px",
      })}
    >
      <svg
        viewBox={`0 0 ${graph.width} ${graph.height}`}
        width="100%"
        role="img"
        aria-label={`Your career graph: ${graph.stats.projects} projects, ${graph.stats.companies} companies, ${graph.stats.skills} skills`}
        className={css({ display: "block", maxHeight: "76vh" })}
      >
        {/* edges under nodes */}
        {graph.edges.map((e, i) => {
          const a = byId.get(e.from);
          const b = byId.get(e.to);
          if (!a || !b) return null;
          // Skill/person links are lighter so the company↔project spine stays legible.
          const faint = b.kind === "skill" || b.kind === "person";
          return (
            <line
              key={`${e.from}-${e.to}-${i}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={theme.colors.borderOpaque}
              strokeWidth={faint ? 0.75 : 1.25}
              strokeOpacity={faint ? 0.7 : 1}
            />
          );
        })}

        {graph.nodes.map((n) => {
          const r = nodeRadius(n);
          const big = n.kind === "self";
          const labelRight = n.x >= graph.width / 2;
          const clickable = Boolean(n.href);
          const fill = big || n.kind === "company" ? color[n.kind] : theme.colors.backgroundPrimary;
          return (
            <g
              key={n.id}
              onClick={n.href ? () => router.push(n.href!) : undefined}
              className={css({ cursor: clickable ? "pointer" : "default" })}
              tabIndex={clickable ? 0 : undefined}
              role={clickable ? "link" : undefined}
              onKeyDown={n.href ? (ev) => { if (ev.key === "Enter") router.push(n.href!); } : undefined}
            >
              <circle cx={n.x} cy={n.y} r={r} fill={fill} stroke={color[n.kind]} strokeWidth={big ? 2.5 : 1.5} />
              <text
                x={big ? n.x : labelRight ? n.x + r + 5 : n.x - r - 5}
                y={big ? n.y + r + 15 : n.y + 3.5}
                textAnchor={big ? "middle" : labelRight ? "start" : "end"}
                className={css({ fontSize: big ? "13px" : n.kind === "project" ? "12px" : "10.5px", fontWeight: big || n.kind === "project" ? 600 : 500, fill: theme.colors.contentPrimary })}
              >
                {n.label}
              </text>
              {n.sub && !big && (
                <text
                  x={labelRight ? n.x + r + 5 : n.x - r - 5}
                  y={n.y + 15}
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

      <div className={css({ display: "flex", flexWrap: "wrap", gap: "14px", padding: "10px 8px 4px" })}>
        {presentKinds.map((k) => (
          <span key={k} className={css({ display: "inline-flex", alignItems: "center", gap: "6px", ...theme.typography.LabelXSmall, color: theme.colors.contentSecondary })}>
            <span className={css({ width: "10px", height: "10px", borderRadius: "50%", border: `1.5px solid ${color[k]}`, backgroundColor: k === "self" || k === "company" ? color[k] : theme.colors.backgroundPrimary })} />
            {KIND_LABEL[k]}
          </span>
        ))}
      </div>
    </div>
  );
}

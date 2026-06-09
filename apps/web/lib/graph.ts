/**
 * Project Evidence Graph (pure — no DB, no DOM, unit-testable).
 *
 * The canonical vision: "every project becomes a connected graph" linking files,
 * skills, people, company, and achievements. This module turns a project's
 * related entities into a positioned node/edge graph using a deterministic radial
 * layout (project at center, everything else on a ring grouped by kind), so the
 * SVG renderer is a dumb view and the geometry can be tested without a browser.
 */

export type GraphNodeKind = "project" | "company" | "skill" | "person" | "achievement" | "files" | "commits";

export type GraphNode = {
  id: string;
  kind: GraphNodeKind;
  label: string;
  /** Optional secondary line (e.g. confidence level, person role). */
  sub?: string;
  href?: string;
  x: number;
  y: number;
  /** Relative emphasis 0..1 → drives node radius. */
  weight: number;
};

export type GraphEdge = { from: string; to: string };

export type EvidenceGraph = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  width: number;
  height: number;
};

export type GraphInput = {
  project: { id: string; name: string };
  company: { id: string; name: string } | null;
  skills: { id: string; name: string; sub?: string; weight?: number }[];
  people: { id: string; name: string; kind?: string | null }[];
  achievements: { id: string; label: string }[];
  fileCount: number;
  commitCount: number;
};

export type LayoutOpts = { width?: number; height?: number; radius?: number };

// Group ordering controls where each kind sits around the ring (clustered).
const GROUP_ORDER: GraphNodeKind[] = ["company", "skill", "person", "achievement", "files", "commits"];

/**
 * Build the positioned graph. Satellites are clustered by kind and spread evenly
 * around the project center on a single ring (radius staggered ±10 to reduce
 * label collisions). Deterministic for a given input → snapshot-stable.
 */
export function buildEvidenceGraph(input: GraphInput, opts: LayoutOpts = {}): EvidenceGraph {
  const width = opts.width ?? 680;
  const height = opts.height ?? 520;
  const cx = width / 2;
  const cy = height / 2;
  const radius = opts.radius ?? Math.min(width, height) / 2 - 96;

  const center: GraphNode = {
    id: input.project.id,
    kind: "project",
    label: input.project.name,
    x: cx,
    y: cy,
    weight: 1,
    href: `/projects/${input.project.id}`,
  };

  // Build the flat satellite list in group order.
  type Sat = Omit<GraphNode, "x" | "y">;
  const sats: Sat[] = [];
  if (input.company) {
    sats.push({ id: `company:${input.company.id}`, kind: "company", label: input.company.name, weight: 0.7 });
  }
  for (const s of input.skills) {
    sats.push({ id: `skill:${s.id}`, kind: "skill", label: s.name, sub: s.sub, weight: clamp01(s.weight ?? 0.5) });
  }
  for (const p of input.people) {
    sats.push({ id: `person:${p.id}`, kind: "person", label: p.name, sub: p.kind ?? undefined, weight: 0.5 });
  }
  for (const a of input.achievements) {
    sats.push({ id: `achievement:${a.id}`, kind: "achievement", label: a.label, weight: 0.6 });
  }
  if (input.fileCount > 0) {
    sats.push({ id: "files", kind: "files", label: `${input.fileCount} ${input.fileCount === 1 ? "file" : "files"}`, weight: 0.6, href: `/projects/${input.project.id}` });
  }
  if (input.commitCount > 0) {
    sats.push({ id: "commits", kind: "commits", label: `${input.commitCount} ${input.commitCount === 1 ? "commit" : "commits"}`, weight: 0.6 });
  }

  sats.sort((a, b) => GROUP_ORDER.indexOf(a.kind) - GROUP_ORDER.indexOf(b.kind));

  const n = sats.length;
  const nodes: GraphNode[] = [center];
  const edges: GraphEdge[] = [];
  sats.forEach((s, i) => {
    // Start at top (-90°) and go clockwise; stagger radius to de-clutter labels.
    const angle = (i / Math.max(1, n)) * 2 * Math.PI - Math.PI / 2;
    const r = radius + (i % 2 === 0 ? 0 : 22);
    nodes.push({ ...s, x: round(cx + r * Math.cos(angle)), y: round(cy + r * Math.sin(angle)) });
    edges.push({ from: center.id, to: s.id });
  });

  return { nodes, edges, width, height };
}

function clamp01(x: number): number {
  if (!Number.isFinite(x) || x < 0) return 0;
  return x > 1 ? 1 : x;
}
function round(x: number): number {
  return Math.round(x * 100) / 100;
}

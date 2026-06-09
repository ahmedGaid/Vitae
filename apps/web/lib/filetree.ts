/**
 * Pure, dependency-free helpers for the project file view — safe to import from a
 * client component (no DB, no node:fs). Builds a folder tree mirroring the files'
 * real on-disk layout, and infers which files relate to a skill.
 *
 * File↔skill is inferred (the data model links skills to projects, not files):
 * match by file extension for language/tool skills, and by path keyword for
 * topical skills (e.g. "EAM" → files under an EAM-named folder). Best-effort, but
 * accurate for typical real folders.
 */

export type ProjectFile = { signalId: string; path: string; name: string; capturedAt?: string | null };

export type FileNode = {
  name: string;
  path: string; // full path for files; accumulated path for folders
  isFile: boolean;
  signalId?: string;
  children: FileNode[];
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

/** Last path segment, handling both Windows (\) and POSIX (/) separators. */
export function basename(p: string): string {
  const parts = p.split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

const splitSegs = (p: string): string[] => p.split(/[\\/]/).filter(Boolean);

/**
 * Build a folder tree from absolute file paths, collapsing the shared parent
 * folders into a single rootLabel so the tree starts where the paths diverge.
 * Folders sort first, then files, alphabetically.
 */
export function buildFileTree(files: ProjectFile[]): { roots: FileNode[]; rootLabel: string } {
  if (files.length === 0) return { roots: [], rootLabel: "" };
  const sep = files[0].path.includes("\\") ? "\\" : "/";
  const absPrefix = files[0].path.startsWith("/") ? "/" : ""; // preserve POSIX leading slash

  // Longest common prefix across each file's DIRECTORY segments (never the filename).
  const dirSegLists = files.map((f) => splitSegs(f.path).slice(0, -1));
  let common = [...dirSegLists[0]];
  for (const segs of dirSegLists) {
    let i = 0;
    while (i < common.length && i < segs.length && common[i] === segs[i]) i++;
    common = common.slice(0, i);
  }
  const rootLabel = absPrefix + common.join(sep);

  const roots: FileNode[] = [];
  for (const f of files) {
    const rel = splitSegs(f.path).slice(common.length); // last entry is the filename
    let level = roots;
    let acc = rootLabel;
    rel.forEach((name, i) => {
      const isFile = i === rel.length - 1;
      acc = acc ? acc + sep + name : name;
      let node = level.find((n) => n.name === name && n.isFile === isFile);
      if (!node) {
        node = { name, path: acc, isFile, signalId: isFile ? f.signalId : undefined, children: [] };
        level.push(node);
      }
      level = node.children;
    });
  }

  const sortNodes = (nodes: FileNode[]) => {
    nodes.sort((a, b) => (a.isFile !== b.isFile ? (a.isFile ? 1 : -1) : a.name.localeCompare(b.name)));
    nodes.forEach((n) => sortNodes(n.children));
  };
  sortNodes(roots);
  return { roots, rootLabel };
}

/** Count the file leaves under a node (or in a list). */
export function countFiles(nodes: FileNode[]): number {
  return nodes.reduce((n, node) => n + (node.isFile ? 1 : countFiles(node.children)), 0);
}

/** All file signal ids under the given nodes (for "remove folder from project"). */
export function collectSignalIds(nodes: FileNode[]): string[] {
  const out: string[] = [];
  const walk = (ns: FileNode[]) => {
    for (const n of ns) {
      if (n.isFile) {
        if (n.signalId) out.push(n.signalId);
      } else walk(n.children);
    }
  };
  walk(nodes);
  return out;
}

// Extension → canonical skill name, for deriving skills when adding a folder.
const EXT_TO_SKILL: Record<string, string> = {
  ".py": "Python", ".ipynb": "Python",
  ".sql": "PL/SQL", ".pks": "PL/SQL", ".pkb": "PL/SQL", ".plsql": "PL/SQL", ".prc": "PL/SQL", ".fnc": "PL/SQL",
  ".ts": "TypeScript", ".tsx": "React", ".jsx": "React", ".js": "JavaScript",
  ".java": "Java", ".cs": "C#", ".go": "Go", ".rb": "Ruby", ".php": "PHP",
  ".html": "HTML", ".htm": "HTML", ".css": "CSS", ".scss": "CSS", ".sass": "CSS",
  ".sh": "Shell", ".ps1": "Shell", ".bat": "Shell",
  ".xlsx": "Excel", ".xls": "Excel", ".docx": "Word", ".doc": "Word",
  ".pptx": "PowerPoint", ".ppt": "PowerPoint", ".pdf": "PDF",
};

/**
 * Derive a set of skills from a list of file paths, by extension. Ordered by how
 * often each skill's files appear (most common first), capped. Best-effort — the
 * user edits the project afterward.
 */
export function deriveSkillsFromPaths(paths: string[], cap = 12): string[] {
  const freq = new Map<string, number>();
  for (const p of paths) {
    const dot = p.lastIndexOf(".");
    if (dot < 0) continue;
    const skill = EXT_TO_SKILL[p.slice(dot).toLowerCase()];
    if (!skill) continue;
    freq.set(skill, (freq.get(skill) ?? 0) + 1);
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, cap).map(([s]) => s);
}

/** All folder paths in a tree (for expand-all / collapse-all). */
export function collectFolderPaths(nodes: FileNode[]): string[] {
  const out: string[] = [];
  const walk = (ns: FileNode[]) => {
    for (const n of ns) {
      if (!n.isFile) {
        out.push(n.path);
        walk(n.children);
      }
    }
  };
  walk(nodes);
  return out;
}

// Language/tool skills → the extensions their work shows up as.
const SKILL_EXT: Record<string, string[]> = {
  python: [".py", ".ipynb"],
  "pl/sql": [".sql", ".pks", ".pkb", ".plsql", ".prc", ".fnc"],
  plsql: [".sql", ".pks", ".pkb", ".plsql"],
  sql: [".sql"],
  oracle: [".sql", ".pks", ".pkb", ".rdf", ".fmb"],
  javascript: [".js", ".mjs", ".cjs"],
  typescript: [".ts", ".tsx"],
  react: [".jsx", ".tsx"],
  java: [".java"],
  "c#": [".cs"],
  csharp: [".cs"],
  html: [".html", ".htm"],
  css: [".css", ".scss", ".sass"],
  shell: [".sh", ".bat", ".ps1"],
  excel: [".xlsx", ".xls", ".csv"],
  word: [".docx", ".doc"],
  powerpoint: [".pptx", ".ppt"],
  pdf: [".pdf"],
  documentation: [".docx", ".doc", ".pdf", ".md"],
};

const extOf = (p: string): string => {
  const dot = p.lastIndexOf(".");
  return dot >= 0 ? p.slice(dot).toLowerCase() : "";
};

/**
 * Does a file plausibly relate to a skill? True when the file's extension matches
 * the skill's known types, or a meaningful token of the skill name appears in the
 * path (folder or filename). Empty skill = matches everything.
 */
export function fileMatchesSkill(filePath: string, skill: string): boolean {
  const s = skill.toLowerCase().trim();
  if (!s) return true;
  const p = filePath.toLowerCase();
  const ext = extOf(p);

  if (SKILL_EXT[s]?.includes(ext)) return true;

  const tokens = s.split(/[^a-z0-9#+]+/).filter((t) => t.length >= 2);
  for (const t of tokens) {
    if (SKILL_EXT[t]?.includes(ext)) return true;
    if (p.includes(t)) return true;
  }
  return false;
}

// ── Organize: re-group the same files several ways (views, never disk changes) ──

export type GroupMode = "disk" | "type" | "skill" | "date";
export type SortMode = "name" | "date";

export const GROUP_LABELS: Record<GroupMode, string> = {
  disk: "As on disk",
  type: "By type",
  skill: "By skill",
  date: "By date",
};

const CATEGORY_EXT: Record<string, string> = {
  ".doc": "Documents", ".docx": "Documents", ".txt": "Documents", ".md": "Documents", ".rtf": "Documents", ".odt": "Documents",
  ".pdf": "PDFs",
  ".xls": "Spreadsheets", ".xlsx": "Spreadsheets", ".csv": "Spreadsheets", ".ods": "Spreadsheets",
  ".ppt": "Presentations", ".pptx": "Presentations", ".odp": "Presentations",
  ".png": "Images", ".jpg": "Images", ".jpeg": "Images", ".gif": "Images", ".svg": "Images", ".bmp": "Images",
  ".sql": "Code", ".pks": "Code", ".pkb": "Code", ".py": "Code", ".js": "Code", ".ts": "Code", ".tsx": "Code",
  ".jsx": "Code", ".java": "Code", ".cs": "Code", ".go": "Code", ".rb": "Code", ".php": "Code", ".html": "Code",
  ".css": "Code", ".sh": "Code", ".ps1": "Code",
  ".json": "Data", ".xml": "Data", ".yaml": "Data", ".yml": "Data",
  ".zip": "Archives", ".rar": "Archives", ".7z": "Archives",
};

/** Broad content category for a filename (for "By type" grouping). */
export function fileCategory(name: string): string {
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  return CATEGORY_EXT[ext] ?? "Other";
}

const MISC = new Set(["Other", "Undated", "Unmatched"]);

function leaf(f: ProjectFile): FileNode {
  return { name: f.name, path: f.path, isFile: true, signalId: f.signalId, children: [] };
}

function sortLeaves(files: ProjectFile[], sort: SortMode): ProjectFile[] {
  const c = [...files];
  if (sort === "date") c.sort((a, b) => (b.capturedAt ?? "").localeCompare(a.capturedAt ?? ""));
  else c.sort((a, b) => a.name.localeCompare(b.name));
  return c;
}

function groupToRoots(map: Map<string, ProjectFile[]>, sort: SortMode, mode: GroupMode): FileNode[] {
  const keys = [...map.keys()].sort((a, b) => {
    const am = MISC.has(a), bm = MISC.has(b);
    if (am !== bm) return am ? 1 : -1; // misc buckets last
    if (mode === "date") return b.localeCompare(a); // newest year first
    return a.localeCompare(b);
  });
  return keys.map((k) => ({
    name: k,
    path: `group:${mode}:${k}`,
    isFile: false,
    children: sortLeaves(map.get(k)!, sort).map(leaf),
  }));
}

/**
 * Re-group the project's files. "disk" mirrors the machine layout; "type",
 * "skill", and "date" are virtual views built from the same files (nothing on
 * disk moves). rootLabel is only meaningful for the disk view.
 */
export function groupFiles(
  files: ProjectFile[],
  mode: GroupMode,
  skills: string[],
  sort: SortMode,
): { roots: FileNode[]; rootLabel: string } {
  if (mode === "disk") return buildFileTree(files);

  const map = new Map<string, ProjectFile[]>();
  const push = (k: string, f: ProjectFile) => {
    const arr = map.get(k);
    if (arr) arr.push(f);
    else map.set(k, [f]);
  };

  if (mode === "type") {
    for (const f of files) push(fileCategory(f.name), f);
  } else if (mode === "date") {
    return { roots: buildDateRoots(files, sort), rootLabel: "" };
  } else {
    // skill: a file can land under several skills; unmatched go to "Unmatched"
    for (const f of files) {
      let matched = false;
      for (const s of skills) {
        if (fileMatchesSkill(f.path, s)) {
          push(s, f);
          matched = true;
        }
      }
      if (!matched) push("Unmatched", f);
    }
  }
  return { roots: groupToRoots(map, sort, mode), rootLabel: "" };
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const monthFolder = (iso: string): string => {
  const mm = iso.slice(5, 7);
  return `${mm} ${MONTHS[Number(mm) - 1] ?? ""}`.trim();
};

/** Date view: Year → Month → files. Undated files sit directly under "Undated". */
function buildDateRoots(files: ProjectFile[], sort: SortMode): FileNode[] {
  const years = new Map<string, Map<string, ProjectFile[]>>();
  for (const f of files) {
    const y = f.capturedAt ? f.capturedAt.slice(0, 4) : "Undated";
    let months = years.get(y);
    if (!months) {
      months = new Map();
      years.set(y, months);
    }
    const mk = f.capturedAt ? monthFolder(f.capturedAt) : "";
    const arr = months.get(mk);
    if (arr) arr.push(f);
    else months.set(mk, [f]);
  }
  const yearKeys = [...years.keys()].sort((a, b) => {
    const am = a === "Undated", bm = b === "Undated";
    if (am !== bm) return am ? 1 : -1;
    return b.localeCompare(a); // newest year first
  });
  return yearKeys.map((y) => {
    const months = years.get(y)!;
    if (y === "Undated") {
      const all = [...months.values()].flat();
      return { name: y, path: `group:date:${y}`, isFile: false, children: sortLeaves(all, sort).map(leaf) };
    }
    const monthKeys = [...months.keys()].sort((a, b) => b.localeCompare(a)); // newest month first
    return {
      name: y,
      path: `group:date:${y}`,
      isFile: false,
      children: monthKeys.map((mk) => ({
        name: mk,
        path: `group:date:${y}:${mk}`,
        isFile: false,
        children: sortLeaves(months.get(mk)!, sort).map(leaf),
      })),
    };
  });
}

/**
 * Suggest a grouping from the file mix: mostly office docs → "By type" is clearer
 * than deep folders; otherwise keep the disk layout. Best-effort hint.
 */
export function recommendGrouping(files: ProjectFile[]): GroupMode {
  if (files.length === 0) return "disk";
  let office = 0;
  for (const f of files) {
    const c = fileCategory(f.name);
    if (c === "Documents" || c === "Spreadsheets" || c === "Presentations" || c === "PDFs") office++;
  }
  return office / files.length >= 0.6 ? "type" : "disk";
}

// ── Apply a grouping to disk (move plan; the move itself happens server-side) ──

export type MovePlan = { signalId: string; from: string; to: string; name: string };

/** Folder name made safe for the filesystem (e.g. "PL/SQL" → "PL-SQL"). */
function sanitizeFolder(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, "-").trim() || "Other";
}

/** Destination folder segments for a file under a given grouping. */
function targetSegs(f: ProjectFile, mode: GroupMode, skills: string[]): string[] {
  if (mode === "type") return [sanitizeFolder(fileCategory(f.name))];
  if (mode === "date") {
    if (!f.capturedAt) return ["Undated"];
    return [f.capturedAt.slice(0, 4), monthFolder(f.capturedAt)];
  }
  for (const s of skills) if (fileMatchesSkill(f.path, s)) return [sanitizeFolder(s)];
  return ["Unmatched"];
}

function uniquify(dest: string, used: Set<string>, sep: string): string {
  if (!used.has(dest.toLowerCase())) return dest;
  const cut = dest.lastIndexOf(sep);
  const dir = dest.slice(0, cut + 1);
  const file = dest.slice(cut + 1);
  const dot = file.lastIndexOf(".");
  const base = dot > 0 ? file.slice(0, dot) : file;
  const ext = dot > 0 ? file.slice(dot) : "";
  let i = 2;
  let cand = `${dir}${base} (${i})${ext}`;
  while (used.has(cand.toLowerCase())) {
    i++;
    cand = `${dir}${base} (${i})${ext}`;
  }
  return cand;
}

/**
 * Compute the file moves that would make the on-disk layout match `mode`, rooted
 * at projectRoot. Pure (no fs). Collision-safe (never two files to one path; never
 * overwrites — suffixes "(2)"). Files already in place are omitted. For "skill",
 * each file goes under its FIRST matching skill (a file can only live in one
 * place on disk, unlike the multi-match view).
 */
export function planReorg(
  files: ProjectFile[],
  mode: GroupMode,
  skills: string[],
  projectRoot: string,
): MovePlan[] {
  if (mode === "disk" || files.length === 0 || !projectRoot) return [];
  const sep = projectRoot.includes("\\") || files[0].path.includes("\\") ? "\\" : "/";
  const used = new Set<string>();
  const plan: MovePlan[] = [];
  for (const f of files) {
    const dest0 = [projectRoot, ...targetSegs(f, mode, skills), f.name].join(sep);
    const dest = uniquify(dest0, used, sep);
    used.add(dest.toLowerCase());
    if (dest !== f.path) plan.push({ signalId: f.signalId, from: f.path, to: dest, name: f.name });
  }
  return plan;
}

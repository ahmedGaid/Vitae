"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useStyletron } from "baseui";
import { groupFiles, fileMatchesSkill, collectFolderPaths, collectSignalIds, recommendGrouping, GROUP_LABELS, type GroupMode, type SortMode, type ProjectFile, type FileNode } from "@/lib/filetree";
import { useToast } from "@/app/components/ui/Toast";
import DiskReorg from "./DiskReorg";

export default function FileTree({ files, skills, projectId }: { files: ProjectFile[]; skills: string[]; projectId: string }) {
  const [css, theme] = useStyletron();
  const router = useRouter();
  const toast = useToast();
  const [activeSkill, setActiveSkill] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [manage, setManage] = useState(false);
  const [removing, setRemoving] = useState(false);
  const recommended = useMemo(() => recommendGrouping(files), [files]);
  const [group, setGroup] = useState<GroupMode>(recommended);
  const [sort, setSort] = useState<SortMode>("name");

  async function unlink(ids: string[], label: string) {
    if (ids.length === 0 || removing) return;
    if (ids.length > 1 && !window.confirm(`Remove ${ids.length} files (${label}) from this project? Your files on disk are not deleted.`)) return;
    setRemoving(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/unlink`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ signalIds: ids }),
      });
      if (res.ok) {
        toast({ message: `Removed ${ids.length} file${ids.length === 1 ? "" : "s"} from the project.`, variant: "success" });
        router.refresh();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        toast({ message: d.error ?? "Couldn't remove.", variant: "danger" });
      }
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setRemoving(false);
    }
  }

  // Per-skill match counts, so chips show how many files each lens reveals.
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of skills) m.set(s, files.filter((f) => fileMatchesSkill(f.path, s)).length);
    return m;
  }, [files, skills]);

  const shown = useMemo(
    () => (activeSkill ? files.filter((f) => fileMatchesSkill(f.path, activeSkill)) : files),
    [files, activeSkill],
  );
  const { roots, rootLabel } = useMemo(() => groupFiles(shown, group, skills, sort), [shown, group, skills, sort]);
  const allFolders = useMemo(() => collectFolderPaths(roots), [roots]);

  const toggle = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const chip = (label: string, active: boolean, onClick: () => void, count?: number) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={css({
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        border: `1px solid ${active ? theme.colors.borderSelected : theme.colors.borderOpaque}`,
        backgroundColor: active ? theme.colors.backgroundSecondary : "transparent",
        borderRadius: "999px",
        padding: "4px 12px",
        cursor: "pointer",
        color: active ? theme.colors.contentPrimary : theme.colors.contentSecondary,
        ...theme.typography.LabelSmall,
        outline: "none",
        ":hover": { color: theme.colors.contentPrimary, borderColor: theme.colors.borderSelected },
        ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
      })}
    >
      {label}
      {count != null && (
        <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, fontVariantNumeric: "tabular-nums" })}>{count}</span>
      )}
    </button>
  );

  const removeBtn = (onClick: () => void, label: string) => (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      disabled={removing}
      className={css({
        flexShrink: 0,
        border: "none",
        background: "none",
        cursor: "pointer",
        padding: "4px 8px",
        borderRadius: "4px",
        lineHeight: 1,
        color: theme.colors.contentTertiary,
        outline: "none",
        ":hover": { color: theme.colors.negative, backgroundColor: theme.colors.backgroundSecondary },
        ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "1px" },
      })}
    >
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
        <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </button>
  );

  // Recursive tree rows; folders collapse, files open in their native app.
  const renderNodes = (nodes: FileNode[], depth: number): React.ReactNode =>
    nodes.map((n) => {
      const pad = 8 + depth * 16;
      if (n.isFile) {
        return (
          <div key={n.path} className={css({ display: "flex", alignItems: "center" })}>
            <a
              href={`/api/file?signalId=${n.signalId}`}
              target="_blank"
              rel="noopener noreferrer"
              title={`Open ${n.path}`}
              className={css({
                flex: 1,
                minWidth: 0,
                display: "flex",
                alignItems: "center",
                gap: "8px",
                paddingTop: "5px",
                paddingBottom: "5px",
                paddingRight: "8px",
                paddingLeft: `${pad}px`,
                borderRadius: "6px",
                textDecoration: "none",
                color: theme.colors.contentPrimary,
                ...theme.typography.LabelSmall,
                outline: "none",
                ":hover": { backgroundColor: theme.colors.backgroundSecondary },
                ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "-2px" },
              })}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden style={{ flexShrink: 0, color: theme.colors.contentTertiary }}>
                <path d="M9 1.5H4.5A1.5 1.5 0 0 0 3 3v10a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 13 13V5.5L9 1.5z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                <path d="M9 1.5V5.5H13" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              </svg>
              <span className={css({ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>{n.name}</span>
            </a>
            {manage && n.signalId && removeBtn(() => unlink([n.signalId!], n.name), `Remove ${n.name} from project`)}
          </div>
        );
      }
      const isCollapsed = collapsed.has(n.path);
      return (
        <div key={n.path}>
          <div className={css({ display: "flex", alignItems: "center" })}>
            <button
              type="button"
              onClick={() => toggle(n.path)}
              aria-expanded={!isCollapsed}
              className={css({
                flex: 1,
                minWidth: 0,
                display: "flex",
                alignItems: "center",
                gap: "6px",
                border: "none",
                background: "none",
                cursor: "pointer",
                textAlign: "left",
                paddingTop: "5px",
                paddingBottom: "5px",
                paddingRight: "8px",
                paddingLeft: `${pad}px`,
                borderRadius: "6px",
                color: theme.colors.contentPrimary,
                ...theme.typography.LabelSmall,
                outline: "none",
                ":hover": { backgroundColor: theme.colors.backgroundSecondary },
                ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "-2px" },
              })}
            >
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden style={{ flexShrink: 0, transform: isCollapsed ? "rotate(-90deg)" : "none", transition: "transform 120ms", color: theme.colors.contentTertiary }}>
                <path d="M2.5 4.5L6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden style={{ flexShrink: 0, color: theme.colors.contentTertiary }}>
                <path d="M1.5 4.5A1.5 1.5 0 0 1 3 3h3l1.5 1.5H13A1.5 1.5 0 0 1 14.5 6v6A1.5 1.5 0 0 1 13 13.5H3A1.5 1.5 0 0 1 1.5 12V4.5z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
              </svg>
              <span className={css({ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 500 })}>{n.name}</span>
            </button>
            {manage && removeBtn(() => unlink(collectSignalIds(n.children), n.name), `Remove folder ${n.name} from project`)}
          </div>
          {!isCollapsed && n.children.length > 0 && <div>{renderNodes(n.children, depth + 1)}</div>}
        </div>
      );
    });

  const groupModes: GroupMode[] = skills.length ? ["disk", "type", "skill", "date"] : ["disk", "type", "date"];
  const pill = (active: boolean) =>
    css({
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      border: `1px solid ${active ? theme.colors.borderSelected : theme.colors.borderOpaque}`,
      backgroundColor: active ? theme.colors.backgroundSecondary : "transparent",
      borderRadius: "999px",
      padding: "4px 12px",
      cursor: "pointer",
      color: active ? theme.colors.contentPrimary : theme.colors.contentSecondary,
      ...theme.typography.LabelSmall,
      outline: "none",
      ":hover": { color: theme.colors.contentPrimary, borderColor: theme.colors.borderSelected },
      ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
    });

  return (
    <div>
      {/* Organize: re-group these files several ways (views — your disk never changes) */}
      <div className={css({ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px", marginBottom: "12px" })}>
        <div className={css({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" })}>
          <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, marginRight: "2px" })}>Organize</span>
          {groupModes.map((m) => (
            <button key={m} type="button" onClick={() => setGroup(m)} aria-pressed={group === m} className={pill(group === m)}>
              {GROUP_LABELS[m]}
              {m === recommended && (
                <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>· recommended</span>
              )}
            </button>
          ))}
        </div>
        <div className={css({ display: "flex", alignItems: "center", gap: "6px" })}>
          <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>Sort</span>
          <button type="button" onClick={() => setSort("name")} aria-pressed={sort === "name"} className={pill(sort === "name")}>Name</button>
          <button type="button" onClick={() => setSort("date")} aria-pressed={sort === "date"} className={pill(sort === "date")}>Newest</button>
        </div>
      </div>

      {group !== "disk" && <DiskReorg key={group} projectId={projectId} mode={group} />}

      {skills.length > 0 && (
        <div className={css({ marginBottom: "12px" })}>
          <div className={css({ marginBottom: "8px", ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>
            Filter by skill
          </div>
          <div className={css({ display: "flex", flexWrap: "wrap", gap: "6px" })}>
            {chip("All", activeSkill === null, () => setActiveSkill(null), files.length)}
            {skills.map((s) => chip(s, activeSkill === s, () => setActiveSkill((cur) => (cur === s ? null : s)), counts.get(s) ?? 0))}
          </div>
        </div>
      )}

      <div className={css({ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "6px", minHeight: "20px" })}>
        {rootLabel ? (
          <div className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, fontFamily: "monospace", wordBreak: "break-all", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>
            {rootLabel}
          </div>
        ) : <span />}
        <div className={css({ display: "flex", gap: "12px", flexShrink: 0, alignItems: "center" })}>
          {allFolders.length > 0 &&
            ([["Expand all", () => setCollapsed(new Set())], ["Collapse all", () => setCollapsed(new Set(allFolders))]] as const).map(([label, onClick]) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className={css({
                  border: "none",
                  background: "none",
                  padding: 0,
                  cursor: "pointer",
                  ...theme.typography.LabelXSmall,
                  color: theme.colors.contentSecondary,
                  textDecoration: "underline",
                  outline: "none",
                  ":hover": { color: theme.colors.contentPrimary },
                  ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
                })}
              >
                {label}
              </button>
            ))}
          <button
            type="button"
            onClick={() => setManage((m) => !m)}
            aria-pressed={manage}
            className={css({
              border: "none",
              background: "none",
              padding: 0,
              cursor: "pointer",
              ...theme.typography.LabelXSmall,
              color: manage ? theme.colors.contentPrimary : theme.colors.contentSecondary,
              fontWeight: manage ? 600 : 400,
              textDecoration: "underline",
              outline: "none",
              ":hover": { color: theme.colors.contentPrimary },
              ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
            })}
          >
            {manage ? "Done" : "Manage"}
          </button>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className={css({ margin: 0, ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
          No files match {activeSkill ? `"${activeSkill}"` : "this project"}.
        </p>
      ) : (
        <div className={css({ display: "flex", flexDirection: "column", gap: "1px" })}>{renderNodes(roots, 0)}</div>
      )}

      <p className={css({ margin: "10px 0 0", ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>
        {activeSkill ? `${shown.length} of ${files.length} files · ` : ""}Opens the original file from this device.
      </p>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Input } from "baseui/input";
import { useToast } from "@/app/components/ui/Toast";

type Entry = { name: string; path: string };
type Browse = { dir: string | null; parent: string | null; dirs: Entry[]; fileCount: number };

const lastSegment = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;

export default function FolderImport() {
  const [css, theme] = useStyletron();
  const router = useRouter();
  const toast = useToast();
  const [cwd, setCwd] = useState<string | null>(null); // null = drive list
  const [data, setData] = useState<Browse | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/fs/browse${cwd ? `?dir=${encodeURIComponent(cwd)}` : ""}`);
        const d = (await res.json()) as Browse & { error?: string };
        if (!active) return;
        if (!res.ok) toast({ message: d.error ?? "Couldn't open that folder.", variant: "danger" });
        else setData(d);
      } catch {
        if (active) toast({ message: "Network error reading the folder.", variant: "danger" });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [cwd, toast]);

  async function create() {
    if (!cwd || creating) return;
    setCreating(true);
    try {
      const res = await fetch("/api/projects/from-folder", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dirPath: cwd, name: name.trim() || lastSegment(cwd) }),
      });
      const d = (await res.json()) as { projectId?: string; files?: number; truncated?: boolean; error?: string };
      if (!res.ok || !d.projectId) {
        toast({ message: d.error ?? "Couldn't create the project.", variant: "danger" });
        setCreating(false);
        return;
      }
      toast({
        message: `Project created from ${d.files} file${d.files === 1 ? "" : "s"}${d.truncated ? " (first 1,500)" : ""}.`,
        variant: "success",
      });
      router.push(`/projects/${d.projectId}`);
    } catch {
      toast({ message: "Network error creating the project.", variant: "danger" });
      setCreating(false);
    }
  }

  const card = css({
    backgroundColor: theme.colors.backgroundPrimary,
    border: `1px solid ${theme.colors.borderOpaque}`,
    borderRadius: "12px",
    padding: "20px",
  });

  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "20px" })}>
      <div className={card}>
        {/* Current location */}
        <div className={css({ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" })}>
          <button
            type="button"
            onClick={() => setCwd(data?.parent ?? null)}
            disabled={cwd === null}
            className={css({
              border: `1px solid ${theme.colors.borderOpaque}`,
              borderRadius: "6px",
              background: "none",
              cursor: cwd === null ? "default" : "pointer",
              opacity: cwd === null ? 0.4 : 1,
              padding: "4px 10px",
              ...theme.typography.LabelSmall,
              color: theme.colors.contentPrimary,
              outline: "none",
              ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
            })}
          >
            ← Up
          </button>
          <span className={css({ ...theme.typography.LabelSmall, color: theme.colors.contentSecondary, fontFamily: "monospace", wordBreak: "break-all" })}>
            {cwd ?? "This computer"}
          </span>
        </div>

        {/* Folder list */}
        <div className={css({ maxHeight: "320px", overflowY: "auto", border: `1px solid ${theme.colors.borderOpaque}`, borderRadius: "8px" })}>
          {loading ? (
            <div className={css({ padding: "16px", ...theme.typography.ParagraphSmall, color: theme.colors.contentTertiary })}>Loading…</div>
          ) : !data || data.dirs.length === 0 ? (
            <div className={css({ padding: "16px", ...theme.typography.ParagraphSmall, color: theme.colors.contentTertiary })}>
              No sub-folders here.{cwd ? ` This folder has ${data?.fileCount ?? 0} file(s).` : ""}
            </div>
          ) : (
            data.dirs.map((e, i) => (
              <button
                key={e.path}
                type="button"
                onClick={() => { setCwd(e.path); setName(""); }}
                className={css({
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  width: "100%",
                  textAlign: "left",
                  border: "none",
                  borderTop: i === 0 ? "none" : `1px solid ${theme.colors.borderOpaque}`,
                  background: "none",
                  cursor: "pointer",
                  padding: "10px 14px",
                  ...theme.typography.LabelSmall,
                  color: theme.colors.contentPrimary,
                  outline: "none",
                  ":hover": { backgroundColor: theme.colors.backgroundSecondary },
                  ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "-2px" },
                })}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden style={{ flexShrink: 0, color: theme.colors.contentTertiary }}>
                  <path d="M1.5 4.5A1.5 1.5 0 0 1 3 3h3l1.5 1.5H13A1.5 1.5 0 0 1 14.5 6v6A1.5 1.5 0 0 1 13 13.5H3A1.5 1.5 0 0 1 1.5 12V4.5z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                </svg>
                <span className={css({ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>{e.name}</span>
                <span aria-hidden className={css({ marginLeft: "auto", color: theme.colors.contentTertiary })}>›</span>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Create panel — only meaningful inside an actual folder */}
      {cwd && (
        <div className={card}>
          <div className={css({ ...theme.typography.LabelMedium, marginBottom: "4px" })}>Add this folder as a project</div>
          <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, marginBottom: "16px" })}>
            <span className={css({ fontFamily: "monospace", wordBreak: "break-all" })}>{cwd}</span>
            {data ? ` — ${data.fileCount} file(s) directly here (sub-folders included when created).` : ""}
          </div>
          <div className={css({ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "flex-end" })}>
            <div className={css({ flex: "1 1 280px", minWidth: 0 })}>
              <label className={css({ display: "block", marginBottom: "6px", ...theme.typography.LabelSmall, color: theme.colors.contentSecondary })}>
                Project name
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.currentTarget.value)}
                aria-label="Project name"
                placeholder={lastSegment(cwd)}
              />
            </div>
            <Button onClick={create} isLoading={creating} disabled={creating}>Create project</Button>
          </div>
        </div>
      )}
    </div>
  );
}

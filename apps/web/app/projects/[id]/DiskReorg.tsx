"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { GROUP_LABELS, type GroupMode } from "@/lib/filetree";
import { useToast } from "@/app/components/ui/Toast";

type Preview = { projectRoot: string; count: number; sample: { name: string; to: string }[]; isGitRepo: boolean };
type Result = { moved: number; failed: number; failures?: { name: string; error: string }[]; isGitRepo: boolean };

export default function DiskReorg({ projectId, mode }: { projectId: string; mode: GroupMode }) {
  const [css, theme] = useStyletron();
  const router = useRouter();
  const toast = useToast();
  const [phase, setPhase] = useState<"idle" | "preview" | "done">("idle");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const card = css({
    marginTop: "12px",
    backgroundColor: theme.colors.backgroundSecondary,
    border: `1px solid ${theme.colors.borderOpaque}`,
    borderRadius: "10px",
    padding: "16px",
  });

  async function loadPreview() {
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/reorg`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, confirm: false }),
      });
      const d = (await res.json()) as Preview & { error?: string };
      if (!res.ok) toast({ message: d.error ?? "Couldn't build a preview.", variant: "danger" });
      else {
        setPreview(d);
        setPhase("preview");
      }
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/reorg`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, confirm: true }),
      });
      const d = (await res.json()) as Result & { error?: string };
      if (!res.ok) {
        toast({ message: d.error ?? "Couldn't apply.", variant: "danger" });
      } else {
        setResult(d);
        setPhase("done");
        toast({
          message: `Moved ${d.moved} file${d.moved === 1 ? "" : "s"}${d.failed ? `, ${d.failed} skipped` : ""}.`,
          variant: d.failed ? "default" : "success",
        });
        router.refresh();
      }
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  async function gitCommit(push: boolean) {
    if (push && !window.confirm("Commit AND push these changes to the remote? Pushing publishes them.")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/git`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ push, message: `Reorganize ${GROUP_LABELS[mode]} (Vitae)` }),
      });
      const d = (await res.json()) as { ok?: boolean; committed?: boolean; pushed?: boolean; note?: string; error?: string };
      if (!res.ok) toast({ message: d.error ?? "Git failed.", variant: "danger" });
      else if (d.note) toast({ message: d.note });
      else toast({ message: `Committed${d.pushed ? " & pushed" : ""}.`, variant: "success" });
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  if (mode === "disk") return null;

  if (phase === "idle") {
    return (
      <div className={css({ marginTop: "10px" })}>
        <Button size="mini" kind="tertiary" onClick={loadPreview} isLoading={busy} disabled={busy}>
          Apply “{GROUP_LABELS[mode]}” to my folder…
        </Button>
      </div>
    );
  }

  if (phase === "preview" && preview) {
    return (
      <div className={card}>
        {preview.count === 0 ? (
          <>
            <div className={css({ ...theme.typography.LabelSmall })}>Already organized this way</div>
            <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, marginTop: "4px" })}>
              No files need to move. Nothing was changed.
            </div>
            <div className={css({ marginTop: "12px" })}>
              <Button size="mini" kind="tertiary" onClick={() => setPhase("idle")}>Close</Button>
            </div>
          </>
        ) : (
          <>
            <div className={css({ ...theme.typography.LabelMedium })}>
              Move {preview.count} file{preview.count === 1 ? "" : "s"} into “{GROUP_LABELS[mode]}” folders
            </div>
            <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, marginTop: "4px" })}>
              This <strong>physically moves your real files</strong> inside{" "}
              <span className={css({ fontFamily: "monospace", wordBreak: "break-all" })}>{preview.projectRoot}</span>. Existing files are never overwritten. This can’t be auto-undone — consider a backup first.
            </div>
            <div className={css({ marginTop: "10px", maxHeight: "160px", overflowY: "auto", ...theme.typography.LabelXSmall, color: theme.colors.contentSecondary, fontFamily: "monospace" })}>
              {preview.sample.map((s) => (
                <div key={s.to} className={css({ padding: "2px 0", wordBreak: "break-all" })}>{s.name} → {s.to}</div>
              ))}
              {preview.count > preview.sample.length && <div className={css({ paddingTop: "4px" })}>… and {preview.count - preview.sample.length} more</div>}
            </div>
            <div className={css({ display: "flex", gap: "8px", marginTop: "14px" })}>
              <Button size="compact" onClick={apply} isLoading={busy} disabled={busy}>Apply changes</Button>
              <Button size="compact" kind="tertiary" onClick={() => setPhase("idle")} disabled={busy}>Cancel</Button>
            </div>
          </>
        )}
      </div>
    );
  }

  if (phase === "done" && result) {
    return (
      <div className={card}>
        <div className={css({ ...theme.typography.LabelMedium })}>
          Moved {result.moved} file{result.moved === 1 ? "" : "s"}{result.failed ? `, ${result.failed} skipped` : ""}
        </div>
        {result.failures && result.failures.length > 0 && (
          <div className={css({ marginTop: "6px", ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>
            {result.failures.map((f) => `${f.name}: ${f.error}`).join(" · ")}
          </div>
        )}
        <div className={css({ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "14px", alignItems: "center" })}>
          {result.isGitRepo ? (
            <>
              <span className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>This folder is a git repo:</span>
              <Button size="compact" kind="secondary" onClick={() => gitCommit(false)} isLoading={busy} disabled={busy}>Commit</Button>
              <Button size="compact" onClick={() => gitCommit(true)} isLoading={busy} disabled={busy}>Commit &amp; push</Button>
            </>
          ) : (
            <span className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentTertiary })}>Not a git repo — nothing to commit.</span>
          )}
          <Button size="compact" kind="tertiary" onClick={() => setPhase("idle")} disabled={busy}>Done</Button>
        </div>
      </div>
    );
  }

  return null;
}

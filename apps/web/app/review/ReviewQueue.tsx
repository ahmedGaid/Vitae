"use client";

import { useEffect, useRef, useState } from "react";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Input } from "baseui/input";
import { Textarea } from "baseui/textarea";
import { Checkbox } from "baseui/checkbox";
import { Tag } from "baseui/tag";
import { Skeleton } from "baseui/skeleton";
import ControlledSelectBW from "@/app/components/bw/ControlledSelectBW";
import ControlledMultiSelectBW from "@/app/components/bw/ControlledMultiSelectBW";
import { FieldLabel } from "@/app/components/bw/FieldLabel";
import { useToast } from "@/app/components/ui/Toast";

type Suggestion = {
  id: string;
  kind: string;
  proposed: {
    name?: string;
    description?: string;
    category?: string;
    role?: string;
    skills?: string[];
    tags?: string[];
    date_start?: string;
    date_end?: string;
    method?: string;
  };
  evidence: {
    files?: number;
    commits?: number;
    sample_paths?: string[];
    signal_ids?: string[];
  };
  confidence: number;
};

type Lists = { category: string[]; role: string[]; tag: string[]; skill: string[] };

type Edit = {
  name: string;
  description: string;
  category: string;
  addCategory: boolean;
  role: string;
  addRole: boolean;
  skills: string[];
  tags: string[];
  tagsAdded: string[];
  date_start: string;
  date_end: string;
};

const HIGH_CONFIDENCE = 0.75;

function initEdit(s: Suggestion): Edit {
  const p = s.proposed;
  return {
    name: p.name ?? "",
    description: p.description ?? "",
    category: p.category ?? "Company",
    addCategory: false,
    role: p.role ?? "",
    addRole: false,
    skills: p.skills ?? [],
    tags: p.tags ?? [],
    tagsAdded: [],
    date_start: p.date_start ?? "",
    date_end: p.date_end ?? "",
  };
}

function confidenceTag(pct: number): { kind: "positive" | "accent" | "warning"; label: string } {
  if (pct >= 75) return { kind: "positive", label: `${pct}% confident` };
  if (pct >= 50) return { kind: "accent", label: `${pct}% confident` };
  return { kind: "warning", label: `${pct}% — review closely` };
}

export default function ReviewQueue() {
  const [css, theme] = useStyletron();
  const toast = useToast();
  const [items, setItems] = useState<Suggestion[]>([]);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [lists, setLists] = useState<Lists>({ category: [], role: [], tag: [], skill: [] });
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState({ approved: 0, rejected: 0 });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focusIdx, setFocusIdx] = useState(-1);

  const rejectStash = useRef<Map<string, { item: Suggestion; idx: number; timer: number }>>(new Map());
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      const [sugRes, listRes] = await Promise.all([
        fetch("/api/suggestions?status=pending"),
        fetch("/api/settings"),
      ]);
      if (active && sugRes.ok) {
        const data = (await sugRes.json()).suggestions as Suggestion[];
        setItems(data);
        setEdits(Object.fromEntries(data.map((s) => [s.id, initEdit(s)])));
      }
      if (active && listRes.ok) setLists((await listRes.json()) as Lists);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Clamp is derived, not synced: focusIdx may transiently exceed the list after
  // a card leaves; all accesses below use safeFocus and guard on the item.
  const safeFocus = focusIdx >= items.length ? items.length - 1 : focusIdx;

  useEffect(() => {
    if (safeFocus >= 0) cardRefs.current[safeFocus]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [safeFocus]);

  function patch(id: string, fields: Partial<Edit>) {
    setEdits((e) => ({ ...e, [id]: { ...e[id], ...fields } }));
  }

  function deselect(id: string) {
    setSelected((s) => {
      if (!s.has(id)) return s;
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  }

  function toggleSelect(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function approveOne(id: string): Promise<{ ok: boolean; name: string; projectId?: string }> {
    const e = edits[id];
    const name = e?.name || items.find((x) => x.id === id)?.proposed.name || "Project";
    const sugg = items.find((x) => x.id === id);
    if (!e || !sugg) return { ok: false, name };
    setBusy((b) => ({ ...b, [id]: true }));
    setError((x) => ({ ...x, [id]: "" }));

    const add: { category?: string[]; role?: string[]; tag?: string[] } = {};
    if (e.addCategory && e.category) add.category = [e.category];
    if (e.addRole && e.role) add.role = [e.role];
    if (e.tagsAdded.length) add.tag = e.tagsAdded;

    const res = await fetch(`/api/suggestions/${id}/approve`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        edits: {
          name: e.name,
          description: e.description,
          category: e.category,
          role: e.role,
          skills: e.skills,
          tags: e.tags,
          date_start: e.date_start,
          date_end: e.date_end,
        },
        add,
      }),
    });

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      setLists((l) => ({
        ...l,
        category: e.addCategory && e.category && !l.category.includes(e.category) ? [...l.category, e.category] : l.category,
        role: e.addRole && e.role && !l.role.includes(e.role) ? [...l.role, e.role] : l.role,
        tag: [...l.tag, ...e.tagsAdded.filter((t) => !l.tag.includes(t))],
      }));
      setItems((xs) => xs.filter((x) => x.id !== id));
      deselect(id);
      setDone((d) => ({ ...d, approved: d.approved + 1 }));
      return { ok: true, name, projectId: data.projectId as string | undefined };
    }
    const msg = (await res.json().catch(() => ({})))?.error ?? "Something went wrong";
    setError((x) => ({ ...x, [id]: String(msg) }));
    setBusy((b) => ({ ...b, [id]: false }));
    return { ok: false, name };
  }

  async function approveCard(id: string) {
    const r = await approveOne(id);
    if (r.ok) {
      toast({
        variant: "success",
        message: `Added “${r.name}” to your timeline`,
        href: r.projectId ? { label: "View", to: `/projects/${r.projectId}` } : undefined,
      });
    }
  }

  async function approveMany(ids: string[]) {
    if (ids.length === 0) return;
    let ok = 0;
    let failed = 0;
    for (const id of ids) {
      const r = await approveOne(id);
      if (r.ok) ok += 1;
      else failed += 1;
    }
    if (ok > 0) {
      toast({
        variant: "success",
        message: `Approved ${ok} project${ok === 1 ? "" : "s"} to your timeline${failed ? ` · ${failed} need a look` : ""}`,
      });
    } else if (failed > 0) {
      toast({ variant: "danger", message: `Couldn't approve ${failed} — check the highlighted cards` });
    }
  }

  function reject(id: string) {
    const idx = items.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const item = items[idx];
    const name = edits[id]?.name || item.proposed.name || "suggestion";
    setItems((xs) => xs.filter((x) => x.id !== id));
    deselect(id);

    const timer = window.setTimeout(() => commitReject(id), 5000);
    rejectStash.current.set(id, { item, idx, timer });

    toast({
      message: `Dismissed “${name}”`,
      duration: 5000,
      action: { label: "Undo", onClick: () => undoReject(id) },
    });
  }

  function undoReject(id: string) {
    const s = rejectStash.current.get(id);
    if (!s) return;
    window.clearTimeout(s.timer);
    rejectStash.current.delete(id);
    setItems((xs) => {
      const next = [...xs];
      next.splice(Math.min(s.idx, next.length), 0, s.item);
      return next;
    });
  }

  async function commitReject(id: string) {
    rejectStash.current.delete(id);
    const res = await fetch(`/api/suggestions/${id}/reject`, { method: "POST" });
    if (res.ok) setDone((d) => ({ ...d, rejected: d.rejected + 1 }));
    else toast({ variant: "danger", message: "Couldn't dismiss that one — it's back in your queue." });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (items.length === 0) return;
      const cur = focusIdx >= items.length ? items.length - 1 : focusIdx;
      switch (e.key) {
        case "j":
          e.preventDefault();
          setFocusIdx(Math.min(cur + 1, items.length - 1));
          break;
        case "k":
          e.preventDefault();
          setFocusIdx(Math.max((cur < 0 ? items.length : cur) - 1, 0));
          break;
        case "a": {
          const s = items[cur];
          if (s && !busy[s.id]) approveCard(s.id);
          break;
        }
        case "r": {
          const s = items[cur];
          if (s) reject(s.id);
          break;
        }
        case "x": {
          const s = items[cur];
          if (s) toggleSelect(s.id);
          break;
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, focusIdx, edits, lists, busy]);

  const fieldGrid = css({
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: "12px",
    [theme.mediaQuery.medium]: { gridTemplateColumns: "1fr 1fr" },
  });
  const fullCol = css({ [theme.mediaQuery.medium]: { gridColumn: "1 / -1" } });

  if (loading) {
    return (
      <div className={css({ display: "flex", flexDirection: "column", gap: "16px" })}>
        {[0, 1].map((i) => (
          <div
            key={i}
            className={css({
              backgroundColor: theme.colors.backgroundPrimary,
              border: `1px solid ${theme.colors.borderOpaque}`,
              borderRadius: "12px",
              padding: "20px",
            })}
          >
            <Skeleton rows={0} height="20px" width="120px" animation />
            <div className={css({ height: "12px" })} />
            <Skeleton rows={4} height="36px" animation overrides={{ Row: { style: { marginBottom: "10px" } } }} />
          </div>
        ))}
      </div>
    );
  }

  const sessionLine = (done.approved > 0 || done.rejected > 0) && (
    <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
      {done.approved} approved · {done.rejected} dismissed this session.
    </div>
  );

  if (items.length === 0) {
    return (
      <div className={css({ display: "flex", flexDirection: "column", gap: "16px" })}>
        {sessionLine}
        <div
          className={css({
            border: `1px dashed ${theme.colors.borderOpaque}`,
            borderRadius: "12px",
            padding: "48px 20px",
            textAlign: "center",
          })}
        >
          <div className={css({ ...theme.typography.LabelMedium })}>You&apos;re all caught up</div>
          <div
            className={css({
              ...theme.typography.ParagraphSmall,
              color: theme.colors.contentSecondary,
              maxWidth: "26rem",
              margin: "4px auto 0",
            })}
          >
            No suggestions waiting. Run the desktop agent on a folder, then the worker,
            and reconstructed projects will appear here for approval.
          </div>
        </div>
      </div>
    );
  }

  const highCount = items.filter((s) => (s.confidence ?? 0) >= HIGH_CONFIDENCE).length;
  const allSelected = selected.size === items.length && items.length > 0;

  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "16px" })}>
      {/* Bulk toolbar */}
      <div
        className={css({
          position: "sticky",
          top: "56px",
          zIndex: 20,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "12px",
          padding: "10px 12px",
          borderRadius: "10px",
          border: `1px solid ${theme.colors.borderOpaque}`,
          backgroundColor: theme.colors.backgroundPrimary,
        })}
      >
        <Checkbox
          checked={allSelected}
          isIndeterminate={selected.size > 0 && !allSelected}
          onChange={(e) =>
            setSelected(e.currentTarget.checked ? new Set(items.map((s) => s.id)) : new Set())
          }
        >
          <span className={css({ ...theme.typography.LabelSmall, color: theme.colors.contentSecondary })}>
            {selected.size > 0 ? `${selected.size} selected` : `${items.length} pending`}
          </span>
        </Checkbox>

        <div className={css({ marginLeft: "auto", display: "flex", flexWrap: "wrap", gap: "8px" })}>
          {selected.size > 0 && (
            <Button size="compact" onClick={() => approveMany([...selected])}>
              Approve {selected.size} selected
            </Button>
          )}
          {highCount > 0 && (
            <Button
              size="compact"
              kind="secondary"
              onClick={() => approveMany(items.filter((s) => (s.confidence ?? 0) >= HIGH_CONFIDENCE).map((s) => s.id))}
            >
              Approve all ≥75% ({highCount})
            </Button>
          )}
        </div>
        <div className={css({ width: "100%", ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>
          Keys: j/k move · a approve · r dismiss · x select
        </div>
      </div>

      {sessionLine}

      {items.map((s, idx) => {
        const e = edits[s.id];
        const pct = Math.round((s.confidence ?? 0) * 100);
        const conf = confidenceTag(pct);
        const sigCount = s.evidence.signal_ids?.length ?? 0;
        const isSel = selected.has(s.id);
        const focused = safeFocus === idx;
        return (
          <div key={s.id} ref={(el) => { cardRefs.current[idx] = el; }}>
            <div
              className={css({
                backgroundColor: theme.colors.backgroundPrimary,
                border: `1px solid ${isSel ? theme.colors.borderSelected : theme.colors.borderOpaque}`,
                borderRadius: "12px",
                padding: "20px",
                boxShadow: focused ? `0 0 0 2px ${theme.colors.borderSelected}` : "none",
                transition: "box-shadow 0.15s ease-out",
              })}
            >
              <div className={css({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", marginBottom: "16px" })}>
                <Checkbox checked={isSel} onChange={() => toggleSelect(s.id)} />
                <Tag closeable={false} kind={conf.kind}>{conf.label}</Tag>
                {sigCount > 0 && (
                  <Tag closeable={false} kind="neutral">
                    {sigCount} signal{sigCount === 1 ? "" : "s"}
                  </Tag>
                )}
                {s.proposed.method && (
                  <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, fontFamily: "monospace" })}>
                    {s.proposed.method}
                  </span>
                )}
              </div>

              <div className={fieldGrid}>
                <div className={fullCol}>
                  <FieldLabel>Name</FieldLabel>
                  <Input size="compact" aria-label="Project name" value={e.name} onChange={(ev) => patch(s.id, { name: ev.currentTarget.value })} />
                </div>
                <ControlledSelectBW
                  label="Category"
                  options={lists.category}
                  value={e.category}
                  onChange={(value, addToSettings) => patch(s.id, { category: value, addCategory: addToSettings })}
                />
                <ControlledSelectBW
                  label="Role"
                  options={lists.role}
                  value={e.role}
                  onChange={(value, addToSettings) => patch(s.id, { role: value, addRole: addToSettings })}
                />
                <div className={fullCol}>
                  <FieldLabel>Description</FieldLabel>
                  <Textarea
                    size="compact"
                    aria-label="Description"
                    value={e.description}
                    onChange={(ev) => patch(s.id, { description: ev.currentTarget.value })}
                  />
                </div>
                <ControlledMultiSelectBW
                  label="Skills"
                  options={lists.skill}
                  values={e.skills}
                  added={[]}
                  allowUseOnce={false}
                  onChange={(values) => patch(s.id, { skills: values })}
                />
                <ControlledMultiSelectBW
                  label="Tags"
                  options={lists.tag}
                  values={e.tags}
                  added={e.tagsAdded}
                  onChange={(values, added) => patch(s.id, { tags: values, tagsAdded: added })}
                />
                <div>
                  <FieldLabel>Start date</FieldLabel>
                  <Input size="compact" type="date" aria-label="Start date" value={e.date_start} onChange={(ev) => patch(s.id, { date_start: ev.currentTarget.value })} />
                </div>
                <div>
                  <FieldLabel>End date</FieldLabel>
                  <Input size="compact" type="date" aria-label="End date" value={e.date_end} onChange={(ev) => patch(s.id, { date_end: ev.currentTarget.value })} />
                </div>
              </div>

              <details className={css({ marginTop: "16px", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
                <summary className={css({ cursor: "pointer" })}>
                  Evidence — {s.evidence.files ?? 0} files, {s.evidence.commits ?? 0} commits
                </summary>
                <ul className={css({ marginTop: "8px", paddingLeft: "16px", borderLeft: `1px solid ${theme.colors.borderOpaque}`, listStyle: "none" })}>
                  {(s.evidence.sample_paths ?? []).map((p, i) => (
                    <li key={i} className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>{p}</li>
                  ))}
                  {(s.evidence.sample_paths ?? []).length === 0 && (
                    <li className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>No sample paths.</li>
                  )}
                </ul>
              </details>

              {error[s.id] && (
                <div
                  role="alert"
                  className={css({
                    marginTop: "12px",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: `1px solid ${theme.colors.negative}`,
                    color: theme.colors.negative,
                    ...theme.typography.ParagraphSmall,
                  })}
                >
                  {error[s.id]}
                </div>
              )}

              <div className={css({ display: "flex", gap: "8px", marginTop: "16px" })}>
                <Button onClick={() => approveCard(s.id)} isLoading={busy[s.id]}>
                  Approve &amp; add to timeline
                </Button>
                <Button kind="tertiary" onClick={() => reject(s.id)} disabled={busy[s.id]}>
                  Dismiss
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

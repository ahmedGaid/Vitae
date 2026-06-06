"use client";

import { useEffect, useState } from "react";

type Suggestion = {
  id: string;
  kind: string;
  proposed: {
    name?: string;
    description?: string;
    category?: string;
    skills?: string[];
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

type Edit = {
  name: string;
  description: string;
  category: string;
  skills: string;
  date_start: string;
  date_end: string;
};

function initEdit(s: Suggestion): Edit {
  const p = s.proposed;
  return {
    name: p.name ?? "",
    description: p.description ?? "",
    category: p.category ?? "Company",
    skills: (p.skills ?? []).join(", "),
    date_start: p.date_start ?? "",
    date_end: p.date_end ?? "",
  };
}

export default function ReviewQueue() {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState({ approved: 0, rejected: 0 });

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch("/api/suggestions?status=pending");
      if (active && res.ok) {
        const data = (await res.json()).suggestions as Suggestion[];
        setItems(data);
        setEdits(Object.fromEntries(data.map((s) => [s.id, initEdit(s)])));
      }
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  function setField(id: string, field: keyof Edit, value: string) {
    setEdits((e) => ({ ...e, [id]: { ...e[id], [field]: value } }));
  }

  async function act(id: string, kind: "approve" | "reject") {
    setBusy((b) => ({ ...b, [id]: true }));
    const res = await fetch(`/api/suggestions/${id}/${kind}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: kind === "approve" ? JSON.stringify(edits[id]) : undefined,
    });
    if (res.ok) {
      setItems((xs) => xs.filter((x) => x.id !== id));
      setDone((d) => ({ ...d, [`${kind}d` as "approved" | "rejected"]: d[`${kind}d` as "approved" | "rejected"] + 1 }));
    } else {
      setBusy((b) => ({ ...b, [id]: false }));
    }
  }

  if (loading) return <p className="text-zinc-500">Loading suggestions…</p>;

  return (
    <div className="flex flex-col gap-4">
      {(done.approved > 0 || done.rejected > 0) && (
        <p className="text-sm text-zinc-500">
          {done.approved} approved · {done.rejected} rejected this session.
        </p>
      )}

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-black/[.15] p-8 text-center text-zinc-500 dark:border-white/[.2]">
          No pending suggestions. Run the agent then the worker to generate some.
        </div>
      ) : (
        items.map((s) => {
          const e = edits[s.id];
          const pct = Math.round((s.confidence ?? 0) * 100);
          return (
            <article
              key={s.id}
              className="rounded-lg border border-black/[.08] p-5 dark:border-white/[.145]"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="rounded-full bg-black/[.06] px-2 py-0.5 text-xs dark:bg-white/[.1]">
                  {s.kind} · {pct}% confidence
                  {s.proposed.method ? ` · ${s.proposed.method}` : ""}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs text-zinc-500">
                  Name
                  <input
                    className="mt-1 w-full rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm text-foreground dark:border-white/[.18]"
                    value={e.name}
                    onChange={(ev) => setField(s.id, "name", ev.target.value)}
                  />
                </label>
                <label className="text-xs text-zinc-500">
                  Category
                  <input
                    className="mt-1 w-full rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm text-foreground dark:border-white/[.18]"
                    value={e.category}
                    onChange={(ev) => setField(s.id, "category", ev.target.value)}
                  />
                </label>
                <label className="text-xs text-zinc-500 sm:col-span-2">
                  Description
                  <textarea
                    className="mt-1 w-full rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm text-foreground dark:border-white/[.18]"
                    rows={2}
                    value={e.description}
                    onChange={(ev) => setField(s.id, "description", ev.target.value)}
                  />
                </label>
                <label className="text-xs text-zinc-500 sm:col-span-2">
                  Skills (comma-separated)
                  <input
                    className="mt-1 w-full rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm text-foreground dark:border-white/[.18]"
                    value={e.skills}
                    onChange={(ev) => setField(s.id, "skills", ev.target.value)}
                  />
                </label>
                <label className="text-xs text-zinc-500">
                  Start (YYYY-MM-DD)
                  <input
                    className="mt-1 w-full rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm text-foreground dark:border-white/[.18]"
                    value={e.date_start}
                    onChange={(ev) => setField(s.id, "date_start", ev.target.value)}
                  />
                </label>
                <label className="text-xs text-zinc-500">
                  End (YYYY-MM-DD)
                  <input
                    className="mt-1 w-full rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm text-foreground dark:border-white/[.18]"
                    value={e.date_end}
                    onChange={(ev) => setField(s.id, "date_end", ev.target.value)}
                  />
                </label>
              </div>

              <details className="mt-3 text-xs text-zinc-500">
                <summary className="cursor-pointer">
                  Evidence: {s.evidence.files ?? 0} files, {s.evidence.commits ?? 0} commits
                  {s.evidence.signal_ids ? ` (${s.evidence.signal_ids.length} signals)` : ""}
                </summary>
                <ul className="mt-1 list-disc pl-5">
                  {(s.evidence.sample_paths ?? []).map((p, i) => (
                    <li key={i} className="break-all font-mono">{p}</li>
                  ))}
                </ul>
              </details>

              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => act(s.id, "approve")}
                  disabled={busy[s.id]}
                  className="h-9 rounded-full bg-foreground px-4 text-sm text-background hover:opacity-90 disabled:opacity-50"
                >
                  {busy[s.id] ? "…" : "Approve"}
                </button>
                <button
                  onClick={() => act(s.id, "reject")}
                  disabled={busy[s.id]}
                  className="h-9 rounded-full border border-black/[.15] px-4 text-sm hover:bg-black/[.04] disabled:opacity-50 dark:border-white/[.2] dark:hover:bg-white/[.06]"
                >
                  Reject
                </button>
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}

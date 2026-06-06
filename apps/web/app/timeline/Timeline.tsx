"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Ev = {
  id: string;
  type: string;
  title: string;
  occurredAt: string;
  source: string;
  projectId: string | null;
  projectName: string | null;
};

const TYPE_LABEL: Record<string, string> = {
  started_project: "Project",
  joined_company: "Company",
  learned_skill: "Skill",
  promotion: "Promotion",
  achievement: "Achievement",
  certification: "Certification",
};

function fmt(d: string) {
  return new Date(d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default function Timeline() {
  const [events, setEvents] = useState<Ev[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", category: "Company", skills: "", date_start: "", date_end: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (t: string) => {
    const qs = t ? `?type=${t}` : "";
    const res = await fetch(`/api/timeline${qs}`);
    if (res.ok) setEvents((await res.json()).events as Ev[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch("/api/timeline");
      if (active && res.ok) setEvents((await res.json()).events as Ev[]);
      if (active) setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  async function changeType(t: string) {
    setType(t);
    setLoading(true);
    await load(t);
  }

  async function addProject(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({ name: "", category: "Company", skills: "", date_start: "", date_end: "" });
      setShowAdd(false);
      await load(type);
    }
    setSaving(false);
  }

  return (
    <div>
      <div className="mb-5 flex items-center gap-3">
        <select
          value={type}
          onChange={(e) => changeType(e.target.value)}
          className="rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm dark:border-white/[.18]"
        >
          <option value="">All types</option>
          {Object.entries(TYPE_LABEL).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <button
          onClick={() => setShowAdd((s) => !s)}
          className="ml-auto h-8 rounded-full border border-black/[.15] px-3 text-sm hover:bg-black/[.04] dark:border-white/[.2] dark:hover:bg-white/[.06]"
        >
          {showAdd ? "Cancel" : "+ Add project"}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={addProject} className="mb-6 grid gap-2 rounded-lg border border-black/[.08] p-4 sm:grid-cols-2 dark:border-white/[.145]">
          <input required placeholder="Project name" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm dark:border-white/[.18]" />
          <input placeholder="Category" value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm dark:border-white/[.18]" />
          <input placeholder="Skills (comma-separated)" value={form.skills}
            onChange={(e) => setForm({ ...form, skills: e.target.value })}
            className="rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm sm:col-span-2 dark:border-white/[.18]" />
          <input placeholder="Start YYYY-MM-DD" value={form.date_start}
            onChange={(e) => setForm({ ...form, date_start: e.target.value })}
            className="rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm dark:border-white/[.18]" />
          <input placeholder="End YYYY-MM-DD" value={form.date_end}
            onChange={(e) => setForm({ ...form, date_end: e.target.value })}
            className="rounded border border-black/[.12] bg-transparent px-2 py-1 text-sm dark:border-white/[.18]" />
          <button disabled={saving} className="h-9 rounded-full bg-foreground px-4 text-sm text-background hover:opacity-90 disabled:opacity-50 sm:col-span-2">
            {saving ? "Saving…" : "Add to timeline"}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-zinc-500">Loading…</p>
      ) : events.length === 0 ? (
        <div className="rounded-lg border border-dashed border-black/[.15] p-8 text-center text-zinc-500 dark:border-white/[.2]">
          Nothing on your timeline yet. Run the agent + worker, then approve
          suggestions in the <Link href="/review" className="underline">review queue</Link>.
        </div>
      ) : (
        <ol className="relative border-l border-black/[.1] pl-6 dark:border-white/[.15]">
          {events.map((ev) => (
            <li key={ev.id} className="mb-6">
              <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-foreground" />
              <div className="text-xs text-zinc-500">{fmt(ev.occurredAt)}</div>
              <div className="mt-0.5 flex items-center gap-2">
                {ev.projectId ? (
                  <Link href={`/projects/${ev.projectId}`} className="font-medium hover:underline">
                    {ev.title}
                  </Link>
                ) : (
                  <span className="font-medium">{ev.title}</span>
                )}
                <span className="rounded-full bg-black/[.06] px-2 py-0.5 text-[11px] text-zinc-600 dark:bg-white/[.1] dark:text-zinc-300">
                  {TYPE_LABEL[ev.type] ?? ev.type}
                </span>
                {ev.source === "ai_suggested" && (
                  <span className="text-[11px] text-zinc-400">AI</span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

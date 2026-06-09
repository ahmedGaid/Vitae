"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Input } from "baseui/input";
import { Select } from "baseui/select";
import { Tag } from "baseui/tag";
import { Skeleton } from "baseui/skeleton";
import ControlledSelectBW from "@/app/components/bw/ControlledSelectBW";
import ControlledMultiSelectBW from "@/app/components/bw/ControlledMultiSelectBW";
import { FieldLabel } from "@/app/components/bw/FieldLabel";

type Ev = {
  id: string;
  type: string;
  title: string;
  occurredAt: string;
  source: string;
  projectId: string | null;
  projectName: string | null;
};

type Lists = { category: string[]; role: string[]; tag: string[]; skill: string[] };
type Opt = { id: string; name: string };
type Facets = { projects: Opt[]; companies: Opt[]; skills: Opt[] };

type Filters = { type: string; projectId: string; companyId: string; skillId: string; from: string; to: string };
const EMPTY_FILTERS: Filters = { type: "", projectId: "", companyId: "", skillId: "", from: "", to: "" };

const TYPE_LABEL: Record<string, string> = {
  started_project: "Project",
  joined_company: "Company",
  learned_skill: "Skill",
  promotion: "Promotion",
  achievement: "Achievement",
  certification: "Certification",
};

const TYPE_OPTIONS = [
  { id: "", label: "All types" },
  ...Object.entries(TYPE_LABEL).map(([id, label]) => ({ id, label })),
];

const EMPTY_FORM = {
  name: "",
  category: "Company",
  addCategory: false,
  role: "",
  addRole: false,
  skills: [] as string[],
  tags: [] as string[],
  tagsAdded: [] as string[],
  date_start: "",
  date_end: "",
};

function fmtMonthDay(d: string) {
  return new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// Group newest-first events into year buckets (the API already sorts desc).
function groupByYear(events: Ev[]): { year: number; items: Ev[] }[] {
  const groups: { year: number; items: Ev[] }[] = [];
  for (const ev of events) {
    const year = new Date(ev.occurredAt).getFullYear();
    const last = groups[groups.length - 1];
    if (last && last.year === year) last.items.push(ev);
    else groups.push({ year, items: [ev] });
  }
  return groups;
}

function buildQuery(f: Filters): string {
  const qs = new URLSearchParams();
  if (f.type) qs.set("type", f.type);
  if (f.projectId) qs.set("projectId", f.projectId);
  if (f.companyId) qs.set("companyId", f.companyId);
  if (f.skillId) qs.set("skillId", f.skillId);
  if (f.from) qs.set("from", f.from);
  if (f.to) qs.set("to", f.to);
  const s = qs.toString();
  return s ? `?${s}` : "";
}

export default function Timeline() {
  const [css, theme] = useStyletron();
  const searchParams = useSearchParams();
  const [events, setEvents] = useState<Ev[]>([]);
  const [lists, setLists] = useState<Lists>({ category: [], role: [], tag: [], skill: [] });
  const [facets, setFacets] = useState<Facets>({ projects: [], companies: [], skills: [] });
  const [loading, setLoading] = useState(true);
  // Initial filters honor the URL (e.g. a skill chip linking to ?skillId=…), so
  // arriving here from elsewhere lands pre-filtered — everything leads onward.
  const [filters, setFilters] = useState<Filters>(() => ({
    type: searchParams.get("type") ?? "",
    projectId: searchParams.get("projectId") ?? "",
    companyId: searchParams.get("companyId") ?? "",
    skillId: searchParams.get("skillId") ?? "",
    from: searchParams.get("from") ?? "",
    to: searchParams.get("to") ?? "",
  }));
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (f: Filters) => {
    const res = await fetch(`/api/timeline${buildQuery(f)}`);
    if (res.ok) setEvents((await res.json()).events as Ev[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const initial: Filters = {
      type: searchParams.get("type") ?? "",
      projectId: searchParams.get("projectId") ?? "",
      companyId: searchParams.get("companyId") ?? "",
      skillId: searchParams.get("skillId") ?? "",
      from: searchParams.get("from") ?? "",
      to: searchParams.get("to") ?? "",
    };
    (async () => {
      const [evRes, listRes, facetRes] = await Promise.all([
        fetch(`/api/timeline${buildQuery(initial)}`),
        fetch("/api/settings"),
        fetch("/api/timeline/facets"),
      ]);
      if (active && evRes.ok) setEvents((await evRes.json()).events as Ev[]);
      if (active && listRes.ok) setLists((await listRes.json()) as Lists);
      if (active && facetRes.ok) setFacets((await facetRes.json()) as Facets);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [searchParams]);

  async function applyFilters(next: Filters) {
    setFilters(next);
    setLoading(true);
    await load(next);
  }

  const activeCount = (Object.keys(EMPTY_FILTERS) as (keyof Filters)[]).filter((k) => filters[k]).length;

  function patch(fields: Partial<typeof EMPTY_FORM>) {
    setForm((f) => ({ ...f, ...fields }));
  }

  async function addProject(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    const add: { category?: string[]; role?: string[]; tag?: string[] } = {};
    if (form.addCategory && form.category) add.category = [form.category];
    if (form.addRole && form.role) add.role = [form.role];
    if (form.tagsAdded.length) add.tag = form.tagsAdded;
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        edits: {
          name: form.name,
          category: form.category,
          role: form.role,
          skills: form.skills,
          tags: form.tags,
          date_start: form.date_start,
          date_end: form.date_end,
        },
        add,
      }),
    });
    if (res.ok) {
      setForm(EMPTY_FORM);
      setShowAdd(false);
      // refresh both the events and the facet lists (a new project may add options)
      const facetRes = await fetch("/api/timeline/facets");
      if (facetRes.ok) setFacets((await facetRes.json()) as Facets);
      await load(filters);
    }
    setSaving(false);
  }

  const fieldGrid = css({
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: "12px",
    [theme.mediaQuery.medium]: { gridTemplateColumns: "1fr 1fr" },
  });
  const fullCol = css({ [theme.mediaQuery.medium]: { gridColumn: "1 / -1" } });

  const selOpts = (opts: Opt[], allLabel: string) => [
    { id: "", label: allLabel },
    ...opts.map((o) => ({ id: o.id, label: o.name })),
  ];
  const selValue = (opts: { id: string; label: string }[], id: string) => [opts.find((o) => o.id === id) ?? opts[0]];

  const typeOpts = TYPE_OPTIONS;
  const projOpts = selOpts(facets.projects, "All projects");
  const compOpts = selOpts(facets.companies, "All companies");
  const skillOpts = selOpts(facets.skills, "All skills");

  return (
    <div>
      {/* Filter + actions panel */}
      <div
        className={css({
          border: `1px solid ${theme.colors.borderOpaque}`,
          borderRadius: "14px",
          backgroundColor: theme.colors.backgroundPrimary,
          padding: "16px",
          marginBottom: "28px",
        })}
      >
      <div
        className={css({
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "12px",
          [theme.mediaQuery.medium]: { gridTemplateColumns: "repeat(4, 1fr)" },
        })}
      >
        <div>
          <FieldLabel>Type</FieldLabel>
          <Select size="compact" clearable={false} searchable={false} options={typeOpts} value={selValue(typeOpts, filters.type)} onChange={({ value }) => applyFilters({ ...filters, type: String(value[0]?.id ?? "") })} />
        </div>
        <div>
          <FieldLabel>Project</FieldLabel>
          <Select size="compact" clearable={false} options={projOpts} value={selValue(projOpts, filters.projectId)} onChange={({ value }) => applyFilters({ ...filters, projectId: String(value[0]?.id ?? "") })} />
        </div>
        <div>
          <FieldLabel>Company</FieldLabel>
          <Select size="compact" clearable={false} options={compOpts} value={selValue(compOpts, filters.companyId)} onChange={({ value }) => applyFilters({ ...filters, companyId: String(value[0]?.id ?? "") })} />
        </div>
        <div>
          <FieldLabel>Skill</FieldLabel>
          <Select size="compact" clearable={false} options={skillOpts} value={selValue(skillOpts, filters.skillId)} onChange={({ value }) => applyFilters({ ...filters, skillId: String(value[0]?.id ?? "") })} />
        </div>
        <div>
          <FieldLabel>From</FieldLabel>
          <Input size="compact" type="date" aria-label="From date" value={filters.from} onChange={(e) => applyFilters({ ...filters, from: e.currentTarget.value })} />
        </div>
        <div>
          <FieldLabel>To</FieldLabel>
          <Input size="compact" type="date" aria-label="To date" value={filters.to} onChange={(e) => applyFilters({ ...filters, to: e.currentTarget.value })} />
        </div>
      </div>

      <div className={css({ display: "flex", alignItems: "center", gap: "12px", marginTop: "14px", minHeight: "32px" })}>
        {activeCount > 0 ? (
          <Button size="mini" kind="tertiary" onClick={() => applyFilters(EMPTY_FILTERS)}>
            Clear {activeCount} filter{activeCount === 1 ? "" : "s"}
          </Button>
        ) : (
          <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>Filter your timeline</span>
        )}
        <div className={css({ marginLeft: "auto" })}>
          <Button size="compact" kind={showAdd ? "tertiary" : "secondary"} onClick={() => setShowAdd((s) => !s)}>
            {showAdd ? "Cancel" : "+ Add project"}
          </Button>
        </div>
      </div>
      </div>

      {showAdd && (
        <form
          onSubmit={addProject}
          className={css({
            backgroundColor: theme.colors.backgroundPrimary,
            border: `1px solid ${theme.colors.borderOpaque}`,
            borderRadius: "12px",
            padding: "20px",
            marginBottom: "24px",
          })}
        >
          <div className={fieldGrid}>
            <div className={fullCol}>
              <FieldLabel>Name</FieldLabel>
              <Input size="compact" aria-label="Project name" value={form.name} placeholder="Project name" onChange={(e) => patch({ name: e.currentTarget.value })} required />
            </div>
            <ControlledSelectBW
              label="Category"
              options={lists.category}
              value={form.category}
              onChange={(value, addToSettings) => patch({ category: value, addCategory: addToSettings })}
            />
            <ControlledSelectBW
              label="Role"
              options={lists.role}
              value={form.role}
              onChange={(value, addToSettings) => patch({ role: value, addRole: addToSettings })}
            />
            <ControlledMultiSelectBW
              label="Skills"
              options={lists.skill}
              values={form.skills}
              added={[]}
              allowUseOnce={false}
              onChange={(values) => patch({ skills: values })}
            />
            <ControlledMultiSelectBW
              label="Tags"
              options={lists.tag}
              values={form.tags}
              added={form.tagsAdded}
              onChange={(values, added) => patch({ tags: values, tagsAdded: added })}
            />
            <div>
              <FieldLabel>Start date</FieldLabel>
              <Input size="compact" type="date" aria-label="Start date" value={form.date_start} onChange={(e) => patch({ date_start: e.currentTarget.value })} />
            </div>
            <div>
              <FieldLabel>End date</FieldLabel>
              <Input size="compact" type="date" aria-label="End date" value={form.date_end} onChange={(e) => patch({ date_end: e.currentTarget.value })} />
            </div>
          </div>
          <div className={css({ marginTop: "16px" })}>
            <Button type="submit" isLoading={saving}>Add to timeline</Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className={css({ paddingLeft: "24px", borderLeft: `1px solid ${theme.colors.borderOpaque}` })}>
          <Skeleton rows={4} height="44px" animation overrides={{ Row: { style: { marginBottom: "16px" } } }} />
        </div>
      ) : events.length === 0 ? (
        <div
          className={css({
            border: `1px dashed ${theme.colors.borderOpaque}`,
            borderRadius: "12px",
            padding: "48px 20px",
            textAlign: "center",
          })}
        >
          <div className={css({ ...theme.typography.LabelMedium })}>
            {activeCount > 0 ? "No events match these filters" : "Your timeline is empty"}
          </div>
          <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, maxWidth: "26rem", margin: "4px auto 0" })}>
            {activeCount > 0 ? (
              <>Try clearing some filters above.</>
            ) : (
              <>
                Run the agent and worker, then approve suggestions in the{" "}
                <Link href="/review" className={css({ color: theme.colors.contentPrimary, textDecoration: "underline" })}>review queue</Link>
                {" "}— or add a project manually above.
              </>
            )}
          </div>
        </div>
      ) : (
        <div>
          {groupByYear(events).map((g) => (
            <section key={g.year} className={css({ marginBottom: "4px" })}>
              <div
                className={css({
                  ...theme.typography.HeadingXSmall,
                  fontVariantNumeric: "tabular-nums",
                  marginBottom: "16px",
                })}
              >
                {g.year}
              </div>
              <ol className={css({ position: "relative", borderLeft: `2px solid ${theme.colors.borderOpaque}`, paddingLeft: "24px", margin: "0 0 8px", listStyle: "none" })}>
                {g.items.map((ev) => (
                  <li key={ev.id} className={css({ position: "relative", marginBottom: "22px" })}>
                    <span
                      className={css({
                        position: "absolute",
                        left: "-30px",
                        top: "5px",
                        width: "11px",
                        height: "11px",
                        borderRadius: "50%",
                        backgroundColor: theme.colors.contentPrimary,
                        boxShadow: `0 0 0 4px ${theme.colors.backgroundPrimary}`,
                      })}
                    />
                    <div className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>{fmtMonthDay(ev.occurredAt)}</div>
                    <div className={css({ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px", marginTop: "4px" })}>
                      {ev.projectId ? (
                        <Link href={`/projects/${ev.projectId}`} className={css({ ...theme.typography.LabelLarge, color: theme.colors.contentPrimary, textDecoration: "none", ":hover": { textDecoration: "underline" } })}>
                          {ev.title}
                        </Link>
                      ) : (
                        <span className={css({ ...theme.typography.LabelLarge })}>{ev.title}</span>
                      )}
                      <Tag closeable={false} kind="neutral">{TYPE_LABEL[ev.type] ?? ev.type}</Tag>
                      {ev.source === "ai_suggested" && <Tag closeable={false} kind="accent">AI</Tag>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

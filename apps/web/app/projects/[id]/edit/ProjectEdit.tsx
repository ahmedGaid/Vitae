"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Input } from "baseui/input";
import { Textarea } from "baseui/textarea";
import { Tag } from "baseui/tag";
import { useToast } from "@/app/components/ui/Toast";
import { PERSON_KINDS } from "@/lib/suggestion";

type PersonRow = { name: string; kind: string; role: string };
type AchievementRow = { description: string; impact: string; occurredOn: string };

type Initial = {
  name: string;
  description: string;
  category: string;
  role: string;
  company: string;
  tags: string[];
  skills: string[];
  people: PersonRow[];
  achievements: AchievementRow[];
  startDate: string;
  endDate: string;
};

export default function ProjectEdit({
  id,
  initial,
  companyOptions,
  peopleOptions,
}: {
  id: string;
  initial: Initial;
  companyOptions: string[];
  peopleOptions: string[];
}) {
  const [css, theme] = useStyletron();
  const router = useRouter();
  const toast = useToast();

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [category, setCategory] = useState(initial.category);
  const [role, setRole] = useState(initial.role);
  const [company, setCompany] = useState(initial.company);
  const [tags, setTags] = useState<string[]>(initial.tags);
  const [skills, setSkills] = useState<string[]>(initial.skills);
  const [people, setPeople] = useState<PersonRow[]>(initial.people);
  const [achievements, setAchievements] = useState<AchievementRow[]>(initial.achievements);
  const [startDate, setStartDate] = useState(initial.startDate);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function save() {
    if (!name.trim()) {
      toast({ message: "Name is required.", variant: "danger" });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          edits: { name, description, category, role, company, tags, skills, date_start: startDate, date_end: endDate },
          people: people.filter((p) => p.name.trim()),
          achievements: achievements.filter((a) => a.description.trim()),
        }),
      });
      if (res.ok) {
        toast({ message: "Project updated.", variant: "success" });
        router.push(`/projects/${id}`);
        router.refresh();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        toast({ message: d.error ?? "Couldn't save.", variant: "danger" });
        setSaving(false);
      }
    } catch {
      toast({ message: "Network error.", variant: "danger" });
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${initial.name}"? This removes the project from Vitae. Your files on disk are not deleted.`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/projects/${id}`, { method: "DELETE" });
      if (res.ok) {
        toast({ message: "Project deleted.", variant: "success" });
        router.push("/timeline");
        router.refresh();
      } else {
        toast({ message: "Couldn't delete.", variant: "danger" });
        setDeleting(false);
      }
    } catch {
      toast({ message: "Network error.", variant: "danger" });
      setDeleting(false);
    }
  }

  const label = css({ display: "block", marginBottom: "6px", ...theme.typography.LabelSmall, color: theme.colors.contentSecondary });
  const field = css({ marginBottom: "16px" });
  const nativeInputStyle = {
    width: "100%",
    padding: "9px 12px",
    borderRadius: "8px",
    border: `2px solid ${theme.colors.borderOpaque}`,
    backgroundColor: theme.colors.backgroundPrimary,
    color: theme.colors.contentPrimary,
    ...theme.typography.ParagraphSmall,
  } as const;
  const nativeInput = css(nativeInputStyle);
  const card = css({
    backgroundColor: theme.colors.backgroundPrimary,
    border: `1px solid ${theme.colors.borderOpaque}`,
    borderRadius: "14px",
    padding: "20px",
  });

  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "640px" })}>
      <datalist id="company-options">
        {companyOptions.map((c) => <option key={c} value={c} />)}
      </datalist>
      <datalist id="people-options">
        {peopleOptions.map((p) => <option key={p} value={p} />)}
      </datalist>

      <div className={card}>
        <div className={field}>
          <label className={label}>Name</label>
          <Input value={name} onChange={(e) => setName(e.currentTarget.value)} aria-label="Project name" />
        </div>
        <div className={field}>
          <label className={label}>Description</label>
          <Textarea value={description} onChange={(e) => setDescription(e.currentTarget.value)} aria-label="Description" rows={3} />
        </div>
        <div className={css({ display: "flex", gap: "12px", flexWrap: "wrap" })}>
          <div className={css({ flex: "1 1 180px" })}>
            <label className={label}>Company</label>
            <input list="company-options" value={company} onChange={(e) => setCompany(e.currentTarget.value)} aria-label="Company" placeholder="Who was it for?" className={nativeInput} />
          </div>
          <div className={css({ flex: "1 1 160px" })}>
            <label className={label}>Category</label>
            <Input value={category} onChange={(e) => setCategory(e.currentTarget.value)} aria-label="Category" placeholder="Company" />
          </div>
          <div className={css({ flex: "1 1 160px" })}>
            <label className={label}>Your role</label>
            <Input value={role} onChange={(e) => setRole(e.currentTarget.value)} aria-label="Role" />
          </div>
        </div>
        <div className={css({ display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "16px" })}>
          <div className={css({ flex: "1 1 160px" })}>
            <label className={label}>Start date</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.currentTarget.value)} aria-label="Start date" className={nativeInput} />
          </div>
          <div className={css({ flex: "1 1 160px" })}>
            <label className={label}>End date</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.currentTarget.value)} aria-label="End date" className={nativeInput} />
          </div>
        </div>
      </div>

      <div className={card}>
        <TagsEditor label="Skills" values={skills} onChange={setSkills} placeholder="Add a skill and press Enter" />
        <div className={css({ marginTop: "16px" })}>
          <TagsEditor label="Tags" values={tags} onChange={setTags} placeholder="Add a tag and press Enter" />
        </div>
      </div>

      <div className={card}>
        <div className={css({ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "12px" })}>
          <label className={css({ ...theme.typography.LabelMedium })}>People you worked with</label>
          <Button size="mini" kind="tertiary" onClick={() => setPeople((ps) => [...ps, { name: "", kind: "", role: "" }])}>+ Add person</Button>
        </div>
        {people.length === 0 ? (
          <p className={css({ margin: 0, ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
            No one added yet. Add colleagues, managers, clients, or mentors and your relationship to them.
          </p>
        ) : (
          <div className={css({ display: "flex", flexDirection: "column", gap: "10px" })}>
            {people.map((p, i) => (
              <div key={i} className={css({ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" })}>
                <input
                  list="people-options"
                  value={p.name}
                  onChange={(e) => { const v = e.currentTarget.value; setPeople((ps) => ps.map((x, j) => (j === i ? { ...x, name: v } : x))); }}
                  aria-label="Person name"
                  placeholder="Name"
                  className={css({ ...nativeInputStyle, flex: "2 1 160px", width: "auto" })}
                />
                <select
                  value={p.kind}
                  onChange={(e) => { const v = e.currentTarget.value; setPeople((ps) => ps.map((x, j) => (j === i ? { ...x, kind: v } : x))); }}
                  aria-label="Relationship"
                  className={css({ ...nativeInputStyle, flex: "1 1 130px", width: "auto", cursor: "pointer" })}
                >
                  <option value="">Relationship…</option>
                  {PERSON_KINDS.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
                </select>
                <input
                  value={p.role}
                  onChange={(e) => { const v = e.currentTarget.value; setPeople((ps) => ps.map((x, j) => (j === i ? { ...x, role: v } : x))); }}
                  aria-label="Their role on the project"
                  placeholder="Their role (optional)"
                  className={css({ ...nativeInputStyle, flex: "2 1 150px", width: "auto" })}
                />
                <button
                  type="button"
                  aria-label="Remove person"
                  onClick={() => setPeople((ps) => ps.filter((_, j) => j !== i))}
                  className={css({ flexShrink: 0, width: "32px", height: "36px", borderRadius: "8px", border: `1px solid ${theme.colors.borderOpaque}`, backgroundColor: "transparent", cursor: "pointer", color: theme.colors.contentTertiary, ":hover": { color: theme.colors.negative } })}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={card}>
        <div className={css({ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: "12px" })}>
          <label className={css({ ...theme.typography.LabelMedium })}>Achievements</label>
          <Button size="mini" kind="tertiary" onClick={() => setAchievements((xs) => [...xs, { description: "", impact: "", occurredOn: "" }])}>+ Add achievement</Button>
        </div>
        {achievements.length === 0 ? (
          <p className={css({ margin: 0, ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
            Measurable wins — records migrated, time saved, systems shipped. These become citable lines in your CV.
          </p>
        ) : (
          <div className={css({ display: "flex", flexDirection: "column", gap: "12px" })}>
            {achievements.map((a, i) => (
              <div key={i} className={css({ display: "flex", flexDirection: "column", gap: "8px" })}>
                <input
                  value={a.description}
                  onChange={(e) => { const v = e.currentTarget.value; setAchievements((xs) => xs.map((x, j) => (j === i ? { ...x, description: v } : x))); }}
                  aria-label="Achievement"
                  placeholder="What you achieved (e.g. Migrated 169k asset records)"
                  className={nativeInput}
                />
                <div className={css({ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" })}>
                  <input
                    value={a.impact}
                    onChange={(e) => { const v = e.currentTarget.value; setAchievements((xs) => xs.map((x, j) => (j === i ? { ...x, impact: v } : x))); }}
                    aria-label="Impact"
                    placeholder="Impact (optional, e.g. cut cutover time 30%)"
                    className={css({ ...nativeInputStyle, flex: "2 1 200px", width: "auto" })}
                  />
                  <input
                    type="date"
                    value={a.occurredOn}
                    onChange={(e) => { const v = e.currentTarget.value; setAchievements((xs) => xs.map((x, j) => (j === i ? { ...x, occurredOn: v } : x))); }}
                    aria-label="When"
                    className={css({ ...nativeInputStyle, flex: "1 1 150px", width: "auto" })}
                  />
                  <button
                    type="button"
                    aria-label="Remove achievement"
                    onClick={() => setAchievements((xs) => xs.filter((_, j) => j !== i))}
                    className={css({ flexShrink: 0, width: "32px", height: "36px", borderRadius: "8px", border: `1px solid ${theme.colors.borderOpaque}`, backgroundColor: "transparent", cursor: "pointer", color: theme.colors.contentTertiary, ":hover": { color: theme.colors.negative } })}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={css({ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" })}>
        <div className={css({ display: "flex", gap: "8px" })}>
          <Button onClick={save} isLoading={saving} disabled={saving}>Save changes</Button>
          <Button kind="tertiary" onClick={() => router.push(`/projects/${id}`)}>Cancel</Button>
        </div>
        <Button kind="secondary" onClick={remove} isLoading={deleting} disabled={deleting}
          overrides={{ BaseButton: { style: { color: theme.colors.negative } } }}>
          Delete project
        </Button>
      </div>
    </div>
  );
}

function TagsEditor({ label, values, onChange, placeholder }: { label: string; values: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [css, theme] = useStyletron();
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v]);
    setDraft("");
  };
  return (
    <div>
      <label className={css({ display: "block", marginBottom: "6px", ...theme.typography.LabelSmall, color: theme.colors.contentSecondary })}>{label}</label>
      {values.length > 0 && (
        <div className={css({ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "8px" })}>
          {values.map((v) => (
            <Tag key={v} kind="neutral" onActionClick={() => onChange(values.filter((x) => x !== v))} overrides={{ Root: { style: { marginLeft: 0, marginRight: 0 } } }}>
              {v}
            </Tag>
          ))}
        </div>
      )}
      <Input
        size="compact"
        value={draft}
        onChange={(e) => setDraft(e.currentTarget.value)}
        aria-label={`Add ${label.toLowerCase()}`}
        placeholder={placeholder}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
      />
    </div>
  );
}

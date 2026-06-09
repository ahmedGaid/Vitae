"use client";

import { useEffect, useState } from "react";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Input } from "baseui/input";
import { Tag } from "baseui/tag";
import { Skeleton } from "baseui/skeleton";

type Lists = { category: string[]; role: string[]; tag: string[]; skill: string[] };
type FieldType = keyof Lists;

const FIELDS: { type: FieldType; label: string; help: string }[] = [
  { type: "category", label: "Categories", help: "e.g. Company, Freelance, Personal" },
  { type: "role", label: "Roles", help: "your role on a project" },
  { type: "tag", label: "Tags", help: "free labels for projects" },
  { type: "skill", label: "Skills", help: "grown from your work; in-use skills can't be deleted" },
];

export default function SettingsLists() {
  const [css, theme] = useStyletron();
  const [lists, setLists] = useState<Lists>({ category: [], role: [], tag: [], skill: [] });
  const [drafts, setDrafts] = useState<Record<FieldType, string>>({ category: "", role: "", tag: "", skill: "" });
  const [error, setError] = useState<Record<FieldType, string>>({ category: "", role: "", tag: "", skill: "" });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch("/api/settings");
      if (active && res.ok) setLists((await res.json()) as Lists);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function add(type: FieldType) {
    const value = drafts[type].trim();
    if (!value) return;
    setError((e) => ({ ...e, [type]: "" }));
    const res = await fetch("/api/settings/vocabulary", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type, value }),
    });
    if (res.ok) {
      setLists((l) =>
        l[type].some((v) => v.toLowerCase() === value.toLowerCase()) ? l : { ...l, [type]: [...l[type], value] },
      );
      setDrafts((d) => ({ ...d, [type]: "" }));
    } else {
      const msg = (await res.json().catch(() => ({})))?.error ?? "Could not add";
      setError((e) => ({ ...e, [type]: String(msg) }));
    }
  }

  async function remove(type: FieldType, value: string) {
    setError((e) => ({ ...e, [type]: "" }));
    const res = await fetch("/api/settings/vocabulary", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type, value }),
    });
    if (res.ok) {
      setLists((l) => ({ ...l, [type]: l[type].filter((v) => v !== value) }));
    } else {
      const msg = (await res.json().catch(() => ({})))?.error ?? "Could not remove";
      setError((e) => ({ ...e, [type]: String(msg) }));
    }
  }

  const grid = css({
    marginTop: "24px",
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: "16px",
    [theme.mediaQuery.medium]: { gridTemplateColumns: "1fr 1fr" },
  });

  if (loading) {
    return (
      <div className={grid}>
        {FIELDS.map(({ type }) => (
          <Skeleton key={type} height="160px" width="100%" animation />
        ))}
      </div>
    );
  }

  return (
    <div className={grid}>
      {FIELDS.map(({ type, label, help }) => (
        <div
          key={type}
          className={css({
            backgroundColor: theme.colors.backgroundPrimary,
            border: `1px solid ${theme.colors.borderOpaque}`,
            borderRadius: "12px",
            padding: "20px",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          })}
        >
          <div>
            <div className={css({ ...theme.typography.LabelMedium })}>{label}</div>
            <div className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentSecondary, marginTop: "2px" })}>{help}</div>
          </div>

          <div className={css({ display: "flex", flexWrap: "wrap", gap: "6px", minHeight: "24px" })}>
            {lists[type].length === 0 && (
              <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>None yet.</span>
            )}
            {lists[type].map((v) => (
              <Tag key={v} kind="neutral" onActionClick={() => remove(type, v)} overrides={{ Root: { style: { marginLeft: 0, marginRight: 0 } } }}>
                {v}
              </Tag>
            ))}
          </div>

          <div className={css({ display: "flex", gap: "8px" })}>
            <div className={css({ flex: 1 })}>
              <Input
                size="compact"
                aria-label={`Add a ${type}`}
                value={drafts[type]}
                placeholder={`Add a ${type}…`}
                onChange={(ev) => { const v = ev.currentTarget.value; setDrafts((d) => ({ ...d, [type]: v })); }}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter") {
                    ev.preventDefault();
                    add(type);
                  }
                }}
              />
            </div>
            <Button size="compact" onClick={() => add(type)}>Add</Button>
          </div>
          {error[type] && (
            <div role="alert" className={css({ ...theme.typography.LabelXSmall, color: theme.colors.negative })}>
              {error[type]}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

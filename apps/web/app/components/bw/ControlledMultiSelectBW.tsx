"use client";

import { useState } from "react";
import { Select } from "baseui/select";
import { Input } from "baseui/input";
import { Button } from "baseui/button";
import { Tag } from "baseui/tag";
import { FieldLabel, Caption, Cluster } from "./FieldLabel";

/**
 * Base Web multi-value controlled field (skills, tags). Chips are Base Web Tags;
 * picking from the user's list uses a Select; new values get the add-to-settings
 * / use-once prompt. `allowUseOnce=false` (skills) hides the use-once choice.
 */
export default function ControlledMultiSelectBW({
  label,
  options,
  values,
  added,
  onChange,
  allowUseOnce = true,
}: {
  label: string;
  options: string[];
  values: string[];
  added: string[];
  onChange: (values: string[], added: string[]) => void;
  allowUseOnce?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const has = (v: string) => values.some((x) => x.toLowerCase() === v.trim().toLowerCase());
  const known = (v: string) => options.some((o) => o.toLowerCase() === v.trim().toLowerCase());

  function add(value: string, addToSettings: boolean) {
    const v = value.trim();
    if (!v || has(v)) return;
    onChange([...values, v], addToSettings ? [...added, v] : added);
  }
  function remove(value: string) {
    onChange(
      values.filter((x) => x !== value),
      added.filter((x) => x !== value),
    );
  }

  const novel = draft.trim() !== "" && !known(draft) && !has(draft);
  const unselected = options.filter((o) => !has(o));

  return (
    <div>
      <FieldLabel>{label}</FieldLabel>

      {values.length > 0 && (
        <Cluster>
          {values.map((v) => (
            <Tag
              key={v}
              kind={known(v) ? "neutral" : "warning"}
              onActionClick={() => remove(v)}
              overrides={{ Root: { style: { marginLeft: 0, marginRight: 0 } } }}
            >
              {v}
              {!known(v) ? " (once)" : ""}
            </Tag>
          ))}
        </Cluster>
      )}

      {unselected.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <Select
            size="compact"
            aria-label={`Add from your ${label.toLowerCase()}`}
            options={unselected.map((o) => ({ id: o, label: o }))}
            value={[]}
            placeholder={`Add from your ${label.toLowerCase()}…`}
            searchable
            clearable={false}
            onChange={({ value }) => {
              const id = value[0]?.id;
              if (id) add(String(id), false);
            }}
          />
        </div>
      )}

      <div style={{ marginTop: 6 }}>
        <Input
          size="compact"
          value={draft}
          aria-label={`Add a new ${label.toLowerCase().replace(/s$/, "")}`}
          placeholder={`Add a new ${label.toLowerCase().replace(/s$/, "")}…`}
          onChange={(e) => setDraft(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft, !allowUseOnce);
              setDraft("");
            }
          }}
        />
      </div>

      {draft.trim() && (
        <Cluster marginTop="6px">
          <Button
            size="mini"
            onClick={() => {
              add(draft, true);
              setDraft("");
            }}
          >
            Add to settings
          </Button>
          {allowUseOnce && (
            <Button
              size="mini"
              kind="secondary"
              onClick={() => {
                add(draft, false);
                setDraft("");
              }}
            >
              Use once
            </Button>
          )}
          {!novel && <Caption>{has(draft) ? "already added" : "in your list"}</Caption>}
        </Cluster>
      )}
    </div>
  );
}

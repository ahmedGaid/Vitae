"use client";

import { useState } from "react";
import { Select } from "baseui/select";
import { Input } from "baseui/input";
import { Button } from "baseui/button";
import { FieldLabel, Caption, Cluster } from "./FieldLabel";

/**
 * Base Web single-value controlled field (category, role). Same proven logic as
 * the Tailwind ControlledSelect — a list of the user's values plus "Other…",
 * with an add-to-settings / use-once prompt — rendered with Base Web controls.
 */
export default function ControlledSelectBW({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string, addToSettings: boolean) => void;
}) {
  const [custom, setCustom] = useState(false);
  const [draft, setDraft] = useState("");
  const known = (v: string) => options.some((o) => o.toLowerCase() === v.trim().toLowerCase());
  const isUseOnce = value !== "" && !known(value);

  if (custom) {
    const novel = draft.trim() !== "" && !known(draft);
    return (
      <div>
        <FieldLabel>{label}</FieldLabel>
        <Input
          autoFocus
          size="compact"
          value={draft}
          aria-label={`New ${label.toLowerCase()}`}
          placeholder={`New ${label.toLowerCase()}…`}
          onChange={(e) => setDraft(e.currentTarget.value)}
        />
        <Cluster marginTop="8px">
          <Button
            size="mini"
            disabled={!draft.trim()}
            onClick={() => {
              onChange(draft.trim(), true);
              setCustom(false);
            }}
          >
            Add to settings
          </Button>
          <Button
            size="mini"
            kind="secondary"
            disabled={!draft.trim()}
            onClick={() => {
              onChange(draft.trim(), false);
              setCustom(false);
            }}
          >
            Use once
          </Button>
          <Button size="mini" kind="tertiary" onClick={() => setCustom(false)}>
            Cancel
          </Button>
        </Cluster>
        {draft.trim() && !novel && <Caption>Already in your list — it will just be selected.</Caption>}
      </div>
    );
  }

  const selectOptions = [
    ...options.map((o) => ({ id: o, label: o })),
    { id: "__other__", label: "+ Other…" },
  ];
  const selValue = value
    ? [{ id: value, label: isUseOnce ? `${value} (once)` : value }]
    : [];

  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <Select
        size="compact"
        aria-label={label}
        options={selectOptions}
        value={selValue}
        clearable
        searchable
        placeholder="—"
        onChange={({ value: v }) => {
          const id = v[0]?.id as string | undefined;
          if (id === "__other__") {
            setDraft(isUseOnce ? value : "");
            setCustom(true);
          } else if (id) {
            onChange(id, false);
          } else {
            onChange("", false);
          }
        }}
      />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Tag } from "baseui/tag";
import { Skeleton } from "baseui/skeleton";

type KeyRow = {
  id: string;
  name: string;
  lastUsedAt: string | null;
  revoked: boolean;
  createdAt: string;
};

export default function DeviceKeys() {
  const [css, theme] = useStyletron();
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function load() {
    const res = await fetch("/api/devices");
    if (res.ok) setKeys((await res.json()).keys ?? []);
  }
  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch("/api/devices");
      if (active && res.ok) setKeys((await res.json()).keys ?? []);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function createKey() {
    setCreating(true);
    setFreshKey(null);
    const res = await fetch("/api/devices", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "My device" }),
    });
    if (res.ok) {
      const data = await res.json();
      setFreshKey(data.key);
      await load();
    }
    setCreating(false);
  }

  return (
    <div
      className={css({
        backgroundColor: theme.colors.backgroundPrimary,
        border: `1px solid ${theme.colors.borderOpaque}`,
        borderRadius: "14px",
        padding: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "16px",
      })}
    >
      <div className={css({ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" })}>
        <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
          Generate a key, then run the agent on a folder or repo to capture it.
        </div>
        <Button size="compact" onClick={createKey} isLoading={creating}>
          Generate key
        </Button>
      </div>

      {freshKey && (
        <div className={css({ borderRadius: "8px", border: `1px solid ${theme.colors.warning}`, padding: "12px" })}>
          <div className={css({ ...theme.typography.LabelSmall })}>Copy this now — it won&apos;t be shown again.</div>
          <div className={css({ display: "flex", alignItems: "center", gap: "8px", marginTop: "8px" })}>
            <code className={css({ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", backgroundColor: theme.colors.backgroundSecondary, borderRadius: "6px", padding: "6px 8px", ...theme.typography.LabelXSmall, fontFamily: "monospace" })}>
              {freshKey}
            </code>
            <Button
              size="mini"
              kind="secondary"
              onClick={() => {
                navigator.clipboard?.writeText(freshKey);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <Skeleton rows={2} height="32px" animation overrides={{ Row: { style: { marginBottom: "8px" } } }} />
      ) : keys.length === 0 ? (
        <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
          No keys yet. Generate one to connect the desktop agent.
        </div>
      ) : (
        <ul className={css({ margin: 0, padding: 0, listStyle: "none" })}>
          {keys.map((k) => (
            <li
              key={k.id}
              className={css({
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                padding: "10px 0",
                borderTop: `1px solid ${theme.colors.borderOpaque}`,
              })}
            >
              <span className={css({ display: "flex", alignItems: "center", gap: "8px", ...theme.typography.LabelSmall })}>
                {k.name}
                {k.revoked && <Tag closeable={false} kind="negative">revoked</Tag>}
              </span>
              <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>
                {k.lastUsedAt ? `last used ${new Date(k.lastUsedAt).toLocaleDateString()}` : "never used"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

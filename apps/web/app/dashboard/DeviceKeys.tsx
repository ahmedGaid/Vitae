"use client";

import { useEffect, useState } from "react";

type KeyRow = {
  id: string;
  name: string;
  lastUsedAt: string | null;
  revoked: boolean;
  createdAt: string;
};

export default function DeviceKeys() {
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [freshKey, setFreshKey] = useState<string | null>(null);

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
    <section className="mt-8 rounded-lg border border-black/[.08] p-5 dark:border-white/[.145]">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Desktop agent keys</h2>
        <button
          onClick={createKey}
          disabled={creating}
          className="h-9 rounded-full bg-foreground px-4 text-sm text-background transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {creating ? "Generating…" : "Generate device key"}
        </button>
      </div>

      {freshKey && (
        <div className="mt-4 rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
          <p className="font-medium text-amber-900 dark:text-amber-200">
            Copy this now — it won&apos;t be shown again:
          </p>
          <code className="mt-2 block break-all rounded bg-black/[.06] p-2 font-mono text-xs dark:bg-white/[.08]">
            {freshKey}
          </code>
          <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">
            Run the agent:{" "}
            <code className="font-mono">
              python -m vitae_agent backfill --root &quot;C:\path&quot; --api
              http://localhost:3000 --key {"<paste>"}
            </code>
          </p>
        </div>
      )}

      <div className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
        {loading ? (
          <p>Loading…</p>
        ) : keys.length === 0 ? (
          <p>No keys yet. Generate one to connect the desktop agent.</p>
        ) : (
          <ul className="divide-y divide-black/[.06] dark:divide-white/[.1]">
            {keys.map((k) => (
              <li key={k.id} className="flex items-center justify-between py-2">
                <span>{k.name}</span>
                <span className="text-xs text-zinc-500">
                  {k.lastUsedAt
                    ? `last used ${new Date(k.lastUsedAt).toLocaleString()}`
                    : "never used"}
                  {k.revoked ? " · revoked" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

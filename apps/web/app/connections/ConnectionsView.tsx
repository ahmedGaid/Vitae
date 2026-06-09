"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Input } from "baseui/input";
import { Tag } from "baseui/tag";
import { useToast } from "@/app/components/ui/Toast";

type Provider = {
  id: string;
  label: string;
  kind: "code" | "cloud" | "email";
  auth: "pat" | "oauth";
  live: boolean;
  help: string;
};
type Conn = {
  id: string;
  provider: string;
  accountLabel: string | null;
  status: string;
  lastSyncedAt: string | null;
  lastSyncCount: number;
};

const KIND_LABEL: Record<Provider["kind"], string> = { code: "Code", cloud: "Cloud storage", email: "Email" };
const KIND_ORDER: Provider["kind"][] = ["code", "cloud", "email"];

function fmtWhen(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function ConnectionsView({ embedded = false }: { embedded?: boolean }) {
  const [css, theme] = useStyletron();
  const toast = useToast();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [conns, setConns] = useState<Conn[]>([]);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/connections");
    if (res.ok) {
      const d = (await res.json()) as { providers: Provider[]; connections: Conn[] };
      setProviders(d.providers);
      setConns(d.connections);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch("/api/connections");
      if (active && res.ok) {
        const d = (await res.json()) as { providers: Provider[]; connections: Conn[] };
        setProviders(d.providers);
        setConns(d.connections);
      }
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const connFor = (id: string) => conns.find((c) => c.provider === id);

  async function connectGitHub() {
    if (!token.trim()) return;
    setBusy("github");
    try {
      const res = await fetch("/api/connections", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: "github", token: token.trim() }),
      });
      const d = (await res.json()) as { accountLabel?: string; error?: string };
      if (!res.ok) toast({ message: d.error ?? "Couldn't connect.", variant: "danger" });
      else {
        toast({ message: `Connected GitHub as ${d.accountLabel}.`, variant: "success" });
        setToken("");
        await load();
      }
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(null);
    }
  }

  async function sync(c: Conn) {
    setBusy(c.id);
    try {
      const res = await fetch(`/api/connections/${c.id}/sync`, { method: "POST" });
      const d = (await res.json()) as { repos?: number; commits?: number; files?: number; inserted?: number; skipped?: number; error?: string };
      if (!res.ok) toast({ message: d.error ?? "Sync failed.", variant: "danger" });
      else {
        const from = d.repos !== undefined ? ` from ${d.repos} repos` : d.files !== undefined ? ` from ${d.files} files` : "";
        toast({
          message: `Imported ${d.inserted} new signal${d.inserted === 1 ? "" : "s"}${from}${d.skipped ? `, ${d.skipped} already had` : ""}.`,
          variant: "success",
        });
      }
      await load();
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(null);
    }
  }

  async function disconnect(c: Conn) {
    if (!window.confirm(`Disconnect ${c.provider}? Already-imported evidence is kept.`)) return;
    setBusy(c.id);
    try {
      const res = await fetch(`/api/connections/${c.id}`, { method: "DELETE" });
      if (res.ok) {
        toast({ message: "Disconnected." });
        await load();
      } else toast({ message: "Couldn't disconnect.", variant: "danger" });
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(null);
    }
  }

  const card = css({
    border: `1px solid ${theme.colors.borderOpaque}`,
    borderRadius: "12px",
    backgroundColor: theme.colors.backgroundPrimary,
    padding: "18px 20px",
  });

  return (
    <div>
      <header className={css({ marginBottom: embedded ? "16px" : "28px" })}>
        {embedded ? (
          <h2 className={css({ ...theme.typography.LabelLarge, margin: 0 })}>Connections</h2>
        ) : (
          <h1 className={css({ ...theme.typography.HeadingMedium, margin: 0 })}>Connections</h1>
        )}
        <p className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, marginTop: "6px", maxWidth: "44rem" })}>
          Bring evidence in from beyond this machine. Connected sources feed the same
          pipeline as the desktop agent: Vitae imports derived signals (never your raw
          files), reconstructs projects, and queues them for your review.
        </p>
      </header>

      {loading ? (
        <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentTertiary })}>Loading…</div>
      ) : (
        KIND_ORDER.map((kind) => {
          const group = providers.filter((p) => p.kind === kind);
          if (group.length === 0) return null;
          return (
            <section key={kind} className={css({ marginBottom: "28px" })}>
              <h2 className={css({ ...theme.typography.LabelLarge, marginBottom: "12px" })}>{KIND_LABEL[kind]}</h2>
              <div className={css({ display: "grid", gridTemplateColumns: "1fr", gap: "12px" })}>
                {group.map((p) => {
                  const c = connFor(p.id);
                  const connected = Boolean(c);
                  return (
                    <div key={p.id} className={card}>
                      <div className={css({ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" })}>
                        <div className={css({ display: "flex", alignItems: "center", gap: "10px" })}>
                          <span className={css({ ...theme.typography.LabelMedium })}>{p.label}</span>
                          {connected ? (
                            <Tag closeable={false} kind={c!.status === "error" ? "negative" : "positive"}>
                              {c!.status === "error" ? "Needs attention" : `Connected: ${c!.accountLabel}`}
                            </Tag>
                          ) : p.live ? (
                            <Tag closeable={false} kind="neutral">Not connected</Tag>
                          ) : (
                            <Tag closeable={false} kind="neutral">Coming soon</Tag>
                          )}
                        </div>
                        {connected && (
                          <div className={css({ display: "flex", gap: "8px" })}>
                            <Button size="mini" onClick={() => sync(c!)} isLoading={busy === c!.id} disabled={busy !== null}>Sync now</Button>
                            <Button size="mini" kind="tertiary" onClick={() => disconnect(c!)} disabled={busy !== null}>Disconnect</Button>
                          </div>
                        )}
                      </div>

                      <p className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, margin: "8px 0 0" })}>{p.help}</p>

                      {connected && (
                        <div className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, marginTop: "8px" })}>
                          Last synced {fmtWhen(c!.lastSyncedAt)}
                          {c!.lastSyncedAt ? ` · ${c!.lastSyncCount} new last time` : ""}
                        </div>
                      )}

                      {/* GitHub PAT connect form */}
                      {!connected && p.id === "github" && (
                        <div className={css({ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" })}>
                          <div className={css({ flex: "1 1 260px", minWidth: "200px" })}>
                            <Input
                              size="compact"
                              type="password"
                              value={token}
                              placeholder="ghp_… personal access token"
                              aria-label="GitHub personal access token"
                              onChange={(e) => setToken(e.currentTarget.value)}
                            />
                          </div>
                          <Button size="compact" onClick={connectGitHub} isLoading={busy === "github"} disabled={busy !== null || !token.trim()}>Connect</Button>
                        </div>
                      )}
                      {!connected && p.live && p.auth === "oauth" && (
                        <div className={css({ marginTop: "12px" })}>
                          <a
                            href={`/api/connections/oauth/${p.id}/start`}
                            className={css({
                              display: "inline-flex",
                              alignItems: "center",
                              height: "36px",
                              padding: "0 16px",
                              borderRadius: "8px",
                              textDecoration: "none",
                              backgroundColor: theme.colors.contentPrimary,
                              color: theme.colors.backgroundPrimary,
                              ...theme.typography.LabelSmall,
                            })}
                          >
                            Connect {p.label}
                          </a>
                        </div>
                      )}
                      {!connected && p.id === "github" && (
                        <div className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, marginTop: "8px" })}>
                          Create a read-only token at{" "}
                          <a
                            href="https://github.com/settings/tokens"
                            target="_blank"
                            rel="noreferrer"
                            className={css({ color: theme.colors.contentSecondary })}
                          >
                            github.com/settings/tokens
                          </a>
                          . It&apos;s stored locally and never sent anywhere but GitHub.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      {!loading && conns.length > 0 && (
        <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, marginTop: "8px" })}>
          After a sync, run the worker to reconstruct projects, then{" "}
          <Link href="/review" className={css({ color: theme.colors.contentPrimary, textDecoration: "underline" })}>review the suggestions</Link>.
        </div>
      )}
    </div>
  );
}

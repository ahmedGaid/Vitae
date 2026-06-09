"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Input } from "baseui/input";
import { useToast } from "@/app/components/ui/Toast";

type Status = {
  configured: boolean;
  source: "user" | "env" | "none";
  provider: string | null;
  masked: string | null;
};

const PROVIDER_LABEL: Record<string, string> = { groq: "Groq", anthropic: "Anthropic", openai: "OpenAI" };

export default function LlmKey() {
  const [css, theme] = useStyletron();
  const toast = useToast();
  const [status, setStatus] = useState<Status | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [provider, setProvider] = useState(""); // "" = auto-detect
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const res = await fetch("/api/settings/llm");
    if (res.ok) setStatus((await res.json()) as Status);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch("/api/settings/llm");
      if (active && res.ok) setStatus((await res.json()) as Status);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function save() {
    const key = keyInput.trim();
    if (!key) return;
    setBusy(true);
    try {
      const res = await fetch("/api/settings/llm", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, provider: provider || undefined }),
      });
      const d = (await res.json()) as Status & { error?: string };
      if (!res.ok) {
        toast({ message: d.error ?? "Couldn't save the key.", variant: "danger" });
      } else {
        setStatus(d);
        setKeyInput("");
        setProvider("");
        toast({ message: `Saved — ${PROVIDER_LABEL[d.provider ?? ""] ?? "AI"} prose is now on.`, variant: "success" });
      }
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      const res = await fetch("/api/settings/llm", { method: "DELETE" });
      if (res.ok) {
        setStatus((await res.json()) as Status);
        toast({ message: "Key removed." });
      }
    } catch {
      toast({ message: "Network error.", variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  const card = css({
    border: `1px solid ${theme.colors.borderOpaque}`,
    borderRadius: "14px",
    backgroundColor: theme.colors.backgroundPrimary,
    padding: "20px",
  });
  const dot = (color: string) =>
    css({ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", backgroundColor: color, flexShrink: 0 });
  const nativeSelect = css({
    height: "48px",
    padding: "0 12px",
    borderRadius: "8px",
    border: `2px solid ${theme.colors.borderOpaque}`,
    backgroundColor: theme.colors.backgroundPrimary,
    color: theme.colors.contentPrimary,
    cursor: "pointer",
    ...theme.typography.ParagraphSmall,
  });

  return (
    <section>
      <h2 className={css({ margin: "0 0 4px", ...theme.typography.HeadingXSmall })}>AI key</h2>
      <p className={css({ margin: "0 0 14px", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, maxWidth: "60ch" })}>
        Bring your own API key to turn on written answers in{" "}
        <Link href="/chat" className={css({ color: theme.colors.contentPrimary })}>Ask</Link> and polished prose in your{" "}
        <Link href="/cv" className={css({ color: theme.colors.contentPrimary })}>CV</Link>. Without one, both still work — they
        return evidence-grounded answers, just not full prose. Your key is stored locally and only ever sent to the AI provider you choose.
      </p>

      <div className={card}>
        {/* Current state */}
        <div className={css({ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px", ...theme.typography.LabelSmall })}>
          {status?.source === "user" ? (
            <>
              <span className={dot(theme.colors.positive)} />
              <span>
                Your <strong>{PROVIDER_LABEL[status.provider ?? ""] ?? status.provider}</strong> key is active
                <span className={css({ color: theme.colors.contentTertiary, fontFamily: "monospace", marginLeft: "8px" })}>{status.masked}</span>
              </span>
            </>
          ) : status?.source === "env" ? (
            <>
              <span className={dot(theme.colors.positive)} />
              <span>Using a server-configured <strong>{PROVIDER_LABEL[status.provider ?? ""] ?? status.provider}</strong> key. Add your own below to use it instead.</span>
            </>
          ) : (
            <>
              <span className={dot(theme.colors.warning)} />
              <span>No AI key yet — answers are evidence-only until you add one.</span>
            </>
          )}
        </div>

        {/* Set a key */}
        <div className={css({ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "stretch" })}>
          <div className={css({ flex: "1 1 280px", minWidth: "200px" })}>
            <Input
              type="password"
              value={keyInput}
              placeholder="Paste an API key (gsk_…, sk-ant-…, sk-…)"
              aria-label="LLM API key"
              onChange={(e) => setKeyInput(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") save();
              }}
            />
          </div>
          <select
            value={provider}
            aria-label="Provider"
            onChange={(e) => setProvider(e.currentTarget.value)}
            className={nativeSelect}
          >
            <option value="">Auto-detect</option>
            <option value="groq">Groq</option>
            <option value="anthropic">Anthropic</option>
            <option value="openai">OpenAI</option>
          </select>
          <Button onClick={save} isLoading={busy} disabled={busy || !keyInput.trim()}>
            {status?.source === "user" ? "Replace key" : "Save key"}
          </Button>
          {status?.source === "user" && (
            <Button kind="tertiary" onClick={remove} disabled={busy}>
              Remove
            </Button>
          )}
        </div>

        <div className={css({ marginTop: "12px", ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>
          No key? Groq is free —{" "}
          <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer" className={css({ color: theme.colors.contentSecondary })}>
            create one at console.groq.com/keys
          </a>
          .
        </div>
      </div>
    </section>
  );
}

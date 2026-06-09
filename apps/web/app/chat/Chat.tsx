"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Input } from "baseui/input";
import { CAREER_PROMPTS, type ChatIntent } from "@/lib/chat";

type Citation = { index: number; projectId: string; name: string };
type Turn = { role: "user" | "assistant"; text: string; citations?: Citation[] };

export default function Chat() {
  const [css, theme] = useStyletron();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, busy]);

  async function ask(question: string, intent?: ChatIntent) {
    const q = question.trim();
    if (!q || busy) return;
    setInput("");
    setBusy(true);
    setTurns((t) => [...t, { role: "user", text: q }]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q, intent }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTurns((t) => [...t, { role: "assistant", text: data.error ?? "Something went wrong." }]);
      } else {
        setTurns((t) => [...t, { role: "assistant", text: data.answer as string, citations: data.citations as Citation[] }]);
      }
    } catch {
      setTurns((t) => [...t, { role: "assistant", text: "Network error — please try again." }]);
    } finally {
      setBusy(false);
    }
  }

  const bubble = (role: "user" | "assistant") =>
    css({
      maxWidth: "85%",
      borderRadius: "16px",
      padding: "10px 16px",
      ...theme.typography.ParagraphSmall,
      ...(role === "user"
        ? { backgroundColor: theme.colors.contentPrimary, color: theme.colors.backgroundPrimary }
        : { backgroundColor: theme.colors.backgroundPrimary, color: theme.colors.contentPrimary, border: `1px solid ${theme.colors.borderOpaque}` }),
    });

  return (
    <div className={css({ display: "flex", flexDirection: "column", flex: 1 })}>
      <div className={css({ flex: 1, display: "flex", flexDirection: "column", gap: "12px" })}>
        {turns.length === 0 ? (
          <div
            className={css({
              backgroundColor: theme.colors.backgroundPrimary,
              border: `1px solid ${theme.colors.borderOpaque}`,
              borderRadius: "12px",
              padding: "20px",
            })}
          >
            <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
              Ask anything about your career. Vitae answers only from your captured-and-approved
              work, and cites the projects it drew on — so you can trust the answer.
            </div>
            <div className={css({ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "16px" })}>
              {CAREER_PROMPTS.map((p) => (
                <Button key={p.intent} size="mini" kind="secondary" onClick={() => ask(p.question, p.intent)}>
                  {p.label}
                </Button>
              ))}
              <Link
                href="/cv"
                className={css({
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  height: "24px",
                  padding: "0 12px",
                  borderRadius: "8px",
                  textDecoration: "none",
                  backgroundColor: theme.colors.contentPrimary,
                  color: theme.colors.backgroundPrimary,
                  ...theme.typography.LabelXSmall,
                })}
              >
                Build a CV →
              </Link>
            </div>
            <div className={css({ marginTop: "12px", ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary })}>
              Or type your own question below.
            </div>
          </div>
        ) : (
          turns.map((t, i) => (
            <div key={i} className={css({ display: "flex", justifyContent: t.role === "user" ? "flex-end" : "flex-start" })}>
              <div className={bubble(t.role)}>
                <div className={css({ whiteSpace: "pre-wrap", lineHeight: 1.5 })}>{t.text}</div>
                {t.citations && t.citations.length > 0 && (
                  <div className={css({ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "10px" })}>
                    {t.citations.map((c) => (
                      <Link
                        key={c.projectId}
                        href={`/projects/${c.projectId}`}
                        className={css({
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          borderRadius: "999px",
                          backgroundColor: theme.colors.backgroundSecondary,
                          color: theme.colors.contentPrimary,
                          padding: "2px 8px",
                          textDecoration: "none",
                          ...theme.typography.LabelXSmall,
                        })}
                      >
                        <span className={css({ color: theme.colors.contentTertiary })}>[{c.index}]</span>
                        {c.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        {busy && (
          <div className={css({ display: "flex", justifyContent: "flex-start" })}>
            <div className={css({ borderRadius: "16px", border: `1px solid ${theme.colors.borderOpaque}`, backgroundColor: theme.colors.backgroundPrimary, padding: "12px 16px", display: "flex", gap: "4px" })}>
              {["0ms", "150ms", "300ms"].map((d) => (
                <span
                  key={d}
                  className={`animate-dot-pulse ${css({ width: "6px", height: "6px", borderRadius: "50%", backgroundColor: theme.colors.contentTertiary })}`}
                  style={{ animationDelay: d }}
                />
              ))}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className={css({ position: "sticky", bottom: "16px", marginTop: "24px", display: "flex", gap: "8px" })}
      >
        <div className={css({ flex: 1 })}>
          <Input
            value={input}
            onChange={(e) => setInput(e.currentTarget.value)}
            aria-label="Ask about your projects, skills, or history"
            placeholder="Ask about your projects, skills, or history…"
            overrides={{ Root: { style: { borderTopLeftRadius: "999px", borderTopRightRadius: "999px", borderBottomLeftRadius: "999px", borderBottomRightRadius: "999px" } } }}
          />
        </div>
        <Button type="submit" disabled={busy || !input.trim()}>
          Ask
        </Button>
      </form>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";

type Citation = { index: number; projectId: string; name: string };
type Turn = {
  role: "user" | "assistant";
  text: string;
  citations?: Citation[];
};

const SUGGESTIONS = [
  "What projects used PL/SQL?",
  "What have I worked on most recently?",
  "Which technologies show up across my projects?",
];

export default function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setInput("");
    setBusy(true);
    setTurns((t) => [...t, { role: "user", text: q }]);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTurns((t) => [...t, { role: "assistant", text: data.error ?? "Something went wrong." }]);
      } else {
        setTurns((t) => [
          ...t,
          { role: "assistant", text: data.answer as string, citations: data.citations as Citation[] },
        ]);
      }
    } catch {
      setTurns((t) => [...t, { role: "assistant", text: "Network error — please try again." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 space-y-4">
        {turns.length === 0 ? (
          <div className="rounded-lg border border-dashed border-black/[.15] p-6 text-sm text-zinc-500 dark:border-white/[.2]">
            <p>Ask anything about your captured-and-approved work. Answers are grounded only in your timeline — with citations you can open.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => ask(s)}
                  className="rounded-full border border-black/[.15] px-3 py-1 text-xs hover:bg-black/[.04] dark:border-white/[.2] dark:hover:bg-white/[.06]"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((t, i) => (
            <div key={i} className={t.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div
                className={
                  t.role === "user"
                    ? "max-w-[85%] rounded-2xl bg-foreground px-4 py-2 text-sm text-background"
                    : "max-w-[85%] rounded-2xl border border-black/[.1] px-4 py-2 text-sm dark:border-white/[.15]"
                }
              >
                <p className="whitespace-pre-wrap">{t.text}</p>
                {t.citations && t.citations.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {t.citations.map((c) => (
                      <Link
                        key={c.projectId}
                        href={`/projects/${c.projectId}`}
                        className="rounded-full bg-black/[.06] px-2 py-0.5 text-[11px] text-zinc-700 hover:underline dark:bg-white/[.1] dark:text-zinc-200"
                      >
                        [{c.index}] {c.name}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        {busy && <p className="text-sm text-zinc-400">Thinking…</p>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="mt-6 flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your projects, skills, or history…"
          className="flex-1 rounded-full border border-black/[.12] bg-transparent px-4 py-2 text-sm dark:border-white/[.18]"
        />
        <button
          disabled={busy || !input.trim()}
          className="h-10 rounded-full bg-foreground px-5 text-sm text-background hover:opacity-90 disabled:opacity-50"
        >
          Ask
        </button>
      </form>
    </div>
  );
}

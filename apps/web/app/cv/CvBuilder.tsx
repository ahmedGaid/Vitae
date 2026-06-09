"use client";

import { useState } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";
import { Input } from "baseui/input";
import { Textarea } from "baseui/textarea";
import { toMarkdown, type Cv, type CvClaim, type CvSkill } from "@/lib/cv";
import { useToast } from "@/app/components/ui/Toast";

type CvResponse = Cv & { method: string; message?: string };

export default function CvBuilder() {
  const [css, theme] = useStyletron();
  const toast = useToast();
  const [target, setTarget] = useState("");
  const [jd, setJd] = useState("");
  const [showJd, setShowJd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cv, setCv] = useState<CvResponse | null>(null);

  async function generate() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/cv", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetRole: target, jobDescription: jd, mode: "auto" }),
      });
      const data = (await res.json()) as CvResponse;
      if (!res.ok) {
        toast({ message: (data as { error?: string }).error ?? "Could not generate CV.", variant: "danger" });
      } else {
        setCv(data);
      }
    } catch {
      toast({ message: "Network error — please try again.", variant: "danger" });
    } finally {
      setBusy(false);
    }
  }

  async function copyMarkdown() {
    if (!cv) return;
    const md = toMarkdown({ summary: cv.summary, experience: cv.experience, skills: cv.skills }, target);
    try {
      await navigator.clipboard.writeText(md);
      toast({ message: "CV copied as Markdown.", variant: "success" });
    } catch {
      toast({ message: "Couldn't access the clipboard.", variant: "danger" });
    }
  }

  const card = css({
    backgroundColor: theme.colors.backgroundPrimary,
    border: `1px solid ${theme.colors.borderOpaque}`,
    borderRadius: "14px",
    padding: "20px",
  });

  const isEmpty = cv?.method === "no-data";

  return (
    <div className={css({ display: "flex", flexDirection: "column", gap: "20px" })}>
      {/* Controls */}
      <div className={card}>
        <div className={css({ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "flex-end" })}>
          <div className={css({ flex: "1 1 320px", minWidth: 0 })}>
            <label className={css({ display: "block", marginBottom: "6px", ...theme.typography.LabelSmall, color: theme.colors.contentSecondary })}>
              Target role <span className={css({ color: theme.colors.contentTertiary })}>(optional)</span>
            </label>
            <Input
              value={target}
              onChange={(e) => setTarget(e.currentTarget.value)}
              aria-label="Target role"
              placeholder="e.g. Senior Oracle ERP Consultant"
              onKeyDown={(e) => {
                if (e.key === "Enter") generate();
              }}
            />
          </div>
          <Button onClick={generate} isLoading={busy} disabled={busy}>
            {cv ? "Regenerate" : "Generate CV"}
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setShowJd((s) => !s)}
          className={css({
            marginTop: "12px",
            border: "none",
            background: "none",
            padding: 0,
            cursor: "pointer",
            ...theme.typography.LabelSmall,
            color: theme.colors.contentSecondary,
            textDecoration: "underline",
            outline: "none",
            ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
          })}
        >
          {showJd ? "Hide job description" : "Paste a job description to tailor"}
        </button>
        {showJd && (
          <div className={css({ marginTop: "12px" })}>
            <Textarea
              value={jd}
              onChange={(e) => setJd(e.currentTarget.value)}
              aria-label="Job description"
              placeholder="Paste the job description here to tailor the CV toward it…"
              rows={5}
            />
          </div>
        )}
      </div>

      {/* Result */}
      {cv && isEmpty && (
        <div className={card}>
          <div className={css({ ...theme.typography.LabelLarge })}>Not enough to build a CV yet</div>
          <p className={css({ marginTop: "8px", marginBottom: 0, maxWidth: "52ch", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>
            {cv.message}
          </p>
          <Link
            href="/review"
            className={css({
              display: "inline-flex",
              marginTop: "16px",
              alignItems: "center",
              height: "40px",
              padding: "0 16px",
              borderRadius: "8px",
              textDecoration: "none",
              backgroundColor: theme.colors.contentPrimary,
              color: theme.colors.backgroundPrimary,
              ...theme.typography.LabelSmall,
            })}
          >
            Go to Review
          </Link>
        </div>
      )}

      {cv && !isEmpty && (
        <div className={css({ display: "flex", flexDirection: "column", gap: "16px" })}>
          <div className={css({ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" })}>
            <span
              className={css({
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                ...theme.typography.LabelXSmall,
                color: theme.colors.contentTertiary,
              })}
            >
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
                <path d="M2.5 6l2.5 2.5L9.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Every line below is backed by your own evidence
            </span>
            <Button size="compact" kind="secondary" onClick={copyMarkdown}>
              Copy as Markdown
            </Button>
          </div>

          {cv.summary && (
            <div className={card}>
              <p className={css({ margin: 0, maxWidth: "70ch", ...theme.typography.ParagraphMedium, lineHeight: 1.6 })}>
                {cv.summary}
              </p>
            </div>
          )}

          <div className={card}>
            <h2 className={css({ margin: "0 0 16px", ...theme.typography.HeadingXSmall })}>Experience</h2>
            <ul className={css({ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "16px" })}>
              {cv.experience.map((c: CvClaim, i) => (
                <li key={i} className={css({ display: "flex", flexDirection: "column", gap: "6px" })}>
                  <span className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentPrimary, lineHeight: 1.5 })}>{c.text}</span>
                  <div className={css({ display: "flex", flexWrap: "wrap", gap: "6px" })}>
                    {c.refs.map((r) => (
                      <Link
                        key={r.projectId}
                        href={`/projects/${r.projectId}`}
                        className={css({
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          borderRadius: "999px",
                          backgroundColor: theme.colors.backgroundSecondary,
                          color: theme.colors.contentSecondary,
                          padding: "2px 10px",
                          textDecoration: "none",
                          ...theme.typography.LabelXSmall,
                        })}
                      >
                        {r.name}
                        {r.summary && <span className={css({ color: theme.colors.contentTertiary })}>· {r.summary}</span>}
                      </Link>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {cv.skills.length > 0 && (
            <div className={card}>
              <h2 className={css({ margin: "0 0 16px", ...theme.typography.HeadingXSmall })}>Skills</h2>
              <div className={css({ display: "flex", flexWrap: "wrap", gap: "8px" })}>
                {cv.skills.map((s: CvSkill) => {
                  const span =
                    s.firstUse || s.lastUse
                      ? `${(s.firstUse ?? "?").slice(0, 4)}–${(s.lastUse ?? "now").slice(0, 4)}`
                      : null;
                  return (
                    <span
                      key={s.name}
                      title={`${s.projectCount} project${s.projectCount === 1 ? "" : "s"}${span ? ` · ${span}` : ""}`}
                      className={css({
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        border: `1px solid ${theme.colors.borderOpaque}`,
                        borderRadius: "999px",
                        padding: "4px 12px",
                        ...theme.typography.LabelSmall,
                      })}
                    >
                      {s.name}
                      <span className={css({ ...theme.typography.LabelXSmall, color: theme.colors.contentTertiary, fontVariantNumeric: "tabular-nums" })}>
                        {s.projectCount}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";
import { Button } from "baseui/button";

// Route-level error boundary. Contains a client render crash to the page that
// threw — the nav and the rest of the app keep working — and shows the actual
// error message so it can be reported instead of a blank "corrupted" screen.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [css, theme] = useStyletron();

  useEffect(() => {
    // Surfaces in the browser console with a stable label for debugging.
    console.error("[Vitae] page error:", error);
    // Ship to the server log so the exact source + stack are visible server-side
    // (render errors caught here never reach window.onerror / ClientErrorReporter).
    try {
      fetch("/api/internal/clientlog", {
        method: "POST",
        headers: { "content-type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          origin: "error-boundary",
          message: error.message,
          source: "(react render)",
          stack: error.stack ?? "",
          url: location.href,
          userAgent: navigator.userAgent,
          digest: error.digest ?? "",
        }),
      }).catch(() => {});
    } catch {
      /* ignore */
    }
  }, [error]);

  return (
    <div className={css({ maxWidth: "640px", margin: "0 auto", padding: "64px 24px" })}>
      <div
        className={css({
          border: `1px solid ${theme.colors.borderOpaque}`,
          borderRadius: "12px",
          backgroundColor: theme.colors.backgroundPrimary,
          padding: "24px",
        })}
      >
        <h1 className={css({ ...theme.typography.HeadingSmall, margin: 0 })}>Something on this page broke</h1>
        <p className={css({ ...theme.typography.ParagraphMedium, color: theme.colors.contentSecondary, marginTop: "8px" })}>
          The rest of Vitae is fine — only this view hit an error. You can retry, or head back.
        </p>
        <pre
          className={css({
            marginTop: "16px",
            padding: "12px",
            borderRadius: "8px",
            backgroundColor: theme.colors.backgroundSecondary,
            ...theme.typography.LabelXSmall,
            color: theme.colors.contentSecondary,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            overflowX: "auto",
          })}
        >
          {error.message || "Unknown error"}
          {error.digest ? `\n\ndigest: ${error.digest}` : ""}
        </pre>
        <div className={css({ display: "flex", gap: "8px", marginTop: "16px", flexWrap: "wrap" })}>
          <Button onClick={() => reset()}>Try again</Button>
          <Link href="/timeline" className={css({ textDecoration: "none" })}>
            <Button kind="tertiary">Back to timeline</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}

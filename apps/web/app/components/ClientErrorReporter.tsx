"use client";

import { useEffect, useState } from "react";

/**
 * Global client-error catcher. React error boundaries (app/error.tsx) only catch
 * errors thrown during *render* — they miss errors thrown in event handlers,
 * async callbacks, and (critically) browser-extension content scripts injected
 * into the page. Those surface as window `error` / `unhandledrejection` events.
 *
 * We surface the error's SOURCE URL prominently, because the source is what
 * tells us who threw it:
 *   - `chrome-extension://…` / `moz-extension://…` / `safari-web-extension://…`
 *     → a browser extension (password manager, autofill) crashing on the page,
 *       NOT a Vitae bug. The classic case: an autofill extension re-scans inputs
 *       (`inputs.map(i => i.value)`) and chokes the instant a new field appears
 *       (e.g. clicking "+ Add person").
 *   - `…/_next/…` (our bundle) → a real Vitae bug; the URL + line locate it.
 *
 * This banner means the next occurrence is captured with full detail on-screen,
 * no DevTools required.
 */
type Captured = {
  message: string;
  source: string;
  line: number;
  origin: "extension" | "vitae" | "unknown";
  stack?: string;
};

// Fire-and-forget: ship the capture to the server log so the exact source URL +
// stack are visible server-side (no DevTools needed to diagnose).
function report(c: Captured) {
  try {
    fetch("/api/internal/clientlog", {
      method: "POST",
      headers: { "content-type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        message: c.message,
        source: c.source,
        line: c.line,
        origin: c.origin,
        stack: c.stack ?? "",
        url: location.href,
        userAgent: navigator.userAgent,
      }),
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}

function classify(source: string): Captured["origin"] {
  if (/^(chrome|moz|safari-web|ms-browser)-extension:\/\//.test(source)) return "extension";
  if (source.includes("/_next/") || source.includes("localhost") || source.startsWith(location.origin)) return "vitae";
  if (source === "") return "unknown";
  return "unknown";
}

export default function ClientErrorReporter() {
  const [hit, setHit] = useState<Captured | null>(null);

  useEffect(() => {
    function onError(e: ErrorEvent) {
      const source = e.filename || "";
      const captured: Captured = {
        message: e.message || String(e.error?.message ?? "Unknown error"),
        source,
        line: e.lineno || 0,
        origin: classify(source),
        stack: e.error?.stack ? String(e.error.stack) : "",
      };
      // Stable, greppable console marker including the decisive source URL.
      console.error("[Vitae client-error]", captured.origin, captured.source + ":" + captured.line, captured.message, e.error);
      report(captured);
      setHit(captured);
    }
    function onRejection(e: PromiseRejectionEvent) {
      const reason = e.reason;
      const stack = reason?.stack ? String(reason.stack) : "";
      const source = (stack && stack.split("\n")[1]) || "";
      console.error("[Vitae client-error] unhandledrejection", reason);
      const captured: Captured = { message: String(reason?.message ?? reason ?? "Unhandled rejection"), source, line: 0, origin: classify(source), stack };
      report(captured);
      setHit(captured);
    }
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  if (!hit) return null;

  const isExt = hit.origin === "extension";
  return (
    <div
      role="alert"
      style={{
        position: "fixed",
        left: 16,
        right: 16,
        bottom: 16,
        zIndex: 2147483647,
        maxWidth: 640,
        margin: "0 auto",
        padding: "14px 16px",
        borderRadius: 12,
        border: `1px solid ${isExt ? "#b45309" : "#b91c1c"}`,
        background: isExt ? "#1f1505" : "#1f0606",
        color: "#fde68a",
        font: "13px/1.5 ui-sans-serif, system-ui, sans-serif",
        boxShadow: "0 8px 30px rgba(0,0,0,0.4)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
        <strong style={{ color: isExt ? "#fbbf24" : "#fca5a5" }}>
          {isExt ? "A browser extension threw this error — not Vitae" : "Vitae hit a client error"}
        </strong>
        <button
          type="button"
          onClick={() => setHit(null)}
          aria-label="Dismiss"
          style={{ background: "transparent", border: "none", color: "inherit", cursor: "pointer", fontSize: 16, lineHeight: 1 }}
        >
          ×
        </button>
      </div>
      <div style={{ marginTop: 6, color: "#fca5a5" }}>{hit.message}</div>
      <div style={{ marginTop: 6, fontFamily: "ui-monospace, monospace", fontSize: 12, color: "#fcd34d", wordBreak: "break-all" }}>
        source: {hit.source || "(none reported)"}{hit.line ? `:${hit.line}` : ""}
      </div>
      {isExt && (
        <div style={{ marginTop: 8, color: "#fde68a" }}>
          This came from a browser extension (likely a password manager / autofill) reacting to the new field, not from Vitae.
          Open this page in a window with extensions disabled (or turn that extension off for localhost) and it will stop.
        </div>
      )}
    </div>
  );
}

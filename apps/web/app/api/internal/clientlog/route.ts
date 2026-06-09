import { NextRequest, NextResponse } from "next/server";

// Sink for client-side errors captured by ClientErrorReporter. Public (no Clerk)
// because window-level errors can fire before/around auth and we want them all.
// Logs to the server console (server.log) with a greppable marker so the exact
// source URL + stack are visible server-side without anyone opening DevTools.
export async function POST(req: NextRequest) {
  try {
    const b = (await req.json().catch(() => ({}))) as {
      message?: string;
      source?: string;
      line?: number;
      origin?: string;
      stack?: string;
      url?: string;
      userAgent?: string;
    };
    const m = String(b.message ?? "").slice(0, 500);
    const src = String(b.source ?? "").slice(0, 500);
    const stack = String(b.stack ?? "").slice(0, 4000);
    // eslint-disable-next-line no-console
    console.error(
      "\n========== [VITAE-CLIENT-ERROR] ==========\n" +
        `origin : ${b.origin ?? "?"}\n` +
        `message: ${m}\n` +
        `source : ${src}${b.line ? ":" + b.line : ""}\n` +
        `page   : ${String(b.url ?? "").slice(0, 300)}\n` +
        `ua     : ${String(b.userAgent ?? "").slice(0, 200)}\n` +
        `stack  :\n${stack}\n` +
        "==========================================\n",
    );
  } catch {
    // never throw from a logging endpoint
  }
  return NextResponse.json({ ok: true });
}

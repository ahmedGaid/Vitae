import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { signal } from "@/db/schema";
import { bearerFrom, verifyDeviceKey } from "@/lib/devicekey";
import { checkSignal } from "@/lib/egress";

// Agent ingest. Auth = device key (Bearer). Body = { signals: [...] }.
// Enforces the egress guard, then inserts idempotently (dedupe per user).
export async function POST(req: NextRequest) {
  const raw = bearerFrom(req.headers.get("authorization"));
  const userId = await verifyDeviceKey(db, raw);
  if (!userId) {
    return NextResponse.json({ error: "invalid device key" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const signals = (body as { signals?: unknown })?.signals;
  if (!Array.isArray(signals)) {
    return NextResponse.json({ error: "expected { signals: [...] }" }, { status: 400 });
  }
  if (signals.length === 0) {
    return NextResponse.json({ inserted: 0, skipped: 0, rejected: 0 });
  }
  if (signals.length > 1000) {
    return NextResponse.json({ error: "batch too large (max 1000)" }, { status: 413 });
  }

  // Egress guard: reject the whole batch if any signal looks unsafe, so a buggy
  // agent fails loudly instead of leaking a raw body.
  const rejections: string[] = [];
  signals.forEach((s, i) => {
    const g = checkSignal(s);
    if (!g.ok) rejections.push(`#${i}: ${g.reason}`);
  });
  if (rejections.length > 0) {
    return NextResponse.json(
      { error: "egress guard rejected batch", rejections },
      { status: 422 },
    );
  }

  const rows = (signals as Array<Record<string, unknown>>).map((s) => ({
    userId,
    kind: s.kind as string,
    sourcePath: (s.source_path as string | undefined) ?? null,
    payload: s.payload as object,
    capturedAt: new Date(s.captured_at as string),
    dedupeKey: s.dedupe_key as string,
  }));

  const inserted = await db
    .insert(signal)
    .values(rows)
    .onConflictDoNothing({ target: [signal.userId, signal.dedupeKey] })
    .returning({ id: signal.id });

  return NextResponse.json({
    inserted: inserted.length,
    skipped: rows.length - inserted.length, // already-uploaded (idempotent)
    rejected: 0,
  });
}

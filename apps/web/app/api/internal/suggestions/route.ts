import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { signal, suggestion } from "@/db/schema";
import { workerAuthorized } from "@/lib/workerauth";

type IncomingSuggestion = {
  kind: string;
  proposed: unknown;
  evidence: unknown;
  confidence: number;
};

// Worker writes suggestions and marks the consumed signals processed.
// Both happen in ONE transaction so a crash can't leave signals "processed"
// with no suggestion (or vice versa).
export async function POST(req: NextRequest) {
  if (!workerAuthorized(req)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let body: {
    userId?: string;
    suggestions?: IncomingSuggestion[];
    processedSignalIds?: string[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const { userId } = body;
  const suggestions = body.suggestions ?? [];
  const processedSignalIds = body.processedSignalIds ?? [];
  if (!userId) {
    return NextResponse.json({ error: "missing userId" }, { status: 400 });
  }

  const result = await db.transaction(async (tx) => {
    let inserted = 0;
    if (suggestions.length > 0) {
      const rows = suggestions.map((s) => ({
        userId,
        kind: s.kind,
        proposed: s.proposed as object,
        evidence: s.evidence as object,
        confidence: s.confidence,
      }));
      const ins = await tx.insert(suggestion).values(rows).returning({ id: suggestion.id });
      inserted = ins.length;
    }

    let processed = 0;
    if (processedSignalIds.length > 0) {
      const upd = await tx
        .update(signal)
        .set({ processed: true })
        .where(and(eq(signal.userId, userId), inArray(signal.id, processedSignalIds)))
        .returning({ id: signal.id });
      processed = upd.length;
    }
    return { inserted, processed };
  });

  return NextResponse.json({
    suggestionsInserted: result.inserted,
    signalsProcessed: result.processed,
  });
}

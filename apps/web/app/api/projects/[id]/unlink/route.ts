import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { project } from "@/db/schema";
import { parseEvidence } from "@/lib/evidence";
import { isUuid } from "@/lib/filetree";

/**
 * Remove files/folders from a project — by dropping their signal ids from the
 * project's evidence. NON-DESTRUCTIVE: the real files on disk are never touched;
 * Vitae just stops counting them as part of this project.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  let signalIds: string[] = [];
  try {
    const body = (await req.json()) as { signalIds?: unknown };
    if (Array.isArray(body.signalIds)) signalIds = body.signalIds.filter(isUuid);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (signalIds.length === 0) return NextResponse.json({ error: "no files to remove" }, { status: 400 });

  const [proj] = await db
    .select({ evidence: project.evidence })
    .from(project)
    .where(and(eq(project.id, id), eq(project.userId, userId)));
  if (!proj) return NextResponse.json({ error: "not found" }, { status: 404 });

  const ev = parseEvidence(proj.evidence);
  const remove = new Set(signalIds);
  const remaining = ev.signalIds.filter((x) => !remove.has(x));
  const removed = ev.signalIds.length - remaining.length;

  const orig = (proj.evidence ?? {}) as Record<string, unknown>;
  const newEvidence = {
    ...orig,
    signal_ids: remaining,
    // The tree only surfaces file_touch signals, so removed ids are all files.
    files: Math.max(0, ev.files - removed),
  };

  await db
    .update(project)
    .set({ evidence: newEvidence })
    .where(and(eq(project.id, id), eq(project.userId, userId)));

  return NextResponse.json({ removed, remaining: remaining.length });
}

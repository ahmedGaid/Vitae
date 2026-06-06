import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { event, project } from "@/db/schema";
import { parseTimelineFilters } from "@/lib/timeline";

// Approved timeline events, newest-first, with the linked project name.
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const f = parseTimelineFilters((k) => req.nextUrl.searchParams.get(k));

  const conds: SQL[] = [eq(event.userId, userId)];
  if (f.type) conds.push(eq(event.type, f.type));
  if (f.from) conds.push(gte(event.occurredAt, f.from));
  if (f.to) conds.push(lte(event.occurredAt, f.to));

  const rows = await db
    .select({
      id: event.id,
      type: event.type,
      title: event.title,
      occurredAt: event.occurredAt,
      source: event.source,
      projectId: event.projectId,
      projectName: project.name,
    })
    .from(event)
    .leftJoin(project, eq(event.projectId, project.id))
    .where(and(...conds))
    .orderBy(desc(event.occurredAt))
    .limit(f.limit)
    .offset(f.offset);

  return NextResponse.json({ events: rows, limit: f.limit, offset: f.offset });
}

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, desc, eq, exists, gte, lte, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { event, project, projectSkill } from "@/db/schema";
import { parseTimelineFilters } from "@/lib/timeline";

// Approved timeline events, newest-first, with the linked project name.
// Company / skill filters match either the event's own column OR the linked
// project's company / skills, so they stay useful even though most events only
// carry a projectId.
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const f = parseTimelineFilters((k) => req.nextUrl.searchParams.get(k));

  const conds: SQL[] = [eq(event.userId, userId)];
  if (f.type) conds.push(eq(event.type, f.type));
  if (f.from) conds.push(gte(event.occurredAt, f.from));
  if (f.to) conds.push(lte(event.occurredAt, f.to));
  if (f.projectId) conds.push(eq(event.projectId, f.projectId));
  if (f.companyId) {
    const c = or(eq(event.companyId, f.companyId), eq(project.companyId, f.companyId));
    if (c) conds.push(c);
  }
  if (f.skillId) {
    const linked = exists(
      db
        .select({ one: projectSkill.skillId })
        .from(projectSkill)
        .where(and(eq(projectSkill.projectId, event.projectId), eq(projectSkill.skillId, f.skillId))),
    );
    const s = or(eq(event.skillId, f.skillId), linked);
    if (s) conds.push(s);
  }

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

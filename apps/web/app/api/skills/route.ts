import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { assembleEvidenceOverview } from "@/lib/evidence-engine";

// Skills ranked by evidence-derived confidence.
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const overview = await assembleEvidenceOverview(db, userId);
  return NextResponse.json({ skills: overview.skills });
}

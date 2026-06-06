import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { approveSuggestion, ApproveError } from "@/lib/approve";
import type { Edits } from "@/lib/suggestion";

// Approve a suggestion -> create real project (+ event + project_skill) rows in
// one transaction, mark it approved. Optional JSON body = edited fields.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  let edits: Edits = {};
  try {
    const body = await req.json();
    if (body && typeof body === "object") edits = body as Edits;
  } catch {
    // no body -> approve as proposed
  }

  try {
    const result = await approveSuggestion(db, userId, id, edits);
    return NextResponse.json({ status: "approved", ...result });
  } catch (e) {
    if (e instanceof ApproveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    throw e;
  }
}

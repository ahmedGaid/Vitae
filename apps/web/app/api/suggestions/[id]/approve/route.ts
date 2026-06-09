import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { approveSuggestion } from "@/lib/approve";
import type { Edits } from "@/lib/suggestion";
import type { VocabAdds } from "@/lib/vocabulary";

// Approve a suggestion -> create real project (+ event + project_skill) rows in
// one transaction, mark it approved. Body = { edits, add } where `add` lists the
// new controlled values the user chose to save to their settings.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  let edits: Edits = {};
  let add: VocabAdds = {};
  try {
    const body = await req.json();
    if (body && typeof body === "object") {
      edits = (body.edits ?? body) as Edits; // tolerate a bare edits object
      if (body.add && typeof body.add === "object") add = body.add as VocabAdds;
    }
  } catch {
    // no body -> approve as proposed
  }

  try {
    const result = await approveSuggestion(db, userId, id, edits, add);
    return NextResponse.json({ status: "approved", ...result });
  } catch (e) {
    const status = (e as { status?: unknown })?.status;
    if (typeof status === "number") {
      return NextResponse.json({ error: (e as Error).message }, { status });
    }
    throw e;
  }
}

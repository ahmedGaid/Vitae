import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { promises as fs } from "node:fs";
import { db } from "@/db";
import { signal } from "@/db/schema";
import { contentTypeFor, basename, isUuid } from "@/lib/files";

export const runtime = "nodejs"; // needs fs

/**
 * Open one of the user's own captured files in its native format. The client
 * passes a signal id (NOT a path) — we look the signal up scoped to the signed-in
 * user, read the file at its stored source_path, and stream it back. Because the
 * path never comes from the client and is bounded to the user's own file_touch
 * signals, there's no path-traversal surface.
 *
 * Local-first: this reads from the machine the server runs on. It works because
 * Vitae runs locally, alongside the files. (A future desktop build makes this the
 * default; a cloud deployment couldn't reach the user's disk at all.)
 */
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("signalId");
  if (!isUuid(id)) return NextResponse.json({ error: "bad signalId" }, { status: 400 });

  const [row] = await db
    .select({ sourcePath: signal.sourcePath, kind: signal.kind })
    .from(signal)
    .where(and(eq(signal.id, id), eq(signal.userId, userId)));

  if (!row || row.kind !== "file_touch" || !row.sourcePath) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  let data: Buffer;
  try {
    data = await fs.readFile(row.sourcePath);
  } catch {
    // File was moved/deleted/renamed since capture, or this machine isn't the one
    // that holds it.
    return NextResponse.json({ error: "file is no longer at its captured path" }, { status: 404 });
  }

  const name = basename(row.sourcePath);
  const safeName = name.replace(/["\r\n]/g, "_");
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "content-type": contentTypeFor(name),
      "content-disposition": `inline; filename="${safeName}"`,
      "cache-control": "private, no-store",
    },
  });
}

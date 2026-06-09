import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { db } from "@/db";
import { project } from "@/db/schema";
import { listProjectFiles } from "@/lib/files";
import { buildFileTree } from "@/lib/filetree";

export const runtime = "nodejs"; // spawns git
const run = promisify(execFile);

/**
 * Commit (and optionally push) the project folder's git repo after a disk reorg.
 * Uses execFile with argument arrays (no shell). Push is OUTWARD-FACING, so it
 * only happens when the request explicitly sets push:true (the UI confirms it).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  let message = "";
  let push = false;
  try {
    const body = (await req.json().catch(() => ({}))) as { message?: unknown; push?: unknown };
    if (typeof body.message === "string") message = body.message.trim();
    push = body.push === true;
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const [proj] = await db
    .select({ evidence: project.evidence })
    .from(project)
    .where(and(eq(project.id, id), eq(project.userId, userId)));
  if (!proj) return NextResponse.json({ error: "not found" }, { status: 404 });

  const files = await listProjectFiles(db, userId, proj.evidence);
  const { rootLabel: root } = buildFileTree(files);
  if (!root) return NextResponse.json({ error: "no project folder" }, { status: 400 });

  try {
    await run("git", ["-C", root, "rev-parse", "--is-inside-work-tree"]);
  } catch {
    return NextResponse.json({ error: "this folder is not a git repository" }, { status: 400 });
  }

  const log: string[] = [];
  try {
    await run("git", ["-C", root, "add", "-A"]);
    try {
      const { stdout } = await run("git", ["-C", root, "commit", "-m", message || "Reorganize files (Vitae)"]);
      log.push(stdout.trim());
    } catch (e) {
      const out = String((e as { stdout?: string }).stdout ?? (e as Error).message ?? "");
      if (/nothing to commit/i.test(out)) {
        return NextResponse.json({ ok: true, committed: false, pushed: false, note: "Nothing to commit." });
      }
      throw e;
    }
    let pushed = false;
    if (push) {
      const { stdout, stderr } = await run("git", ["-C", root, "push"]);
      log.push((stdout || stderr).trim());
      pushed = true;
    }
    return NextResponse.json({ ok: true, committed: true, pushed, log: log.filter(Boolean) });
  } catch (e) {
    const msg = (e as { stderr?: string }).stderr || (e instanceof Error ? e.message : "git failed");
    return NextResponse.json({ error: String(msg).trim() }, { status: 500 });
  }
}

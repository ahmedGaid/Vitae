import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { signal } from "@/db/schema";
import { insertProject } from "@/lib/project";
import { walkDirectory, dateRange } from "@/lib/scan";
import { basename, deriveSkillsFromPaths } from "@/lib/filetree";

export const runtime = "nodejs"; // needs fs

/**
 * Add a local folder as a project. Walks the folder (metadata only — never file
 * bodies), records each file as a file_touch signal, and creates a manual project
 * whose evidence points at those signals (so the file tree + open-file work).
 * Skills are derived from file types; the user names it. Local-first: reads the
 * disk of the machine the server runs on.
 */
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let dirPath = "";
  let name = "";
  try {
    const body = (await req.json()) as { dirPath?: unknown; name?: unknown };
    if (typeof body.dirPath === "string") dirPath = body.dirPath.trim();
    if (typeof body.name === "string") name = body.name.trim();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (!dirPath) return NextResponse.json({ error: "dirPath is required" }, { status: 400 });

  try {
    const st = await fs.stat(dirPath);
    if (!st.isDirectory()) return NextResponse.json({ error: "not a folder" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "folder not found" }, { status: 400 });
  }

  const { files, truncated } = await walkDirectory(dirPath);
  if (files.length === 0) {
    return NextResponse.json({ error: "no files found in that folder" }, { status: 400 });
  }

  const paths = files.map((f) => f.path);
  const skills = deriveSkillsFromPaths(paths);
  const { start, end } = dateRange(files);
  const projName = name || basename(dirPath) || dirPath;

  const rows = files.map((f) => ({
    userId,
    kind: "file_touch" as const,
    sourcePath: f.path,
    payload: { name: basename(f.path) },
    capturedAt: new Date(f.mtimeMs || Date.now()),
    processed: true,
    dedupeKey: `folder:${createHash("sha256").update(f.path).digest("hex")}`,
  }));

  const result = await db.transaction(async (tx) => {
    await tx.insert(signal).values(rows).onConflictDoNothing();
    // Resolve signal ids for these paths (covers rows inserted now or earlier).
    const found = await tx
      .select({ id: signal.id, sourcePath: signal.sourcePath })
      .from(signal)
      .where(and(eq(signal.userId, userId), eq(signal.kind, "file_touch"), inArray(signal.sourcePath, paths)));
    const byPath = new Map<string, string>();
    for (const r of found) if (r.sourcePath && !byPath.has(r.sourcePath)) byPath.set(r.sourcePath, r.id);
    const signalIds = [...byPath.values()];

    const evidence = {
      files: byPath.size,
      commits: 0,
      signal_ids: signalIds,
      sample_paths: [...byPath.keys()].slice(0, 8),
    };

    const projectId = await insertProject(
      tx,
      userId,
      {
        name: projName,
        description: `Imported from ${dirPath}`,
        category: "Company",
        role: "",
        company: "",
        tags: [],
        skills,
        dateStart: start,
        dateEnd: end,
      },
      { source: "manual", confidence: null, evidence },
    );
    return { projectId, files: byPath.size };
  });

  return NextResponse.json({ ...result, skills, truncated });
}

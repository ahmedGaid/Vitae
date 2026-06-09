import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { promises as fs } from "node:fs";
import path from "node:path";
import { db } from "@/db";
import { project, projectSkill, signal, skill } from "@/db/schema";
import { listProjectFiles } from "@/lib/files";
import { buildFileTree, planReorg, type GroupMode } from "@/lib/filetree";

export const runtime = "nodejs"; // needs fs

const VALID: GroupMode[] = ["type", "skill", "date"];

/** Is there a .git anywhere from `dir` up to the filesystem root? */
async function detectGit(dir: string): Promise<boolean> {
  let cur = dir;
  for (let i = 0; i < 40; i++) {
    try {
      await fs.stat(path.join(cur, ".git"));
      return true;
    } catch {
      /* keep climbing */
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return false;
}

/**
 * Re-group a project's files ON DISK to match a grouping. Two-phase by design:
 *   confirm:false → returns the move plan (preview) and changes nothing.
 *   confirm:true  → physically moves the files, then updates Vitae's paths.
 * Guards: destinations are forced under the project root; existing targets are
 * never overwritten (skipped); each file is best-effort with per-file failures
 * reported. This mutates the user's real files — the UI requires explicit approval.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  let mode: GroupMode = "type";
  let confirm = false;
  try {
    const body = (await req.json()) as { mode?: unknown; confirm?: unknown };
    if (VALID.includes(body.mode as GroupMode)) mode = body.mode as GroupMode;
    else return NextResponse.json({ error: "invalid mode" }, { status: 400 });
    confirm = body.confirm === true;
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const [proj] = await db
    .select({ evidence: project.evidence })
    .from(project)
    .where(and(eq(project.id, id), eq(project.userId, userId)));
  if (!proj) return NextResponse.json({ error: "not found" }, { status: 404 });

  const files = await listProjectFiles(db, userId, proj.evidence);
  if (files.length === 0) return NextResponse.json({ error: "this project has no files" }, { status: 400 });

  const { rootLabel: projectRoot } = buildFileTree(files);
  const skillRows = await db
    .select({ name: skill.name })
    .from(projectSkill)
    .innerJoin(skill, eq(projectSkill.skillId, skill.id))
    .where(eq(projectSkill.projectId, id));
  const plan = planReorg(files, mode, skillRows.map((s) => s.name), projectRoot);
  const isGitRepo = await detectGit(projectRoot);

  if (!confirm) {
    return NextResponse.json({
      projectRoot,
      count: plan.length,
      sample: plan.slice(0, 12).map((m) => ({ name: m.name, to: m.to })),
      isGitRepo,
    });
  }

  const sep = projectRoot.includes("\\") ? "\\" : "/";
  const rootPrefix = projectRoot.toLowerCase() + sep;
  let moved = 0;
  const failures: { name: string; error: string }[] = [];

  for (const m of plan) {
    if (!m.to.toLowerCase().startsWith(rootPrefix)) {
      failures.push({ name: m.name, error: "destination outside project root" });
      continue;
    }
    try {
      await fs.mkdir(path.dirname(m.to), { recursive: true });
      // Never overwrite an existing file.
      let exists = true;
      try {
        await fs.access(m.to);
      } catch {
        exists = false;
      }
      if (exists) {
        failures.push({ name: m.name, error: "a file already exists at the target" });
        continue;
      }
      await fs.rename(m.from, m.to);
      await db.update(signal).set({ sourcePath: m.to }).where(and(eq(signal.id, m.signalId), eq(signal.userId, userId)));
      moved++;
    } catch (e) {
      failures.push({ name: m.name, error: e instanceof Error ? e.message : "move failed" });
    }
  }

  return NextResponse.json({ moved, failed: failures.length, failures: failures.slice(0, 10), isGitRepo });
}

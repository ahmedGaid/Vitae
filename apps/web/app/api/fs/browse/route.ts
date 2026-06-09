import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import { SKIP_DIRS } from "@/lib/scan";

export const runtime = "nodejs"; // needs fs

/**
 * In-app folder browser for "add a folder as a project". Lists drive roots (no
 * dir) or the sub-folders + file count of a folder. Clerk-authed; reads only
 * directory listings (names), never file contents. Local-first: reflects the disk
 * of the machine the server runs on.
 */
async function listDrives(): Promise<{ name: string; path: string }[]> {
  const out: { name: string; path: string }[] = [];
  for (let c = 67; c <= 90; c++) {
    const root = `${String.fromCharCode(c)}:\\`;
    try {
      await fs.access(root);
      out.push({ name: root, path: root });
    } catch {
      /* drive not present */
    }
  }
  return out;
}

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const dir = req.nextUrl.searchParams.get("dir");
  if (!dir) {
    const drives = await listDrives();
    // Fallback for non-Windows / no drives: start at the OS root.
    const dirs = drives.length ? drives : [{ name: "/", path: "/" }];
    return NextResponse.json({ dir: null, parent: null, dirs, fileCount: 0 });
  }

  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return NextResponse.json({ error: "can't open that folder" }, { status: 400 });
  }

  const dirs = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith(".") && !SKIP_DIRS.has(e.name.toLowerCase()))
    .map((e) => ({ name: e.name, path: path.join(dir, e.name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const fileCount = entries.filter((e) => e.isFile() && !e.name.startsWith(".")).length;

  const parent = path.dirname(dir);
  return NextResponse.json({ dir, parent: parent === dir ? null : parent, dirs, fileCount });
}

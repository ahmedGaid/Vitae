/**
 * Server-side directory scanning for "add a folder as a project". Reads only file
 * metadata (paths + mtimes), never file bodies — consistent with the
 * derived-signals-only stance. Local-first: runs on the machine that holds the
 * files. node:fs, so server-only.
 */
import { promises as fs } from "node:fs";
import path from "node:path";

export const SKIP_DIRS = new Set([
  "node_modules", ".git", ".next", ".turbo", "dist", "build", "out", "coverage",
  ".venv", "venv", "env", "__pycache__", ".idea", ".vscode", ".cache", "bin", "obj",
]);

export const SCAN_FILE_CAP = 1500;

export type ScannedFile = { path: string; mtimeMs: number };

/** Skip noise dirs, hidden dirs (.*), and obvious vendored output. */
function skipDir(name: string): boolean {
  return name.startsWith(".") || SKIP_DIRS.has(name.toLowerCase());
}

/**
 * Walk a directory recursively collecting files (path + mtime). Stops at
 * maxFiles (sets truncated). Unreadable subdirectories are skipped, not fatal.
 */
export async function walkDirectory(
  root: string,
  maxFiles = SCAN_FILE_CAP,
): Promise<{ files: ScannedFile[]; truncated: boolean }> {
  const files: ScannedFile[] = [];
  let truncated = false;

  async function walk(dir: string): Promise<void> {
    if (files.length >= maxFiles) {
      truncated = true;
      return;
    }
    let entries: import("node:fs").Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return; // permission denied / gone — skip
    }
    for (const e of entries) {
      if (files.length >= maxFiles) {
        truncated = true;
        return;
      }
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!skipDir(e.name)) await walk(full);
      } else if (e.isFile() && !e.name.startsWith(".")) {
        let mtimeMs = 0;
        try {
          mtimeMs = (await fs.stat(full)).mtimeMs;
        } catch {
          /* ignore */
        }
        files.push({ path: full, mtimeMs });
      }
    }
  }

  await walk(root);
  return { files, truncated };
}

/** Earliest/latest mtime → {start,end} as YYYY-MM-DD (null when no files). */
export function dateRange(files: ScannedFile[]): { start: string | null; end: string | null } {
  const stamps = files.map((f) => f.mtimeMs).filter((m) => m > 0).sort((a, b) => a - b);
  if (stamps.length === 0) return { start: null, end: null };
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { start: iso(stamps[0]), end: iso(stamps[stamps.length - 1]) };
}

/**
 * Google Drive connector: list the user's file metadata (never contents) and map
 * each file to a `file_touch` signal — the same shape the desktop agent produces,
 * so the worker reconstructs projects from Drive exactly as it does from disk.
 */
import { capSnippet, type NormalizedSignal } from "@/lib/connectors";

export type DriveFile = { id: string; name: string; mimeType?: string; modifiedTime?: string; webViewLink?: string };

const EPOCH = "1970-01-01T00:00:00.000Z";
function safeIso(v: string | null | undefined): string {
  if (!v) return EPOCH;
  const d = new Date(v);
  return isNaN(d.getTime()) ? EPOCH : d.toISOString();
}

/** List up to `max` non-folder, non-trashed files, newest first (metadata only). */
export async function listDriveFiles(accessToken: string, max = 200): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let pageToken: string | undefined;
  while (out.length < max) {
    const qs = new URLSearchParams({
      pageSize: "100",
      fields: "nextPageToken, files(id,name,mimeType,modifiedTime,webViewLink)",
      q: "trashed = false and mimeType != 'application/vnd.google-apps.folder'",
      orderBy: "modifiedTime desc",
    });
    if (pageToken) qs.set("pageToken", pageToken);
    const resp = await fetch(`https://www.googleapis.com/drive/v3/files?${qs.toString()}`, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) throw new Error(`Drive list failed: ${resp.status}`);
    const d = (await resp.json()) as { files?: DriveFile[]; nextPageToken?: string };
    out.push(...(d.files ?? []));
    pageToken = d.nextPageToken;
    if (!pageToken) break;
  }
  return out.slice(0, max);
}

/** Map a Drive file to a derived file_touch signal (name + mime only, no body). */
export function normalizeDriveSignal(f: DriveFile): NormalizedSignal {
  return {
    kind: "file_touch",
    source_path: f.webViewLink ?? f.name,
    captured_at: safeIso(f.modifiedTime),
    dedupe_key: `google_drive:file:${f.id}`,
    payload: { source: "google_drive", name: f.name, mimeType: f.mimeType ?? null, snippet: capSnippet(f.name) },
  };
}

import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { resolveAppUser } from "@/lib/user";
import { getUserLlmStatus, setUserLlmKey, clearUserLlmKey } from "@/lib/llm-key";
import type { LlmProvider } from "@/lib/llm";

const PROVIDERS = ["groq", "anthropic", "openai"];

// Ensure the app_user row exists (user_setting FKs it) before writing.
async function ensureUser(userId: string) {
  const user = await currentUser();
  const email =
    user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses?.[0]?.emailAddress ?? "";
  await resolveAppUser(db, { id: userId, email });
}

// Status only — never returns the raw key.
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  return NextResponse.json(await getUserLlmStatus(db, userId));
}

// Save the user's key. Provider is auto-detected from the key prefix; an explicit
// provider can be passed when detection is ambiguous.
export async function PUT(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { key?: unknown; provider?: unknown };
  const key = typeof body.key === "string" ? body.key.trim() : "";
  if (!key) return NextResponse.json({ error: "Paste an API key first." }, { status: 400 });
  const provider = PROVIDERS.includes(String(body.provider)) ? (body.provider as LlmProvider) : undefined;

  await ensureUser(userId);
  try {
    await setUserLlmKey(db, userId, key, provider);
  } catch {
    return NextResponse.json(
      { error: "Couldn't tell which provider this key is for — choose Groq, Anthropic, or OpenAI." },
      { status: 422 },
    );
  }
  return NextResponse.json(await getUserLlmStatus(db, userId));
}

export async function DELETE() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  await clearUserLlmKey(db, userId);
  return NextResponse.json(await getUserLlmStatus(db, userId));
}

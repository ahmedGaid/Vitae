import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { deviceKey } from "@/db/schema";
import { resolveAppUser } from "@/lib/user";
import { generateDeviceKey } from "@/lib/devicekey";

// List the caller's device keys (never returns the raw token).
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const rows = await db
    .select({
      id: deviceKey.id,
      name: deviceKey.name,
      lastUsedAt: deviceKey.lastUsedAt,
      revoked: deviceKey.revoked,
      createdAt: deviceKey.createdAt,
    })
    .from(deviceKey)
    .where(eq(deviceKey.userId, userId))
    .orderBy(desc(deviceKey.createdAt));
  return NextResponse.json({ keys: rows });
}

// Mint a new device key. The raw token is returned ONCE here and never again.
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  // Ensure the app_user row exists (agent uploads FK to it).
  const user = await currentUser();
  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    "";
  await resolveAppUser(db, { id: userId, email });

  let name = "My device";
  try {
    const body = await req.json();
    if (body && typeof body.name === "string" && body.name.trim()) {
      name = body.name.trim().slice(0, 80);
    }
  } catch {
    // no/invalid body -> default name
  }

  const { raw, hash } = generateDeviceKey();
  const [row] = await db
    .insert(deviceKey)
    .values({ userId, name, keyHash: hash })
    .returning({ id: deviceKey.id, name: deviceKey.name, createdAt: deviceKey.createdAt });

  // raw is shown once; store it nowhere.
  return NextResponse.json({ ...row, key: raw }, { status: 201 });
}

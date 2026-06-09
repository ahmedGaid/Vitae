import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { resolveAppUser } from "@/lib/user";
import { getLists, seedUser } from "@/lib/vocabulary-store";

// Return the signed-in user's controlled-value lists, seeding defaults (and the
// settings anchor row) on first access. Skills come from the skill table.
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  // Ensure the app_user row exists (user_vocabulary/user_setting FK to it).
  const user = await currentUser();
  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    "";
  await resolveAppUser(db, { id: userId, email });

  await seedUser(db, userId);
  const lists = await getLists(db, userId);
  return NextResponse.json(lists);
}

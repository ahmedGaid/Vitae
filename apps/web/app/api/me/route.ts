import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { resolveAppUser } from "@/lib/user";

// Authed: returns the caller's app_user row, auto-creating it on first call.
// (middleware already 401s unauthenticated /api/* calls; this is defense-in-depth.)
export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const user = await currentUser();
  const email =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    "";
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    user?.username ||
    null;

  const row = await resolveAppUser(db, { id: userId, email, displayName });
  return NextResponse.json(row);
}

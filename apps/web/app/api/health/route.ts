import { NextResponse } from "next/server";

// Public liveness check (no auth — see middleware isPublicRoute).
export function GET() {
  return NextResponse.json({ ok: true, service: "vitae-web" });
}

import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// Public to Clerk: landing, auth pages, health, and the agent ingest endpoint
// (/api/signals authenticates itself with a device key, not a Clerk session).
const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/health",
  "/api/signals",
  "/api/internal(.*)", // worker endpoints; authed by WORKER_SECRET, not Clerk
]);

const isApiRoute = createRouteMatcher(["/api/(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) return;

  const { userId } = await auth();
  if (!userId) {
    // API routes get a clean 401; pages redirect to sign-in.
    if (isApiRoute(req)) {
      return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    }
    return (await auth()).redirectToSignIn();
  }
});

export const config = {
  matcher: [
    // Skip Next internals and static files; always run on API routes.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Clerk's auto-proxy path (needed for keyless mode).
    "/__clerk/:path*",
    "/(api|trpc)(.*)",
  ],
};

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import {
  ClerkProvider,
  Show,
  SignInButton,
  UserButton,
} from "@clerk/nextjs";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Vitae",
  description: "Your career memory — captured, understood, searchable.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-zinc-50 dark:bg-black">
        <ClerkProvider>
          <header className="flex items-center justify-between border-b border-black/[.08] px-6 py-3 dark:border-white/[.145]">
            <Link href="/" className="font-semibold tracking-tight">
              Vitae
            </Link>
            <nav className="flex items-center gap-4 text-sm">
              <Show when="signed-in">
                <Link href="/chat" className="hover:underline">
                  Ask
                </Link>
                <Link href="/timeline" className="hover:underline">
                  Timeline
                </Link>
                <Link href="/review" className="hover:underline">
                  Review
                </Link>
                <Link href="/dashboard" className="hover:underline">
                  Dashboard
                </Link>
                <UserButton />
              </Show>
              <Show when="signed-out">
                <SignInButton mode="modal" />
              </Show>
            </nav>
          </header>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}

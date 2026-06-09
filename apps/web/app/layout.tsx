import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { NavBar } from "./components/NavBar";
import { ToastProvider } from "./components/ui/Toast";
import BaseWebProvider from "./components/BaseWebProvider";
import ClientErrorReporter from "./components/ClientErrorReporter";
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
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        {/* Set the .dark class before paint so the shell never flashes the wrong
            theme. Mirrors BaseWebProvider's resolution (saved pref, else system). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var p=localStorage.getItem('vitae-theme');var d=p==='dark'||((p===null||p==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();",
          }}
        />
        <ClerkProvider>
          <BaseWebProvider>
            <ToastProvider>
              <NavBar />
              <main className="flex flex-1 flex-col">{children}</main>
              <ClientErrorReporter />
            </ToastProvider>
          </BaseWebProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useStyletron } from "baseui";
import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { useTheme, type ThemePref } from "./BaseWebProvider";

const LINKS = [
  { href: "/timeline", label: "Timeline" },
  { href: "/graph", label: "Graph" },
  { href: "/evidence", label: "Evidence" },
  { href: "/review", label: "Review" },
  { href: "/chat", label: "Ask" },
  { href: "/cv", label: "CV" },
  { href: "/settings", label: "Settings" },
];

function Mark() {
  const [css, theme] = useStyletron();
  return (
    <span
      className={css({
        display: "grid",
        placeItems: "center",
        width: "24px",
        height: "24px",
        flexShrink: 0,
        borderRadius: "6px",
        backgroundColor: theme.colors.contentPrimary,
        color: theme.colors.backgroundPrimary,
      })}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
        <path d="M3 3.5h7M3 10.5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="3" cy="3.5" r="1.5" fill="currentColor" />
        <circle cx="3" cy="10.5" r="1.5" fill="currentColor" />
      </svg>
    </span>
  );
}

const ICONS: Record<ThemePref, React.ReactNode> = {
  light: (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="3.1" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  ),
  system: (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <rect x="2" y="3" width="12" height="8" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M6 14h4M8 11v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  ),
  dark: (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path d="M13.2 9.6A5.2 5.2 0 1 1 6.4 2.8a4.1 4.1 0 0 0 6.8 6.8z" fill="currentColor" />
    </svg>
  ),
};

function ThemeToggle() {
  const [css, theme] = useStyletron();
  const { pref, setPref } = useTheme();
  const opts: { k: ThemePref; label: string }[] = [
    { k: "light", label: "Light" },
    { k: "system", label: "System" },
    { k: "dark", label: "Dark" },
  ];
  return (
    <div
      role="group"
      aria-label="Theme"
      className={css({
        display: "flex",
        alignItems: "center",
        gap: "2px",
        padding: "2px",
        borderRadius: "8px",
        border: `1px solid ${theme.colors.borderOpaque}`,
      })}
    >
      {opts.map((o) => {
        const active = pref === o.k;
        return (
          <button
            key={o.k}
            type="button"
            title={o.label}
            aria-label={`${o.label} theme`}
            aria-pressed={active}
            onClick={() => setPref(o.k)}
            className={css({
              display: "grid",
              placeItems: "center",
              width: "32px",
              height: "30px",
              border: "none",
              borderRadius: "6px",
              cursor: "pointer",
              backgroundColor: active ? theme.colors.backgroundSecondary : "transparent",
              color: active ? theme.colors.contentPrimary : theme.colors.contentTertiary,
              outline: "none",
              ":hover": { color: theme.colors.contentPrimary },
              ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
              "@media (pointer: coarse)": { width: "44px", height: "40px" },
            })}
          >
            {ICONS[o.k]}
          </button>
        );
      })}
    </div>
  );
}

export function NavBar() {
  const [css, theme] = useStyletron();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const wordmark = css({
    display: "flex",
    alignItems: "center",
    gap: "9px",
    textDecoration: "none",
    color: theme.colors.contentPrimary,
    fontSize: "18px",
    fontWeight: 700,
    letterSpacing: "-0.02em",
  });

  const linkClass = (active: boolean) =>
    css({
      display: "block",
      borderRadius: "6px",
      padding: "6px 12px",
      whiteSpace: "nowrap",
      textDecoration: "none",
      ...theme.typography.LabelSmall,
      color: active ? theme.colors.contentPrimary : theme.colors.contentSecondary,
      backgroundColor: active ? theme.colors.backgroundSecondary : "transparent",
      outline: "none",
      ":hover": { backgroundColor: theme.colors.backgroundSecondary, color: theme.colors.contentPrimary },
      ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
    });

  const renderLinks = (onNavigate?: () => void) =>
    LINKS.map((l) => {
      const active = pathname === l.href || pathname.startsWith(l.href + "/");
      return (
        <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined} className={linkClass(active)} onClick={onNavigate}>
          {l.label}
        </Link>
      );
    });

  return (
    <header
      className={css({
        position: "sticky",
        top: 0,
        zIndex: 30,
        borderBottom: `1px solid ${theme.colors.borderOpaque}`,
        backgroundColor: theme.colors.backgroundPrimary,
      })}
    >
      <div
        className={css({
          margin: "0 auto",
          maxWidth: "1024px",
          height: "60px",
          padding: "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        })}
      >
        <>
          <Show when="signed-in">
            <Link href="/dashboard" className={wordmark}>
              <Mark />
              Vitae
            </Link>
          </Show>
          <Show when="signed-out">
            <Link href="/" className={wordmark}>
              <Mark />
              Vitae
            </Link>
          </Show>
        </>

        <div className={css({ display: "flex", alignItems: "center", gap: "10px" })}>
          <ThemeToggle />

          <Show when="signed-in">
            {/* Desktop nav */}
            <nav className={css({ display: "none", alignItems: "center", gap: "4px", [theme.mediaQuery.medium]: { display: "flex" } })}>
              {renderLinks()}
              <span className={css({ marginLeft: "8px", display: "flex", alignItems: "center" })}>
                <UserButton />
              </span>
            </nav>

            {/* Mobile: UserButton + menu toggle */}
            <div className={css({ display: "flex", alignItems: "center", gap: "8px", [theme.mediaQuery.medium]: { display: "none" } })}>
              <UserButton />
              <button
                type="button"
                aria-label="Menu"
                aria-expanded={open}
                onClick={() => setOpen((o) => !o)}
                className={css({
                  display: "grid",
                  placeItems: "center",
                  width: "40px",
                  height: "40px",
                  border: `1px solid ${theme.colors.borderOpaque}`,
                  borderRadius: "8px",
                  backgroundColor: "transparent",
                  cursor: "pointer",
                  color: theme.colors.contentPrimary,
                  outline: "none",
                  ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
                  "@media (pointer: coarse)": { width: "44px", height: "44px" },
                })}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                  <path d={open ? "M3 3l10 10M13 3L3 13" : "M2 4h12M2 8h12M2 12h12"} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </Show>
          <Show when="signed-out">
            <SignInButton mode="modal" />
          </Show>
        </div>
      </div>

      {/* Mobile dropdown panel */}
      <Show when="signed-in">
        {open && (
          <nav
            className={css({
              display: "flex",
              flexDirection: "column",
              gap: "2px",
              padding: "8px 16px 16px",
              borderTop: `1px solid ${theme.colors.borderOpaque}`,
              [theme.mediaQuery.medium]: { display: "none" },
            })}
          >
            {renderLinks(() => setOpen(false))}
          </nav>
        )}
      </Show>
    </header>
  );
}

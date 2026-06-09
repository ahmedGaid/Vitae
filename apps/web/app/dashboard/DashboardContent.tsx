"use client";

import Link from "next/link";
import { useStyletron } from "baseui";
import DeviceKeys from "./DeviceKeys";

const EXPLORE = [
  { href: "/projects/import", label: "Add a folder as a project", desc: "Turn a folder on this computer into a project" },
  { href: "/settings", label: "Connect a source", desc: "Import evidence from GitHub, cloud drives, and email" },
  { href: "/evidence", label: "Evidence", desc: "The receipts behind your career" },
  { href: "/graph", label: "Career graph", desc: "Your whole career as one connected map" },
  { href: "/hidden", label: "Hidden work", desc: "Work you forgot, found in your evidence" },
  { href: "/timeline", label: "Timeline", desc: "Browse your work in order" },
  { href: "/chat", label: "Ask your career", desc: "Q&A over your timeline" },
  { href: "/cv", label: "Build a CV", desc: "Evidence-backed, from your real work" },
  { href: "/dna", label: "Career DNA", desc: "Your professional archetype, from real work" },
  { href: "/opportunity", label: "Opportunity match", desc: "Score a job description against your evidence" },
  { href: "/replay", label: "Career replay", desc: "Your journey told as a story" },
  { href: "/settings", label: "Settings", desc: "Your categories, roles, skills, tags" },
];

function Stat({ value, label, href, attention }: { value: number; label: string; href?: string; attention?: boolean }) {
  const [css, theme] = useStyletron();
  const inner = (
    <>
      <div
        className={css({
          fontSize: "34px",
          lineHeight: 1,
          fontWeight: 800,
          letterSpacing: "-0.03em",
          fontVariantNumeric: "tabular-nums",
          color: attention ? theme.colors.contentPrimary : theme.colors.contentPrimary,
        })}
      >
        {value}
      </div>
      <div className={css({ marginTop: "8px", ...theme.typography.LabelSmall, color: theme.colors.contentSecondary })}>{label}</div>
    </>
  );
  const base = {
    flex: "1 1 0",
    minWidth: "120px",
    padding: "20px",
    borderRadius: "14px",
    border: `1px solid ${theme.colors.borderOpaque}`,
    backgroundColor: theme.colors.backgroundPrimary,
  } as const;
  if (href) {
    return (
      <Link
        href={href}
        className={css({
          ...base,
          display: "block",
          textDecoration: "none",
          transitionProperty: "border-color, transform",
          transitionDuration: "0.15s",
          transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
          borderColor: attention ? theme.colors.contentPrimary : theme.colors.borderOpaque,
          ":hover": { borderColor: theme.colors.contentPrimary, transform: "translateY(-1px)" },
        })}
      >
        {inner}
      </Link>
    );
  }
  return <div className={css(base)}>{inner}</div>;
}

export default function DashboardContent({
  pending,
  projects,
  events,
}: {
  pending: number;
  projects: number;
  events: number;
}) {
  const [css, theme] = useStyletron();

  const card = (extra?: Record<string, string>) =>
    css({
      backgroundColor: theme.colors.backgroundPrimary,
      border: `1px solid ${theme.colors.borderOpaque}`,
      borderRadius: "14px",
      padding: "20px",
      ...extra,
    });

  const sectionLabel = css({
    margin: "0 0 12px",
    ...theme.typography.LabelXSmall,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: theme.colors.contentTertiary,
  });

  return (
    <>
      {/* Metrics — confident, scannable */}
      <div className={css({ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "28px" })}>
        <Stat value={projects} label="Projects" href="/timeline" />
        <Stat value={events} label="Timeline events" href="/timeline" />
        <Stat value={pending} label="Awaiting review" href={pending > 0 ? "/review" : undefined} attention={pending > 0} />
      </div>

      {/* Primary action — what to do next */}
      <div className={css({ marginTop: "28px" })}>
        {pending > 0 ? (
          <div
            className={css({
              borderRadius: "16px",
              padding: "24px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "20px",
              backgroundColor: theme.colors.contentPrimary,
              color: theme.colors.backgroundPrimary,
            })}
          >
            <div className={css({ minWidth: 0 })}>
              <div className={css({ ...theme.typography.HeadingXSmall, color: theme.colors.backgroundPrimary })}>
                {pending} suggestion{pending === 1 ? "" : "s"} ready to review
              </div>
              <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.backgroundPrimary, opacity: 0.72, marginTop: "6px", maxWidth: "52ch" })}>
                Confirm what&apos;s real to add it to your timeline. You approve; Vitae proposes.
              </div>
            </div>
            <Link
              href="/review"
              className={css({
                flexShrink: 0,
                display: "inline-flex",
                alignItems: "center",
                height: "44px",
                padding: "0 20px",
                borderRadius: "10px",
                textDecoration: "none",
                backgroundColor: theme.colors.backgroundPrimary,
                color: theme.colors.contentPrimary,
                ...theme.typography.LabelMedium,
                transitionProperty: "transform",
                transitionDuration: "0.15s",
                transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
                ":hover": { transform: "translateY(-1px)" },
              })}
            >
              Review suggestions →
            </Link>
          </div>
        ) : (
          <div className={card({ padding: "24px" })}>
            <div className={css({ ...theme.typography.HeadingXSmall })}>Nothing to review right now</div>
            <div className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, marginTop: "6px", maxWidth: "52ch" })}>
              Generate a device key below and run the desktop agent on a folder or repo.
              Vitae captures derived signals (never your raw files), turns them into project
              suggestions, and they&apos;ll show up here for your approval.
            </div>
          </div>
        )}
      </div>

      <div className={css({ marginTop: "32px", display: "grid", gridTemplateColumns: "1fr", gap: "16px 24px", alignItems: "start", [theme.mediaQuery.large]: { gridTemplateColumns: "1fr 1fr" } })}>
        <div>
          <h2 className={sectionLabel}>Explore</h2>
          <div className={card({ padding: "0", overflow: "hidden" })}>
            <ul className={css({ margin: 0, padding: 0, listStyle: "none" })}>
              {EXPLORE.map((e, i) => (
                <li key={e.href}>
                  <Link
                    href={e.href}
                    className={css({
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "16px",
                      padding: "15px 20px",
                      textDecoration: "none",
                      color: theme.colors.contentPrimary,
                      borderTop: i === 0 ? "none" : `1px solid ${theme.colors.borderOpaque}`,
                      transitionProperty: "background-color",
                      transitionDuration: "0.12s",
                      ":hover": { backgroundColor: theme.colors.backgroundSecondary },
                    })}
                  >
                    <span>
                      <span className={css({ ...theme.typography.LabelMedium })}>{e.label}</span>
                      <span className={css({ display: "block", marginTop: "3px", ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary })}>{e.desc}</span>
                    </span>
                    <span aria-hidden className={css({ color: theme.colors.contentTertiary, fontSize: "16px" })}>→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div>
          <h2 className={sectionLabel}>Desktop agent</h2>
          <DeviceKeys />
        </div>
      </div>
    </>
  );
}

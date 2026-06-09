"use client";

import { useStyletron } from "baseui";

/** Base Web themed field label (matches the LabelXSmall / secondary-content look). */
export function FieldLabel({ children }: { children: React.ReactNode }) {
  const [css, theme] = useStyletron();
  return (
    <div
      className={css({
        ...theme.typography.LabelXSmall,
        color: theme.colors.contentSecondary,
        marginBottom: theme.sizing.scale100,
      })}
    >
      {children}
    </div>
  );
}

/** Small secondary caption under a field. */
export function Caption({ children }: { children: React.ReactNode }) {
  const [css, theme] = useStyletron();
  return (
    <div
      className={css({
        ...theme.typography.LabelXSmall,
        color: theme.colors.contentTertiary,
        marginTop: theme.sizing.scale100,
      })}
    >
      {children}
    </div>
  );
}

/** A simple Styletron-styled flex row used for chip/button clusters. */
export function Cluster({
  children,
  marginTop,
}: {
  children: React.ReactNode;
  marginTop?: string;
}) {
  const [css, theme] = useStyletron();
  return (
    <div
      className={css({
        display: "flex",
        flexWrap: "wrap",
        gap: theme.sizing.scale200,
        alignItems: "center",
        marginTop: marginTop ?? "0",
      })}
    >
      {children}
    </div>
  );
}

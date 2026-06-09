"use client";

import { useStyletron } from "baseui";
import { Tag } from "baseui/tag";
import { CONFIDENCE_LABEL, type SkillConfidence } from "@/lib/confidence";

const TAG_KIND = { high: "positive", medium: "warning", low: "neutral" } as const;

/**
 * Visual confidence indicator for a skill: a saturating fill bar plus a level
 * tag. The fill color tracks the level (never color alone — the tag carries the
 * label too, for accessibility). `reason` is the traceable backing string.
 */
export function ConfidenceBar({
  confidence,
  showLabel = true,
}: {
  confidence: SkillConfidence;
  showLabel?: boolean;
}) {
  const [css, theme] = useStyletron();
  const pct = Math.round(confidence.score * 100);
  const fill =
    confidence.level === "high"
      ? theme.colors.contentPositive
      : confidence.level === "medium"
        ? theme.colors.contentWarning
        : theme.colors.contentTertiary;

  return (
    <div className={css({ display: "flex", alignItems: "center", gap: "10px" })}>
      <div
        role="meter"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Confidence ${CONFIDENCE_LABEL[confidence.level]}, ${pct}%`}
        title={confidence.reason}
        className={css({
          position: "relative",
          flex: "1 1 auto",
          minWidth: "64px",
          maxWidth: "160px",
          height: "6px",
          borderRadius: "3px",
          backgroundColor: theme.colors.backgroundTertiary,
          overflow: "hidden",
        })}
      >
        <span
          className={css({
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: `${pct}%`,
            backgroundColor: fill,
            borderRadius: "3px",
          })}
        />
      </div>
      {showLabel && (
        <Tag closeable={false} kind={TAG_KIND[confidence.level]} overrides={{ Root: { style: { marginTop: 0, marginBottom: 0 } } }}>
          {CONFIDENCE_LABEL[confidence.level]}
        </Tag>
      )}
    </div>
  );
}

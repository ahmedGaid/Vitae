"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import Link from "next/link";
import { useStyletron } from "baseui";

type Variant = "default" | "success" | "danger";

type ToastInput = {
  message: string;
  variant?: Variant;
  /** Optional inline action (e.g. Undo). Dismisses the toast when clicked. */
  action?: { label: string; onClick: () => void };
  /** Optional link rendered as a trailing affordance. */
  href?: { label: string; to: string };
  /** ms before auto-dismiss. Default 4500. */
  duration?: number;
};

type ToastItem = ToastInput & { id: number };

const ToastCtx = createContext<(t: ToastInput) => void>(() => {});

/** Fire a toast from any client component: const toast = useToast(). */
export function useToast() {
  return useContext(ToastCtx);
}

function ToastCard({ t, onDismiss }: { t: ToastItem; onDismiss: () => void }) {
  const [css, theme] = useStyletron();
  const accent =
    t.variant === "success" ? theme.colors.positive : t.variant === "danger" ? theme.colors.negative : theme.colors.borderOpaque;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`animate-toast-in ${css({
        pointerEvents: "auto",
        display: "flex",
        alignItems: "center",
        gap: "12px",
        width: "100%",
        maxWidth: "24rem",
        padding: "12px 16px",
        borderRadius: "10px",
        border: `1px solid ${t.variant && t.variant !== "default" ? accent : theme.colors.borderOpaque}`,
        backgroundColor: theme.colors.backgroundPrimary,
        boxShadow: theme.lighting.shadow600,
      })}`}
    >
      {t.variant === "success" && (
        <span className={css({ width: "8px", height: "8px", flexShrink: 0, borderRadius: "50%", backgroundColor: theme.colors.positive })} aria-hidden />
      )}
      <span className={css({ minWidth: 0, flex: 1, ...theme.typography.ParagraphSmall, color: theme.colors.contentPrimary })}>{t.message}</span>
      {t.href && (
        <Link
          href={t.href.to}
          onClick={onDismiss}
          className={css({ flexShrink: 0, ...theme.typography.LabelSmall, color: theme.colors.contentPrimary, textDecoration: "underline" })}
        >
          {t.href.label}
        </Link>
      )}
      {t.action && (
        <button
          type="button"
          onClick={() => {
            t.action!.onClick();
            onDismiss();
          }}
          className={css({
            flexShrink: 0,
            border: "none",
            background: "none",
            cursor: "pointer",
            padding: "4px 8px",
            borderRadius: "6px",
            ...theme.typography.LabelSmall,
            color: theme.colors.contentPrimary,
            outline: "none",
            ":hover": { backgroundColor: theme.colors.backgroundSecondary },
            ":focus-visible": { outline: `2px solid ${theme.colors.borderSelected}`, outlineOffset: "2px" },
          })}
        >
          {t.action.label}
        </button>
      )}
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [css] = useStyletron();
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((xs) => xs.filter((x) => x.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = ++seq.current;
      setItems((xs) => [...xs, { ...input, id }]);
      window.setTimeout(() => dismiss(id), input.duration ?? 4500);
    },
    [dismiss],
  );

  return (
    <ToastCtx.Provider value={toast}>
      {children}
      {/* z-index above the sticky nav; toasts portal-free but fixed-positioned. */}
      <div
        role="region"
        aria-label="Notifications"
        className={css({
          pointerEvents: "none",
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 100,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "8px",
          padding: "16px",
        })}
      >
        {items.map((t) => (
          <ToastCard key={t.id} t={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

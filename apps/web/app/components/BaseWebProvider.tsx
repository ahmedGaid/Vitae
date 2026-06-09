"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { useServerInsertedHTML } from "next/navigation";
import { Provider as StyletronProvider } from "styletron-react";
import { Client, Server } from "styletron-engine-atomic";
import { BaseProvider, createDarkTheme, createLightTheme } from "baseui";

const isServer = typeof window === "undefined";
const DARK_QUERY = "(prefers-color-scheme: dark)";
export const THEME_STORAGE_KEY = "vitae-theme";

// Unify Base Web typography with the app's Geist font (loaded via next/font).
const FONT = "var(--font-geist-sans), system-ui, -apple-system, sans-serif";

// Uber-style type: heavier, tighter headings; confident labels. Partial entries
// deep-merge into Base Web's defaults (font-size / line-height preserved).
const HEADINGS = {
  DisplayLarge: { fontWeight: 800, letterSpacing: "-0.03em" },
  DisplayMedium: { fontWeight: 800, letterSpacing: "-0.03em" },
  DisplaySmall: { fontWeight: 800, letterSpacing: "-0.025em" },
  DisplayXSmall: { fontWeight: 700, letterSpacing: "-0.02em" },
  HeadingXXLarge: { fontWeight: 700, letterSpacing: "-0.025em" },
  HeadingXLarge: { fontWeight: 700, letterSpacing: "-0.022em" },
  HeadingLarge: { fontWeight: 700, letterSpacing: "-0.02em" },
  HeadingMedium: { fontWeight: 700, letterSpacing: "-0.018em" },
  HeadingSmall: { fontWeight: 600, letterSpacing: "-0.012em" },
  HeadingXSmall: { fontWeight: 600, letterSpacing: "-0.01em" },
  LabelLarge: { fontWeight: 600 },
  LabelMedium: { fontWeight: 600 },
  LabelSmall: { fontWeight: 600 },
} as const;

// This Base Web version's create*Theme only takes primitives, so we merge the
// brand colors + heading weights into the returned theme ourselves.
type AnyTheme = ReturnType<typeof createLightTheme>;
function withBrand(base: AnyTheme, colorOverrides: Record<string, string>): AnyTheme {
  const typography: Record<string, unknown> = { ...(base.typography as Record<string, unknown>) };
  for (const [k, v] of Object.entries(HEADINGS)) {
    typography[k] = { ...(typography[k] as object), ...v };
  }
  return {
    ...base,
    colors: { ...base.colors, ...colorOverrides },
    typography: typography as AnyTheme["typography"],
  };
}

// The Uber button signature: solid near-black on light, solid white on dark.
// Selected/focus borders go monochrome too (Base Web defaults to Uber-blue).
const lightTheme = withBrand(createLightTheme({ primaryFontFamily: FONT }), {
  buttonPrimaryFill: "#0a0a0a",
  buttonPrimaryText: "#ffffff",
  buttonPrimaryHover: "#2b2b2e",
  buttonPrimaryActive: "#000000",
  borderSelected: "#0a0a0a",
});
const darkTheme = withBrand(createDarkTheme({ primaryFontFamily: FONT }), {
  buttonPrimaryFill: "#fafafa",
  buttonPrimaryText: "#0a0a0a",
  buttonPrimaryHover: "#e4e4e7",
  buttonPrimaryActive: "#ffffff",
  borderSelected: "#fafafa",
});

export type ThemePref = "light" | "dark" | "system";

// --- Theme as an external store (SSR-safe, no setState-in-effect) -----------
type Snap = { pref: ThemePref; dark: boolean };
const SERVER_SNAP: Snap = { pref: "system", dark: false };
let cache: Snap = SERVER_SNAP;
const listeners = new Set<() => void>();

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {}
  return "system";
}

function getSnapshot(): Snap {
  const pref = readPref();
  const dark = pref === "system" ? window.matchMedia(DARK_QUERY).matches : pref === "dark";
  if (pref !== cache.pref || dark !== cache.dark) cache = { pref, dark }; // stable ref when unchanged
  return cache;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  const mq = window.matchMedia(DARK_QUERY);
  mq.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", cb);
  };
}

/** Set the theme preference; persists and notifies subscribers. */
export function setThemePref(p: ThemePref) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, p);
  } catch {}
  listeners.forEach((l) => l());
}

const ThemeCtx = createContext<{ pref: ThemePref; dark: boolean; setPref: (p: ThemePref) => void }>({
  pref: "system",
  dark: false,
  setPref: setThemePref,
});

export function useTheme() {
  return useContext(ThemeCtx);
}

export default function BaseWebProvider({ children }: { children: React.ReactNode }) {
  const [engine] = useState<Client | Server>(() =>
    isServer
      ? new Server()
      : new Client({
          hydrate: document.getElementsByClassName(
            "_styletron_hydrate_",
          ) as HTMLCollectionOf<HTMLStyleElement>,
        }),
  );

  useServerInsertedHTML(() => {
    if (!(engine instanceof Server)) return null;
    const sheets = engine.getStylesheets();
    if (!sheets.length) return null;
    return (
      <>
        {sheets.map((sheet, i) => (
          <style
            key={i}
            className="_styletron_hydrate_"
            dangerouslySetInnerHTML={{ __html: sheet.css }}
            media={sheet.attrs.media}
            data-hydrate={sheet.attrs["data-hydrate"]}
          />
        ))}
      </>
    );
  });

  const { pref, dark } = useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAP);

  // Mirror the resolved scheme onto <html> so the Tailwind shell tokens (.dark)
  // track the Base Web theme. (DOM side-effect, not setState.)
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  return (
    <StyletronProvider value={engine}>
      <ThemeCtx.Provider value={{ pref, dark, setPref: setThemePref }}>
        <BaseProvider theme={dark ? darkTheme : lightTheme}>{children}</BaseProvider>
      </ThemeCtx.Provider>
    </StyletronProvider>
  );
}

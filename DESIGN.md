# Design

Visual system for Vitae. Register: **product** (design serves the task). The UI is
built on **Base Web** (Uber's `baseui`) — the Uber product aesthetic: neutral,
functional, lots of whitespace, near-black primary, restraint. Theme + Styletron
setup live in `apps/web/app/components/BaseWebProvider.tsx`; shared Base Web pieces
in `apps/web/app/components/bw/`.

## Stack

- **Components:** `baseui` (Button, Input, Textarea, Select, Checkbox, Tag, Skeleton, …).
- **Styling engine:** Styletron (atomic CSS-in-JS). Custom layout/surfaces use the
  `useStyletron()` hook (`const [css, theme] = useStyletron()`), never ad-hoc Tailwind.
- **SSR:** `BaseWebProvider` creates a Styletron `Server`/`Client` engine and flushes
  styles via `useServerInsertedHTML` (App Router). Theme follows the system color
  scheme through `useSyncExternalStore` (no setState-in-effect).
- **Font:** Geist (loaded via `next/font` in layout). The Base Web theme is built with
  `createLightTheme`/`createDarkTheme({ primaryFontFamily: "var(--font-geist-sans)…" })`
  so all typography is Geist.
- **Residual Tailwind:** only the page shell (`components/ui/Page` → `Container` /
  `PageHeader`, pure layout: max-width + padding + heading) and `globals.css` (Tailwind
  preflight reset, the Geist body font, and the `animate-toast-in` / `animate-dot-pulse`
  keyframes). No Tailwind-*styled* component remains: the global `Toast`
  (`components/ui/Toast`) is now themed via `useStyletron` + `theme.colors`/`theme.lighting`,
  so it adapts to light/dark like every other Base Web surface.

## Theme

Light + dark via an in-app **Light / Dark / System** toggle (in the nav, persisted to
`localStorage` as `vitae-theme`; "System" follows the OS and is the default).
`BaseWebProvider` resolves the preference through `useSyncExternalStore` and (a) selects
the baseui theme and (b) toggles a `.dark` class on `<html>` that drives the shell's
CSS-var tokens (`globals.css`). A small inline script in `layout.tsx` sets `.dark` before
paint to avoid a flash. Base Web `LightTheme`/`DarkTheme` primitives (neutral grays,
near-black `contentPrimary`, semantic `positive`/`warning`/`negative`/`accent`). Color
strategy: **Restrained** — accent reserved for selection/state, not decoration. Two
surfaces: `backgroundPrimary` (cards/content) over the page canvas; `backgroundSecondary`
for hover/fills.

## Color (theme tokens)

Use `theme.colors.*`: `contentPrimary` / `contentSecondary` / `contentTertiary` (text
ramp), `backgroundPrimary` / `backgroundSecondary`, `borderOpaque` / `borderSelected`,
`positive` / `warning` / `negative` / `accent`. Never hardcode hex; read from theme.

## Typography

One family (Geist) via `theme.typography.*`: `HeadingXLarge/Medium/XSmall`,
`LabelLarge/Medium/Small/XSmall`, `ParagraphLarge/Medium/Small`. Fixed scale (product
register), hierarchy by weight + the content-color ramp. `textWrap: balance` on
headings, `pretty` on prose. When overriding a property the typography preset already
sets (fontFamily, lineHeight), put the override **after** the spread or Styletron/TS
flags a duplicate key.

## Components

- **Controlled selects:** `components/bw/ControlledSelectBW` (single: category, role)
  and `ControlledMultiSelectBW` (multi: skills, tags) — baseui `Select` + `Tag`, with
  the add-to-settings / use-once prompt. `components/bw/FieldLabel` for labels/captions.
- **Buttons:** baseui `Button` (`kind` primary/secondary/tertiary, `size`
  compact/mini, `isLoading`). Link-as-button = a `next/link` styled with `useStyletron`
  (never nest `<button>` in `<a>`).
- **Tags:** baseui `Tag` (`kind` neutral/accent/positive/warning/negative,
  `closeable`, `onActionClick`). No `variant` prop in v16.
- **Loading:** baseui `Skeleton` (rows/height/width), never center spinners.
- Every interactive control ships default/hover/focus/disabled from baseui; async
  surfaces add loading + inline error + a global toast.

## Layout

Top bar (`NavBar`, sticky, responsive: links collapse to a menu below
`theme.mediaQuery.medium`) + centered `Container`. Responsive grids via
`theme.mediaQuery.medium/large` inside `useStyletron`. Server pages (Dashboard,
Project detail) fetch data then render a client `*Content`/`*View` component, because
baseui needs a client boundary.

## Motion

Base Web transitions (150–250ms) for control states. The chat typing indicator uses a
custom `animate-dot-pulse` (in `globals.css`) with a `prefers-reduced-motion` fallback;
toasts use `animate-toast-in` (ease-out-quint). No page-load choreography.

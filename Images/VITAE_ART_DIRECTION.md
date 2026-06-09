# Vitae — Illustration Art Direction

A signature illustration style for Vitae: the warmth and depth of Uber's illustration
library, with a metaphor that's ours. Use this to keep every image (AI-generated or
hand-built SVG) unmistakably Vitae.

## The style in one line

**Golden-hour reconstruction** — a single figure moves toward a glowing horizon along
a path built from their own scattered work (documents, cards, light-fragments)
assembling into clarity. Optimistic, warm, calm, quietly precise.

## Palette (warm/cool contrast — the Uber move)

Cool sky resolving into a warm horizon and amber ground. One scene always holds both.

| Role | Hex | Use |
|---|---|---|
| Sky top (cool) | `#6FA6BF` | upper sky |
| Sky mid | `#BCD6D2` | haze band |
| Horizon glow | `#F7E3B8` → `#FBEECB` | warm light near horizon |
| Sun core | `#FFE6A6` / glow `#F6B25A` | the light being walked toward |
| Ground | `#F0CF95` → `#E3B46F` | warm foreground plane |
| Hills (sage) | `#7FAE94` / far hazy `#9FC3BF` | depth layers |
| Ink (figures, contrast) | `#2B2D44` → `#3A4D6B` | the protagonist, deep accents |
| Paper (fragments/cards) | `#FFFDF8` → `#FDECCF` | the document motif |
| Rim light | `#E7A85A` | golden edge light on the figure |

Keep it warm and luminous. This is the one place Vitae leaves its near-black Base Web
neutrals: illustration carries the warmth; the UI stays restrained.

## Light & mood

- **Golden hour, always.** Strong low directional light, long soft shadows, a glow/haze
  on the horizon. The light is the emotional subject (hope, clarity, arrival).
- Soft, not flat: use gradients and gentle ambient occlusion, not sticker-flat fills.
- Calm and unhurried. No drama, no clutter. Generous sky / negative space.

## The protagonist

- **One recurring figure**, simplified face, confident relaxed posture, usually seen
  from behind or 3/4 looking toward the horizon or path (the viewer joins them).
- Offer a small diverse set (skin tone, hair, build) for variety across screens; keep
  proportions and rendering identical so they're clearly the same world.
- Golden rim light on the figure's edge facing the sun. Never a stock "person at a desk."

## Signature motif (this is what makes it Vitae, not Uber)

Scattered **work-fragments** — document cards, file tiles, faint light-motes — that
**flow and assemble**: into the path the figure walks, into a structure on the horizon,
into a timeline ribbon. Cards are warm paper with two faint text lines. They shrink and
align toward the light = "your scattered work becoming a clear story."

## Composition

- Low horizon (~60–65% down), big luminous sky.
- A leading curve (path / ribbon of fragments) from the lower foreground toward the sun.
- Depth via 2–3 hazy hill layers, atmospheric perspective (lighter toward horizon).
- Subtle film grain over everything (≈4–6% opacity) so it's not sterile.
- Rounded, smooth, geometric forms. No hard outlines on landscape; thin warm lines only
  on the document fragments.

## Where each illustration goes

| Surface | Scene |
|---|---|
| Landing hero | Figure at the start of the document-path, horizon ahead. "Your career, reconstructed." |
| Onboarding · Capture | Fragments lifting from a laptop/folder into the air, beginning to drift. |
| Onboarding · Understand | Drifting fragments aligning into a glowing labeled structure. |
| Onboarding · Grow/Own | Figure standing at a built vista, path complete behind them. |
| Empty Review queue | A few fragments gathered at the path's start, not yet assembled. |
| Empty Timeline | An unwalked path of faint fragments fading to the horizon. |
| Ask / Chat empty | Figure at a calm overlook; fragments form a constellation-like map of done work. |
| 404 | Figure at a fork where the path dissolves into loose fragments. |

## Do / Don't

- **Do** keep warm/cool contrast in every frame; keep the figure consistent; let light lead.
- **Do** use the document-fragment motif somewhere in every scene.
- **Don't** do isometric desks, flat little people at laptops, generic dashboards-floating,
  or the cream-everything wellness look. No hard black outlines. No text baked into the art.

---

# AI prompt kit (DALL·E / ChatGPT / Midjourney)

Generate consistent images by pasting the **base style block** + one **scene** below.
Tips: generate at 3:2 (hero/marketing) or 1:1 (empty states); ask for "no text, no
words"; reuse the same figure description + (in Midjourney) a fixed `--seed` and
`--sref` from your first good image to lock the style.

**BASE STYLE BLOCK (always include):**
> Flat-but-painterly vector illustration, golden-hour lighting, warm/cool palette: cool
> teal-blue sky resolving to a warm cream horizon with a soft glowing sun, amber ground,
> sage-green hazy hills. Soft gradients and gentle shadows, calm and optimistic, generous
> sky, low horizon, subtle film grain. A recurring simplified figure (relaxed, confident,
> seen from behind/three-quarter, golden rim light) looking toward the horizon. Signature
> motif: scattered warm-paper document cards and light fragments that assemble into a path
> and structures. Clean, modern, premium, no text, no words, no logos, no UI.

**SCENES (append one):**

- **Hero:** "...The figure stands at the start of a path made of drifting document cards
  that recede and align toward the glowing sun on the horizon. Hopeful, spacious. 3:2."
- **Onboarding · Capture:** "...Close-ish on the figure beside an open laptop/folder; paper
  document fragments lift off and begin drifting upward into the warm air. 1:1."
- **Onboarding · Understand:** "...Drifting document fragments align and lock into a softly
  glowing labeled structure ahead of the figure. Sense of order emerging. 1:1."
- **Onboarding · Grow:** "...The figure stands at a high overlook at golden hour, a complete
  path of assembled fragments behind them, open vista ahead. Quiet pride. 3:2."
- **Empty Review queue:** "...A small cluster of warm document cards gathered at the start of
  a faint path, not yet assembled, soft morning light, lots of calm space. 1:1."
- **Empty Timeline:** "...An unwalked path of faint, translucent document fragments fading
  toward a distant glowing horizon; no figure; serene. 1:1."
- **404 / lost:** "...The figure pauses where the path dissolves into loose drifting
  fragments; gentle, not alarming; warm light. 3:2."

## In-app SVG version

For empty states, a lightweight hand-built SVG of this scene (sky gradient + sun glow +
hazy hills + amber ground + a receding path of document cards + simple figure + grain)
matches the direction, stays tiny, and can recolor with the theme. A working sample was
prototyped (`vitae-hero` SVG). Use AI-generated raster for hero/marketing; SVG for states.

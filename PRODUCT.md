# Product

## Register

product

## Users

The job-hopping technical / ERP consultant (the founder is the first user — an
Oracle/ERP professional). They have years of work scattered across folders,
repos, and documents on their own machine, and no reliable record of what they
actually did, when, and with which skills. Context of use: at a desk, on their
own device, reviewing machine-made guesses about their own career. They are
technical and detail-oriented; they trust filesystem/git facts over prose, and
they are privacy-sensitive (client work under NDA — raw files must never leave
the device).

The core job: **reconstruct and trust a record of my career without typing it
all in by hand.** Sub-jobs per screen: review/approve what the machine inferred
(the trust moment), browse the resulting timeline, ask questions of it, and keep
the controlled vocabularies (categories, roles, skills, tags) tidy.

## Product Purpose

Vitae is a **Career Operating System and Professional Memory Platform** — the
single source of truth for a person's professional life. Core promise: *"Give
Vitae access to your work and it reconstructs your professional story
automatically."* It is **not** a resume builder, portfolio site, job board, or
note tool; it is the operating system for a knowledge worker's career.

The problem it solves: professionals leave evidence everywhere (local files, git
repos, emails, decks, spreadsheets, PDFs, cloud drives, notes) and over time
projects are forgotten, achievements lost, skills underrepresented, CVs stale.
People remember a fraction of what they actually accomplished. Vitae
automatically **discovers, reconstructs, organizes, and explains** that history.

**The primary object is evidence, not the project.** Git commits, emails, decks,
documents, spreadsheets, tickets, PDFs, screenshots — evidence powers every
other feature. Projects, skills, timelines, and achievements are all derived
from, and traceable back to, evidence.

It is **capture-first, not manual CRUD** — the wedge is pointing at folders/repos
and watching 1–2 years of work reconstruct itself, not another form to fill.
Privacy is foundational: raw file bodies never leave the device; only derived
signals are sent for cloud AI.

### Architecture (canonical)

- **Desktop application** — the bridge to the user's real work. Scans local
  folders, reads/opens local documents, analyzes repositories, builds project
  evidence. Runs locally so it can reach the user's disk (a cloud server can't).
- **Web application** — access from anywhere. Stores metadata and graph
  information, hosts uploaded files, enables AI search and exploration,
  synchronizes career knowledge across devices.

### Feature map (north star → current build status)

| Pillar | Status |
|---|---|
| Local project discovery (point at folders) | built (folder import + agent backfill) |
| Project reconstruction (auto, from evidence) | built (worker clustering + suggestions) |
| Evidence engine (evidence = primary object) | partial (`project.evidence` jsonb; not yet first-class) |
| Skill inference engine + **confidence scores** | partial (skills inferred; **no confidence scores yet**) |
| Project Evidence Graph (files↔skills↔people↔company…) | partial (relational tables exist; no graph view) |
| Open real files in native app | built |
| Ask My Career (AI assistant) | built (`/chat`; written answers need LLM key) |
| Evidence-Based CV / Opportunity Matching | built (CV) / **planned** (matching) |
| Timeline Explorer (primary navigation) | partial (`/timeline` basic; needs full filters) |
| Cloud connectors (Drive/OneDrive/Dropbox/GitHub/Notion) | **planned** |
| Email intelligence (Gmail/Outlook) | **planned** |
| Career DNA / Hidden Work Detector / Career Replay | **planned** (LLM-dependent) |

## North star (the mission, sharpened)

> **Upload your work. Vitae rebuilds your story.**

Vitae is a **Professional Memory Reconstruction System**. The mission: *reconstruct a
person's professional story from the digital traces of their actual work* (code, git,
commits, documents, decks, spreadsheets, designs, notes, tickets, project folders,
certs; emails + cloud later). The user should **never** have to remember, organize,
classify, or rewrite their history — Vitae **discovers it, reconstructs it, explains
it**. It behaves like an archaeologist / detective / historian: it discovers, connects,
explains, reconstructs.

**Vitae is NOT** a CV builder, portfolio builder, LinkedIn alternative, AI chat app,
document manager, or project-management tool. Those are **outputs / views** on top of
the reconstruction engine — never the product itself. The reconstruction engine IS the
product.

**The WeTransfer principle:** remove friction from a painful task. Users don't want to
remember old projects, write CV bullets, identify skills, or reconstruct timelines — they
want one thing: *"Show me what I've done."* Every feature must reduce effort toward that.

**The reconstruction mindset** (applies to every design choice):
- Bad: "How can the user *create* a project?" → Good: "How can Vitae *discover* it?"
- Bad: "How can the user *add* a skill?" → Good: "How can Vitae *infer* it?"
- Bad: "How can the user *build* a timeline?" → Good: "How can Vitae *reconstruct* it?"
- Vitae presents **findings, not forms.** The user **edits** the reconstruction; they
  don't create it from scratch. Manual create/edit exists only as a correction path.

**First-session goal:** create surprise — "I forgot I worked on that," "I didn't realize
I'd done so much," "I never noticed this pattern." Reveal forgotten value.

**Feature-evaluation framework** — for every feature, ask:
1. Does it help reconstruct professional memory?
2. Does it reduce manual work?
3. Could the same outcome be achieved automatically from evidence?
4. Does it make the user tell Vitae something already present in their files? (red flag)

**Final rule:** when choosing between (1) adding another feature and (2) improving
Vitae's ability to discover / reconstruct / connect / explain real work — **always
choose (2).**

### The core pipeline + assets

- **Evidence → Understanding → Story** (not Manual Input → Resume → Profile). Evidence is
  the atomic unit; projects, skills, achievements, certs, narratives are all *derived*
  from it.
- **The Evidence Graph is the core asset, not a feature.** Every artifact, project, skill,
  achievement, company, technology, and milestone is a node in one connected, *global*
  knowledge graph spanning the user's whole body of work. It's the foundation that
  enables exploration, skill discovery, contextual search, opportunity matching,
  storytelling, and AI career intelligence. (Note: the current per-project radial graph
  is a narrow slice of this — the destination is the cross-entity graph.)
- **Timeline is the primary interface.** People remember their careers through time ("I
  worked on that in 2024"), not by folder. Time is the natural way to navigate the
  reconstruction.
- **Ask My Career** is the conversational layer over the graph — answering from evidence,
  context, and discovered relationships across the entire body of work.

## Strategic direction (sequencing the north star)

The vision above is the long-term destination; we build toward it in order, not
all at once. See `STRATEGY.md`. The current wedge is **"Ask My Career"** (the
`/chat` front door, built) + **Evidence-Based CV** (claims backed by visible
evidence — built). **Opportunity Matching, cloud/email connectors, Career DNA,
Hidden Work Detector, and Career Replay are all on the roadmap** (the canonical
vision includes them) — sequenced after the local capture→reconstruct→trust loop
is solid, because that loop is the moat (compounding evidence + local-first
privacy) and answers the cold-start risk. The earlier "Opportunity Radar is out
of scope" call is **superseded** by the canonical vision: it returns as
Opportunity Matching, downstream.

## Brand Personality

Trustworthy, precise, calm, quietly expert. Three words: **trustworthy,
precise, unobtrusive.** The interface is an instrument the user reasons with, not
a brand that performs. It should feel like a tool a careful professional already
trusts (Linear/Vercel/Notion calm), reinforcing confidence in machine-made
inferences through clarity: clear provenance, clear states, nothing overstated.
Voice is plain and specific — it says what a thing is and what an action will do.

## Anti-references

- Not a flashy marketing-SaaS landing aesthetic: no gradient-text hero metrics,
  no decorative glassmorphism, no "supercharge your career" copy.
- Not the warm cream/sand "editorial AI-SaaS" look that's become the default.
- Not a LinkedIn/CV-builder template with stock avatars and progress-bar skills.
- Not a noisy data-tool wall of chrome; density only where the task needs it.
- No invented affordances for standard tasks (custom scrollbars, weird controls).

## Design Principles

1. **Trust through provenance.** Every machine-made claim shows where it came
   from (signal counts, evidence, AI vs manual). The user approves; the machine
   proposes. Never hide the seam.
2. **The tool disappears into the task.** Earned familiarity over novelty.
   Standard affordances, consistent component vocabulary screen to screen.
3. **State is always legible.** Loading, empty, error, success are designed, not
   afterthoughts. Empty states teach the capture→review→timeline loop.
4. **Quiet by default, emphatic at decision points.** Restraint everywhere; the
   one accent and the strongest affordance are reserved for the approve/ask
   moments that matter.
5. **Privacy is visible.** The product's local-first, derived-signals-only stance
   should be felt in the UI, never contradicted by it.

## Accessibility & Inclusion

Target WCAG 2.1 AA. Body text ≥4.5:1, large text ≥3:1, including placeholder and
muted text. Full keyboard operability with visible focus rings on every
interactive element. Honor `prefers-reduced-motion` (crossfade/instant fallbacks).
Don't rely on color alone for state (pair with label/icon). Respect
`prefers-color-scheme` (the app ships light + dark).

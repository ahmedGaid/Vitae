# Vitae — Consultant Demo Kit

Goal of this demo: get **one credible "I'd use / I'd pay"** from a real
job-hopping consultant — or the honest reason why not. This is the office-hours
validation gate the spec requires before sinking weeks into durable V1.

> One real reaction beats ten more features. Run this before (or in parallel
> with) the V1 build.

---

## 0. The gate (fill this in BEFORE demoing — the spec requires a name + date)

- **Who:** __________________________  (a real ERP/technical consultant who job-hops; NOT a friend who'll be nice)
- **Their data shape:** mostly Office/PDF? git repos? client folders on a drive?
- **When:** __________________________  (book it — a date forces the loop closed)
- **Format:** 20 min screen-share or in person. Record if they allow.

Pick someone whose "yes" you would actually trust. The whole point is a credible
signal, so a polite "looks cool" from a non-buyer is worth nothing.

---

## 1. Pre-demo setup (do this 10 min before, not live)

The reconstruction takes a minute and needs a key — don't make them watch a
spinner. Have `out/projects.json` already generated and the review server running.

```bash
cd D:\Personal\Projects\Vitae\spike-a
set GROQ_API_KEY=...            # use a FRESH key — the old one was pasted in chat, rotate it

# Reconstruct from YOUR real, recognizable work (so you can vouch for accuracy live):
python3 -m spike_a run ^
  --root "D:\Catalyst::Company" ^
  --root "D:\Personal\Projects::Personal" ^
  --depth 2 --llm --outdir out

# Leave the review UI running in a browser tab:
python3 -m spike_a serve --projects out/projects.json    # http://127.0.0.1:8765
```

Have open and ready:
- The review UI tab (http://127.0.0.1:8765).
- A second terminal showing `--dry-run` output (to prove what leaves the device).
- This file, scrolled to the Questions section.

---

## 2. The demo flow (~12 min — show, don't tell)

**(a) The hook — 60 sec, no app.** Ask them, don't pitch:
> "When you start a new gig or update your CV, how do you reconstruct what you
> actually did at the last three clients? Walk me through it."
Let them describe the pain (digging through drives, old emails, half-remembered
projects). You want them to say the pain out loud before you show the fix.

**(b) The wow — 3 min.** Show the timeline/review UI built from *your* messy real
folders, filenames only:
> "I pointed this at my raw client folders. I didn't tag or organize anything.
> It reconstructed these as projects." Scroll the cards. Open one — show the
> drill-down to workstreams and the *original* files opening in one click.
Land the line: *"Folders I'd forgotten, turned back into a project I can describe."*

**(c) The trust mechanism — 3 min.** This is the actual product, not the magic:
> "It never commits anything on its own. It proposes; I approve." Edit a project
> name inline, Confirm one, Hide a wrong one, merge two version-folders into one
> project after approving. Add a freelance gig manually.
This shows it respects their judgment — critical for an expert who'll spot a
wrong guess instantly.

**(d) The privacy answer — 2 min (consultants are NDA-bound; pre-empt it).**
Switch to the `--dry-run` terminal:
> "Here's exactly what would leave your machine — filenames, git metadata, and
> short snippets. Raw files never leave. Secrets and connection strings are
> scanned out before anything is sent." Scroll the redaction count.
If they're NDA-strict, this is the make-or-break moment — let them inspect it.

**(e) Hand them the wheel — 3 min.** Ideal close: get *their* data in.
> "Want to point it at one of your own folders right now?" If yes, run it live on
> a folder they pick. If no (NDA/laptop), ask them to imagine it on their drive
> and react.

---

## 3. The three questions that actually validate demand

Ask these verbatim and **write down the exact words** they answer with. Don't
lead, don't defend the product — just listen.

1. **Pain reality:** *"Last time you had to prove or recall past work — for a CV,
   a proposal, a client pitch — how long did it take and how did it feel?"*
   (Validates the problem is real and frequent, not hypothetical.)

2. **Wedge:** *"If this reconstructed your last two years accurately, what's the
   first thing you'd actually use it for?"*
   (Listen for a concrete job: CV, proposals, performance review, handover. If
   they can't name one, the wedge is wrong.)

3. **The money question (don't soften it):** *"Would you run this on your own
   client work? And would you pay for it — what, and how much?"*
   (The credible signal. A real "yes, $X/mo" or "yes but only if Y" is gold. A
   vague "cool" is a no.)

Bonus probe if they hesitate on privacy: *"What would have to be true about where
your data goes for you to run this on real client files?"*

---

## 4. Feedback capture (fill in DURING/right after — memory fades fast)

```
Consultant: __________________   Role/stack: __________________   Date: ________

Q1 pain (their words):


Q2 first use / wedge:


Q3 would-pay verdict + price:


Did the reconstruction look ACCURATE to them? (they're the expert)  Y / N / mixed
  - what it got right:
  - what it got wrong (these are gold — exact misclusters/wrong names):

Privacy: acceptable as-is?  Y / N / "only if ____"

Strongest positive reaction (verbatim):

Strongest objection / friction (verbatim):

Overall signal:   [ ] credible would-use/pay   [ ] interested-but   [ ] no
One-line takeaway:
```

---

## 5. Decision rule (set it now, so you can't rationalize later)

- **Credible "I'd use/pay" (or a clear, fixable "yes-if"):** the gate is passed —
  full V1 (C1-C6) is justified. Fold their wrong-cluster examples into C3 tuning.
- **"Interesting but I wouldn't use it":** dig into *why*. Wrong wedge? Wrong user?
  Privacy? Fix that before building infra — a polished V1 of the wrong thing is
  the expensive mistake.
- **Flat no:** don't build C1-C6 yet. Re-run office-hours on the premise, not the
  product.

After the demo, run `/vitae-resume update "<the verdict + takeaway>"` so the
result is captured in the resume state, and update `vitae-product.md` memory with
the validation outcome.

# Aiventra — UX strategy and design system

> **October 2026 redesign — visual layer updated, strategy unchanged.** References: CoolDock,
> Supaste, Cuberto, Outcrowd, Rekorder Studios, IEEE RAS VITC, plus Apple, Linear, Vercel and
> Stripe. What changed: warm paper canvas (`paper`) with white floating surfaces; Inter
> (self-hosted), very large tightly tracked display type, an italic serif (Instrument Serif,
> `.serif-accent`) for the one word in a headline that carries the meaning; JetBrains Mono for
> labels; one accent, ultramarine `accent` (#2E4BFF), used for AI moments and focus only;
> pill buttons, a floating pill nav, radii up to 36px. Tokens live in `frontend/tailwind.config.ts`.
> Sections 1, 2, 5 and 6 below still hold. Where section 4 disagrees with the config, the config wins.

---

## 1. UX strategy

### Who the user is

A pre-seed founder, often technical, usually 19–30, preparing for a moment that matters: an
incubator panel, a demo day, a first investor call. They are intelligent, time-poor, and
**already using ChatGPT**. They are not looking for another AI toy. They are quietly worried
that their idea has a hole in it they cannot see.

Two things follow from that:

1. **They will judge the product in the first ninety seconds.** If it feels like a wrapper,
   they close the tab and go back to the chatbot they already trust.
2. **They do not want to be flattered.** The product's value is that it says the thing their
   friends will not.

### The main workflow

Describe the startup → be interrogated → read the verdict → act on it.

The middle step is the product. The other three are packaging.

### The aha moment

> **The first follow-up.**

Not the report. Not the score. The moment the founder gives a comfortable, vague answer —
*"there's a lot of interest from students"* — and the interviewer does not accept it. It says
what was missing and asks again.

That is the instant they understand this is not ChatGPT, because ChatGPT would have said
"great, tell me more about your go-to-market." Every design decision below is measured against
one metric:

**Time to first follow-up.** Target: under 90 seconds from landing.

This is why onboarding is three fields, why auth is deferred until after the first report, and
why the interview screen makes the follow-up visually unmistakable rather than a subtle change
in tone.

### What the user needs at each stage

| Stage | What they need to know | What they should do next |
|---|---|---|
| Landing | This is not another chatbot wrapper | Start, without signing up |
| Onboarding | This will take 15 minutes and it will be uncomfortable | Give three facts |
| Interview | Where they are, how they are doing, why it pushed back | Answer honestly |
| Analysing | Something real is happening, not a fake spinner | Wait, informed |
| Report | The verdict, the reasoning, the one thing to do first | Act, or face the investor |
| After | This was worth it | Come back, share, invite |

### Where I removed steps

- **No signup before value.** Auth appears *after* the first report, framed as "save this
  report", which is the moment the user actually wants an account. Signing up first costs
  conversions and delays the aha moment past the point of patience.
- **No profile wizard.** Three fields, one screen, with a demo-fill button.
- **No dashboard on first run.** A first-time user goes straight into the interview. The
  dashboard only makes sense once there is something in it.
- **No settings during onboarding.** Defaults are chosen for them.

---

## 2. Competitor and inspiration analysis

### Competitors — what to learn and what to avoid

| Product | What works | What to avoid |
|---|---|---|
| **ChatGPT** | Zero friction, instantly familiar, no learning curve. | Infinite blank canvas. It never tells you what to do or when you are done. It is agreeable by default — that is our opening. |
| **PitchBob** | Clear deliverable, founders know what they are buying. | Generates artefacts without interrogating the business. Output looks templated. |
| **Yoodli** | Strong analytics presentation, credible scoring UI. | Optimises delivery, not substance. Feels like a coaching tool, not an advisor. |
| **OpenVC / Gust** | Directory utility, obvious purpose. | Dated, list-heavy, transactional. Zero warmth or authority. |
| **Accelerator programmes** | Human, trusted, high-status. | Gated, slow, and impossible to try at 11pm before a panel. |

**The strategic gap:** every competitor is either infinitely open (chatbot) or entirely closed
(a form that spits out a document). Nobody offers a *structured, adversarial conversation with a
defined end and a defensible verdict.* That is the position, and the UI must express it —
which means visible structure, visible progress, and a visible verdict.

### Inspiration — what specifically to take

- **Linear** — restraint. Hairline borders, small confident type, near-monochrome, one accent
  used sparingly. Nothing decorative survives.
- **Notion** — calm. Generous line-height, comfortable measure, content over chrome.
- **Stripe** — authority through typography. Big confident headings, precise numerals,
  documentation that feels more trustworthy than the competition's marketing.
- **Vercel** — the black primary button. Monochrome-dominant UI reads as expensive because it
  refuses to shout. Also: excellent empty and loading states.
- **Apple** — restraint in motion. Animation clarifies, never entertains.

**What all five share, and what our current UI lacks:** they do not put a bordered card around
every piece of information. Cards are for things you can act on. Everything else is
typography, spacing and rules.

---

## 3. Design direction

> **Editorial precision.** A serious analytical document that happens to be interactive.

Three rules that drive every screen:

1. **Rules, not boxes.** Hairline horizontal rules and whitespace create structure. A bordered
   card is reserved for something interactive or genuinely detachable. Card-grids read as
   admin dashboards, which is exactly what an expensive product must not look like.
2. **Monochrome dominant, one accent.** Primary actions are near-black in light mode, near-white
   in dark. Blue is reserved for AI moments and interactive affordances. Semantic colour is
   reserved strictly for data meaning, never decoration.
3. **Typography carries the hierarchy.** Size, weight and tracking do the work that borders and
   background colours were doing before.

**Deliberately rejected:** gradient meshes, glassmorphism, coloured section backgrounds,
drop-shadow stacks, emoji, and the violet-to-pink AI gradient that marks a product as a
wrapper on sight.

---

## 4. Design system

### Colour

Neutrals are **warm-tinted** (`stone`), not blue-grey (`slate`). Cool greys read cheap and
generic; warm greys read like print.

| Role | Light | Dark |
|---|---|---|
| Canvas | `stone-50` | `#0A0A0B` |
| Surface | `white` | `stone-950` |
| Surface raised | `white` | `stone-900` |
| Hairline | `stone-200` | `stone-800` |
| Text primary | `stone-900` | `stone-50` |
| Text secondary | `stone-600` | `stone-400` |
| Text tertiary | `stone-400` | `stone-500` |
| Primary action | `stone-900` bg / white text | `stone-50` bg / black text |
| Accent (AI, links) | `blue-600` | `blue-400` |

**Semantic — data only, never decoration:**

| Meaning | Colour |
|---|---|
| Strong / good | `emerald-600` |
| Caution | `amber-600` |
| Risk / critical | `rose-600` |

Scores map to these thresholds: `≥7 strong`, `5–6.9 caution`, `<5 risk`. The same mapping is
used everywhere — dial, bars, radar, chips — so the colour itself becomes readable.

### Typography

System stack, carefully set. (Swap in Inter or Geist by changing one line in
`tailwind.config.ts` if your build environment has network access at build time.)

| Token | Size / line-height | Tracking | Use |
|---|---|---|---|
| Display | 48–56px / 1.05 | −0.03em | Landing hero, report title |
| H1 | 32px / 1.15 | −0.02em | Page titles |
| H2 | 20px / 1.3 | −0.015em | Section titles |
| H3 | 15px / 1.4 | −0.01em | Card and block titles |
| Body | 15px / 1.65 | 0 | Reading text |
| Body small | 13px / 1.6 | 0 | Secondary and UI text |
| Micro | 11px / 1.4 | 0.08em, uppercase | Eyebrows and labels |

Numerals are always `tabular-nums`. Reading columns cap at ~68 characters.

### Spacing and shape

4px base. Section rhythm 64px desktop / 40px mobile. Radius: 6px controls, 10px surfaces,
9999px pills only for status. Borders 1px hairline. **One** shadow token, used rarely.

### Motion

150ms for state, 250ms for entrances, 300ms for expansion. Easing `cubic-bezier(.16,1,.3,1)`.
Everything respects `prefers-reduced-motion`. Nothing loops except genuine activity indicators.

### Component inventory

**Primitives** — `Button` (primary / secondary / ghost / danger, 3 sizes, loading state),
`Input`, `Textarea`, `Select`, `Field`, `Card`, `Surface`, `Divider`, `Chip`, `Badge`,
`Avatar`, `Tooltip`, `Modal`, `Table`, `Tabs`, `Progress`, `Skeleton`.

**States** — `EmptyState`, `LoadingState`, `ErrorState`, `Toast`. Every async surface has all
three; no screen can silently do nothing.

**AI-specific** — `AiLabel` (marks generated content), `ConfidenceMeter` (three bars plus a
word), `Reasoning` (expandable "why this score"), `ProcessingState` (named stages, not a
spinner), `EvidenceQuote` (verbatim, marked as the founder's own words), `SuggestedAction`.

### AI trust rules

An AI product earns trust by being legible about its own limits:

1. **Label generated content.** Every analysis block carries a discreet AI marker.
2. **Always show confidence.** A score without confidence is a claim; with it, it is a finding.
3. **Always allow "why".** Every number expands into the reasoning behind it.
4. **Quote the human.** Evidence is shown as the founder's own words, verbatim.
5. **Name the stages.** Processing shows what is actually running, not a spinner.
6. **Never a text dump.** Every output is structured, scannable, and has a next action.

---

## 5. Screens and flow

```
Landing ──▶ Onboarding (3 fields) ──▶ Interview ──▶ Analysing ──▶ Report
                                          │                          │
                                    aha moment                       ├─▶ Save (auth)
                                  (first follow-up)                  ├─▶ Mock investor
                                                                     └─▶ Dashboard
```

Auth sits *after* the report, not before the interview. Returning users land on the dashboard.

| Screen | Primary action | Notes |
|---|---|---|
| Landing | Start an analysis | One CTA. Sample report as the secondary path. |
| Onboarding | Start interview | Three fields, demo-fill, expectation set. |
| Interview | Answer | Progress rail, verdict chips, follow-ups visually distinct. |
| Analysing | Wait | Named stages, honest timing. |
| Report | Fix the first thing | Editorial layout, one clear next action. |
| Auth | Save report | Only appears when there is something to save. |
| Dashboard | New analysis | Empty state doubles as onboarding for returning users. |
| Settings | — | Account, model, voice, data and deletion. |

### UI principles applied

One primary action per screen. Progressive disclosure everywhere — summary first, reasoning on
demand. Feedback for every action. Whitespace as structure. Mobile-first, single column below
768px, with the interview fully usable on a phone.

---

## 6. Accessibility

Contrast meets WCAG AA in both themes. Every interactive element is keyboard reachable with a
visible focus ring. Expandables use real buttons with `aria-expanded`. Charts carry
`role="img"` with a text alternative, and never rely on colour alone — every tone pairs with a
label or shape. Motion respects `prefers-reduced-motion`. Live regions announce interview
state changes to screen readers.

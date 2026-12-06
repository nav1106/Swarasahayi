# Swarasahayi: Design

Direction: **quiet instrument.** A calm, precise tool a worker is proud to show a customer. Warmth comes from restraint: one accent, good type, generous space. Product context and who it is for: see PRODUCT.md.

## Principles

1. **One job per screen.** Talk is home. Learn and Settings sit behind one icon each.
2. **Say it, don't decorate it.** If something needs explaining, use one plain sentence, not an illustration or a mascot.
3. **Malayalam first, English second.** Every label shows both: Malayalam on top, English as a smaller line at 70% opacity. Customer-facing text appears in the customer's own script.
4. **Colour means "this is the action" or "this is active".** Saffron is never used for decoration.
5. **Built for one hand, outdoors.** The main action sits at the bottom. Targets are at least 48px (56px for primary). Control edges hold 3:1 contrast so they survive sunlight.

## Colour

Tokens live in `src/index.css` and are checked by `tests/contrast.test.js` (text at 4.5:1, control edges at 3:1).

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F7F3EC` | `#15120F` | Page |
| `surface` | `#FFFDF9` | `#1E1A16` | Cards, mic panel |
| `surface2` | `#EEE7DC` | `#2A251F` | Switch track, my bubbles, icon badges |
| `ink` | `#1E1914` | `#F2ECE3` | Text |
| `muted` | `#62584D` | `#ADA192` | Secondary text, idle icons |
| `primary` | `#B4510F` | `#EE8A3E` | Deep saffron: the mic, primary buttons, selection |
| `gold` | `#B8893A` | `#CFA35A` | Kasavu band, bridge arrow, customer dot, stars |
| `line` | `#958877` | `#75695B` | Edges of controls and cards (3:1) |
| `rule` | `#DDD4C7` | `#332D26` | Quiet dividers inside lists, never the only edge of a control |

The **kasavu band** (`.kasavu`) is a fine gold rule, 1px over 2px, at the top of every screen. It is the one Kerala touch; do not add more ornament.

## Type

- One family: **Anek Malayalam Variable** (bundled). It covers Malayalam and Latin; Noto handles Devanagari and Tamil.
- Body is 18px. Hierarchy comes from weight (400 / 600) and size, not colour.
- Display sizes: wordmark 36px semibold, bridge language names 28px, translated sentence 20px semibold.
- Section labels: 12px, semibold, uppercase, wide tracking, muted, written as "ml · EN".
- No handwritten or decorative fonts.

## Shape and depth

- Radius: 16px for buttons and cards (`rounded-2xl`), 24px for feature cards (`rounded-3xl`), full for the mic and icon buttons.
- Flat by default, with 1px `line` borders. Only two things are lifted:
  - **Mic panel (`.dock`):** surface with 28px top corners and a soft upward shadow.
  - **Selected segment:** surface plus a 1px ring and a hairline shadow.
- **Warm wash (`.bridge`):** a faint saffron gradient in the top-left corner of feature cards (Talk intro, Welcome bridge, Learn progress and phrase).
- **Mic glow (`.mic-glow`):** a soft radial saffron halo, full on "Me", 45% on "Customer".

## The flame mark

`src/Mascot.jsx`: a faceless lamp flame with a small gold base. Never add a face, cheeks or sparkles. It shows state by motion:

| Mood | Motion |
|---|---|
| idle | still |
| listening | breathes |
| thinking | flickers |
| speaking | sways |
| happy | lifts once |
| oops | dims |

Sizes: 20px in the Talk header, 22px beside status captions, 56px on the first-run screen.

## Components

- **Speaker switch:** a two-part segmented control above the mic, "ഞാൻ · Me" and "കസ്റ്റമർ · Customer · {language}". It changes **only on a tap**, never on its own.
- **Mic:** 88px. On "Me" it is solid saffron; on "Customer" it is outlined saffron on surface, with "Tap to speak" in the customer's language below. While listening it shows a stop icon and two expanding 2px rings.
- **Bubbles:**
  - Mine: right-aligned on `surface2`. Customer's: left-aligned on `surface` with a border.
  - Each starts with a 12px speaker label and a dot: saffron for me, gold for the customer.
  - Then the source line (small, muted) and the translation (20px semibold).
  - Number chips are small and tabular: green when checked, red when the number changed.
  - Actions, all muted, with labels where an icon alone would be unclear: repeat (icon), പതുക്കെ (slower), ആൾ മാറി (wrong person), report (icon).
- **Lists:** one bordered card with `rule` dividers between rows. Used for phrases, languages and settings. Rows are at least 56–64px tall, with an optional chevron.
- **Buttons (`BigButton`):** primary is solid saffron with white text. Soft is surface with a 1px line border. Press feedback is `scale(.98)` plus a darker fill; no 3D ledges.

## Motion

- **Entering:** fade plus 6px rise, 240ms, `cubic-bezier(.2,.8,.2,1)`.
- **Press:** 120ms scale.
- **Flame:** as in the table above.
- `prefers-reduced-motion` turns all of it off.
- No bounce, confetti or looping decoration.

## Screens

| Screen | File | Holds |
|---|---|---|
| Welcome | `Welcome.jsx` | What it is (bridge: മലയാളം → English · हिन्दी · தமிழ்) → saving corrections → work → customer's language |
| Talk (home) | `Talk.jsx` | Header (settings · flame + name · Learn), intro bridge and tap-to-say phrases, conversation, mic panel (type · mic · all phrases) |
| Learn | `Learn.jsx` | Progress ring, level timeline with stars, phrase practice with Hear / Say in the mic panel |
| Settings | `Settings.jsx` | Work, customer language, theme, save corrections, demo, open-models status |

## Don'ts

- No cartoon faces, mascots with expressions, sparkles or confetti.
- No dotted textures, heavy patterns, or more than one ornament (the kasavu band).
- No second accent colour, gradients on buttons, or glassmorphism.
- Don't hide the speaker or let it change on its own.

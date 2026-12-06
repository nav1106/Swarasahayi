# Swarasahayi (സ്വരസഹായി): Product

## What it is

A voice-first assistant for Malayalam-speaking frontline workers who need to talk with customers in English, Hindi or Tamil, and who want to learn the phrases their work needs. Tagline: **"Your voice, understood."** (നിങ്ങളുടെ ശബ്ദം, എല്ലാവർക്കും മനസ്സിലാകും.)

Status: hackathon round-one prototype. It is a web app (PWA) for the phone.

## Who it is for

**Primary user: the worker.** Fish sellers, auto drivers, salon employees and college office staff in Kerala. They are adults who are skilled at their work. Some may have limited English and limited reading fluency, and they think and speak in Malayalam (often Manglish). They are not "learners" in a classroom sense. They are capable people dealing with a language barrier.

**Secondary user: the customer.** A person standing in front of the worker who speaks English, Hindi or Tamil. They use the app only for the moment it takes to hear a sentence and tap their own mic to reply.

**Tertiary audience:** hackathon judges and possible partners who see the demo. They matter, but no design decision should trade away the worker's experience to impress them.

## Where it is used

On a phone, outdoors, in the middle of a task: one hand free, bright sun, a noisy fish market or auto stand, a customer waiting, money and quantities on the line. Learn mode also happens in quieter moments, but the design floor comes from the live counter.

This means: big touch targets, high contrast that holds up in sunlight, very few decisions per screen, voice and icon before text, and a state that can be read at a glance (listening, thinking, speaking, error).

## Jobs

1. **Talk:** say a sentence in Malayalam so the customer hears it in their language, then hear the reply in Malayalam. This must be fast, correct and trustworthy, above all with prices and quantities.
2. **Learn:** practise the spoken English phrases for my trade, level by level, and hear how I'm doing.
3. **Fall back:** when the network, mic or voice fails, still get the job done (offline phrase cards, type instead, read the text).

## Product truths (do not break)

- **Malayalam first, English second.** Every label is shown in both, with Malayalam leading.
- **Voice first.** Speaking and listening are the main way to use the app. Reading and typing are fallbacks.
- **Trust over fluency.** If a number changes in translation, the app does not speak the sentence. When it is unsure it asks; it never guesses quietly.
- **Privacy is stated plainly.** Audio is not saved. Saving corrections is opt-in.
- **It works offline.** The phrase bank, fonts and core flows do not need the network.
- **Failures are handled out loud.** Every failure state has spoken and written guidance with a clear next step.

## Personality

**A warm, patient helper.** Like a helpful neighbour standing beside you at the counter: calm, encouraging, unhurried and on your side. Respectful of an adult's skill. Never childish, never fussy, never preachy. Corrections sound like help ("Could you say it again?"), not like failure.

The current visual world is a warm sunset-amber and cream palette with a dark mode, plus a small original lamp-flame mascot that reacts while listening, thinking and speaking. Visual decisions live in DESIGN.md, not here.

## Anti-references

- **Generic AI/SaaS app:** purple gradients, glassmorphism, sparkle icons, chatbot clichés.
- **Government-form look:** dense, bureaucratic, intimidating, small grey text.
- **Kiddy or gamified:** Duolingo-style cartoons, streak pressure, confetti that talks down to adult workers.
- **Tourist-kitsch Kerala:** Kathakali masks, houseboats, coconut-tree and backwater postcard clichés. Local identity should feel lived-in, not sold to tourists.

## Success looks like

A fish seller in a loud market taps once, speaks, and the customer understands the price correctly, with no reading needed and no doubt about what happened. A worker opens Learn and finishes a level feeling more capable, not tested.

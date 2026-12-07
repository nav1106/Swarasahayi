# Swarasahayi (സ്വരസഹായി)

**Your voice, understood.** A voice-first assistant for Malayalam-speaking frontline workers
(fish sellers, auto drivers, salon staff, college office staff) who need to talk to customers
in English, Hindi or Tamil, and to learn the phrases they use at work.

This is a hackathon round-one prototype, not a full product.

## Run it (one command)

```bash
docker compose up --build
```

Then open **http://localhost:3000**. No API keys and no `.env` file are needed.
Microphone access works on `localhost` and on any HTTPS address.

### Without Docker

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 32 logic tests
npm run build
```

## What it does

**Talk** (live translator, the home screen). A switch above the mic says who is speaking (Me or Customer); it changes only when tapped. Speak Malayalam and the customer hears their language; switch to Customer and their reply comes back in Malayalam.

1. Speech to text in the browser (`ml-IN`, `en-IN`, `hi-IN`, `ta-IN`).
2. Confidence check: below 0.6 it asks you to repeat (and shows the alternatives to tap),
   0.6 to 0.75 it asks "Is this what you meant?", 0.75 and above it goes ahead.
3. Reviewed phrase bank first (offline, exact), then a small greetings table ("namaskaram", "nanni", "thank you"
   and similar, also accepted when Malayalam is typed in English letters), then trade glossary and Manglish
   clean-up (for example `ഫ്രഷ്` becomes `fresh`, `കരിമീൻ` becomes `pearl spot`), then a translation model.
   Every model result is checked: it must be in the right script, look like English where English is expected,
   and be a believable length, otherwise nothing is shown or spoken and the user is asked to say it again.
4. Number check: prices and quantities must survive translation. If a number changes,
   the translation is not spoken and the user is asked to say it again.
5. Text to speech in the customer's language, with Repeat and Slower buttons. Slower says one word at a time,
   because many phone voices ignore the speech-rate setting.
6. Thumbs-down on any bubble records the problem (only if the user allowed it).

The mic is a switch: tap to start, tap again to stop (it also stops after a pause). The gear button in the Talk header
opens Settings, for example to change the customer's language for the next customer.

**Learn** (spoken tutor). Three levels per trade (greetings, prices, negotiation). The app speaks the
English phrase, shows the Malayalam meaning and a Malayalam-script pronunciation, listens to the
user repeat it and scores it word by word (85% to pass), then shows the missed and wrong words. The big button always
speaks; Hear it, Slower and Next sit below it. Next unlocks once the phrase is passed (or after 3 misses).
80% passes (rounded down) unlock the next level.

**Demo** (in Settings) plays a scripted conversation for the chosen trade. **Offline phrases** are tappable
cards that need no network.

## Open models (optional add-on)

The default app is unchanged: `docker compose up` starts it with no keys and no extra services. For the open-source stack described in the pitch, there is an optional server in `ai-server/`:

| Job | Model |
| --- | --- |
| Speech to text (Malayalam, Hindi, Tamil) | AI4Bharat IndicConformer; Whisper for English (IndicConformer has no English) |
| Translation, any pair directly (no English pivot) | AI4Bharat IndicTrans2 |
| Voice (Malayalam, Hindi, Tamil, English) | AI4Bharat Indic Parler-TTS |
| Vector search (RAG) over the reviewed phrase bank | multilingual-e5-small, cosine similarity |
| LLM: safety second opinion and Learn coaching hints | Ollama, default `qwen2.5:1.5b` |

How it fits: the app asks `/ai/health` on start. If the server answers, an "Open models: On" line shows in Settings and each service the server has is used; if it does not answer, or any call fails, the app quietly uses the browser services and the offline phrase bank as before.

- RAG: a sentence is first searched against the reviewed phrases. A near-copy (similarity 0.90 or more) with the same numbers reuses the human-reviewed translation; otherwise the nearest phrases are returned as grounding and IndicTrans2 translates. A different price never reuses a reviewed sentence.
- The keyword safety filter stays authoritative. The LLM can only add a refusal, and if it is slow or down the filter alone decides.
- Number checks still run on every model translation.

Run it:

```
ollama pull qwen2.5:1.5b            # on the host, for the LLM features
docker compose --profile ai up --build
```

The first start downloads several GB of models into the `ai-models` volume. Several of the AI4Bharat models are gated: sign in at huggingface.co, accept the terms on `ai4bharat/indic-parler-tts`, `ai4bharat/indic-conformer-600m-multilingual` and the three `ai4bharat/indictrans2-*-dist-*` models, create a Read token, and put it in a file named `.env` as `HF_TOKEN=...`. `.env` is git-ignored; never put a real token in `.env.example`. A GPU is not required but CPU is slow (translation and voice can take seconds per sentence). Set `ENABLE_TTS=0` (or ASR/MT/RAG/LLM) to switch single services off.

Test without any model download: `cd ai-server && pip install -r requirements.txt pytest && FAKE_MODELS=1 pytest`. Fake mode uses tiny stand-ins to test the API contract only; it says nothing about translation or speech quality, which still needs review by native speakers.

## Failure handling

| Situation | What happens |
|---|---|
| Noisy or quiet room | Level meter on the mic; message asks to hold the phone closer or speak louder |
| Low confidence or nothing heard | Spoken and written "say it again", plus tap-to-choose alternatives |
| Medium confidence | "Is this what you meant?" with Yes and No |
| Malayalam written in English words | Manglish dictionary converts them before translation |
| No network or translation limit reached | Message plus the offline phrase cards open automatically |
| No voice for a language on the device | Message asks the user to read the text |
| Microphone blocked or browser unsupported | Clear message and a "Type instead" box |

## Pitch deck

`docs/Swarasahayi-pitch-deck.pdf` (text-readable PDF, 9 slides).

## Live deployment (Vercel)

Import the repo at vercel.com/new. `vercel.json` already sets the Vite build and output. No environment variables are needed. Vercel serves HTTPS, which phones need for the microphone.

## Configuration (all optional)

Copy `.env.example` to `.env` to change the translation backend. Without it the app uses the
free keyless MyMemory endpoint (rate limited) and the offline phrase bank.

| Variable | Meaning |
|---|---|
| `VITE_TRANSLATE_API_URL` | A LibreTranslate-compatible endpoint (for example a self-hosted IndicTrans2 wrapper) |
| `VITE_TRANSLATE_API_KEY` | Key for that endpoint. It is built into the browser bundle, so prototype use only |

Speech recognition and speech output use the browser's Web Speech API, behind small adapters in
`src/lib/speech.js` and `src/lib/translate.js`, so they can later be replaced with open-source models
(IndicConformer, IndicTrans2, Indic Parler-TTS).

## Look and feel

A calm, professional look: warm off-white (or warm black in dark mode), dark ink, one deep-saffron accent for the mic, and a fine kasavu-gold band at the top. A faceless lamp-flame mark shows what the app is doing (listening, translating, speaking). The theme follows the phone by default and can be set in Settings. Fonts are bundled, so the app looks the same offline. See DESIGN.md.

## Project layout

```
src/screens/   Welcome (what it is, consent, trade, language), Talk (home), Learn, Settings
src/           theme.js + ThemeToggle (auto/light/dark), Mascot (lamp flame), icons, ui, index.css (design tokens)
src/lib/       speech, translate, numbers, confidence, phrases, learn, audioLevel, storage
src/data/      phrasebank.json (56 phrases), glossary.json (40 terms), manglish.json
tests/         logic tests + WCAG AA contrast test for both themes (vitest)
Dockerfile, docker-compose.yml, nginx.conf, .env.example
```

## Privacy

Swarasahayi never records or stores audio. Note: in Chrome, the Web Speech API sends speech to Google's servers for recognition, and typed or spoken text goes to the translation endpoint. The profile, theme choice, learning progress and (only with consent) correction logs stay in
the phone's `localStorage`.

## Safety filter

Before anything is translated or spoken, `src/lib/moderation.js` checks what was said, and again what the translator returned, against `src/data/blocklist.json` (abuse in English, Malayalam, Hindi and Tamil; threats; sexual requests). Matches are never translated or spoken; the screen shows the words masked and a polite message, and a customer is asked politely in their own language. It is a keyword filter, not a full classifier, and the seed list needs native-speaker review and extension.

## Translation path

Malayalam to or from Hindi/Tamil goes through English (two hops) on the free service, because direct pairs are poorly covered by free translation memories; the optional AI server translates any pair directly. Reviewed phrase-bank answers and the greetings table skip the model entirely. Results from any model are rejected if they come back in the wrong script or language, so a service guessing on an unknown word cannot put wrong text on screen or into the speaker.

## Known limits

- Works best in Chrome on Android or desktop. Malayalam recognition quality varies, especially in noise.
- Some phones have no Malayalam text-to-speech voice; the text is still shown. On Android: Settings > Text-to-speech > Google > install Malayalam voice data.
- The free translation endpoint is rate limited and weaker than a fine-tuned model. Malayalam typed in English letters is only understood for the short greetings list; other words are refused rather than guessed.
- Hindi and Tamil numbers written as words cannot be verified; they are flagged "check the number".
- Malayalam, Hindi and Tamil phrases should be reviewed by native speakers before real use.

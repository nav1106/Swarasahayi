# Swarasahayi AI server (optional)

FastAPI wrapper around open models. See the "Open models" section of the root README for how to run it.

| Endpoint | Does |
| --- | --- |
| `GET /health` | Which services are enabled and loaded |
| `POST /asr` (multipart `file`, `lang`) | Speech to text |
| `POST /translate` `{text, source, target, trade?}` | RAG-reviewed phrase if a near copy with the same numbers, else IndicTrans2 |
| `POST /tts` `{text, lang, slow?}` | WAV audio |
| `POST /retrieve` `{query, lang?, k?, trade?}` | Vector search over the phrase bank |
| `POST /moderate` `{text, lang}` | LLM second opinion (keyword filter stays authoritative) |
| `POST /tutor` `{target, heard}` | Short coaching hint (rules fallback if the LLM is down) |

Models load on first use. `FAKE_MODELS=1` replaces them with tiny stand-ins for tests.

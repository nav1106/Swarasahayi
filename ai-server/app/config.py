import os


def _flag(name: str, default: bool) -> bool:
    v = os.getenv(name)
    return default if v is None else v.strip().lower() in {"1", "true", "yes", "on"}


# FAKE_MODELS=1 swaps every model for a tiny deterministic stand-in so the whole API can be tested
# without downloading gigabytes of weights. Never use it for a real demo.
FAKE_MODELS = _flag("FAKE_MODELS", False)

ENABLE_ASR = _flag("ENABLE_ASR", True)
ENABLE_MT = _flag("ENABLE_MT", True)
ENABLE_TTS = _flag("ENABLE_TTS", True)
ENABLE_RAG = _flag("ENABLE_RAG", True)
ENABLE_LLM = _flag("ENABLE_LLM", True)

HF_TOKEN = os.getenv("HF_TOKEN") or None  # only needed if a model page asks you to accept terms

ASR_INDIC_MODEL = os.getenv("ASR_INDIC_MODEL", "ai4bharat/indic-conformer-600m-multilingual")
ASR_ENGLISH_MODEL = os.getenv("ASR_ENGLISH_MODEL", "openai/whisper-small")  # IndicConformer has no English
MT_EN_INDIC = os.getenv("MT_EN_INDIC", "ai4bharat/indictrans2-en-indic-dist-200M")
MT_INDIC_EN = os.getenv("MT_INDIC_EN", "ai4bharat/indictrans2-indic-en-dist-200M")
MT_INDIC_INDIC = os.getenv("MT_INDIC_INDIC", "ai4bharat/indictrans2-indic-indic-dist-320M")
TTS_MODEL = os.getenv("TTS_MODEL", "ai4bharat/indic-parler-tts")
EMBED_MODEL = os.getenv("EMBED_MODEL", "intfloat/multilingual-e5-small")

OLLAMA_URL = os.getenv("OLLAMA_URL", "http://host.docker.internal:11434").rstrip("/")
LLM_MODEL = os.getenv("LLM_MODEL", "qwen2.5:1.5b")  # Apache-2.0; swap for a bigger one if your laptop allows
LLM_TIMEOUT = float(os.getenv("LLM_TIMEOUT", "25"))

# A reviewed phrase may replace a model translation only when it is this close AND the numbers are identical.
RAG_REVIEWED_THRESHOLD = float(os.getenv("RAG_REVIEWED_THRESHOLD", "0.90"))

PHRASEBANK_PATH = os.getenv(
    "PHRASEBANK_PATH",
    os.path.join(os.path.dirname(__file__), "..", "..", "src", "data", "phrasebank.json"),
)
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "*").split(",")]

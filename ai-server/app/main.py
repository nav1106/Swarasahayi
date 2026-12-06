import logging

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from . import config, llm, rag
from .models import asr, embed, mt, tts

log = logging.getLogger("swarasahayi.ai")
app = FastAPI(title="Swarasahayi AI server", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=config.ALLOWED_ORIGINS, allow_methods=["*"], allow_headers=["*"])

LANGS = {"en", "ml", "hi", "ta"}


def _lang(code: str) -> str:
    if code not in LANGS:
        raise HTTPException(422, f"unsupported language '{code}'")
    return code


def _unavailable(what: str, e: Exception) -> HTTPException:
    log.warning("%s unavailable: %s", what, e)
    return HTTPException(503, f"{what} unavailable: {type(e).__name__}")


class TranslateIn(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    source: str
    target: str
    trade: str | None = None


class TtsIn(BaseModel):
    text: str = Field(min_length=1, max_length=400)
    lang: str
    speaker: str | None = None
    slow: bool = False


class RetrieveIn(BaseModel):
    query: str = Field(min_length=1, max_length=400)
    lang: str | None = None
    k: int = Field(3, ge=1, le=10)
    trade: str | None = None


class ModerateIn(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    lang: str = "ml"


class TutorIn(BaseModel):
    target: str = Field(min_length=1, max_length=300)
    heard: str = Field("", max_length=300)


@app.get("/health")
async def health():
    llm_ok = config.ENABLE_LLM and await llm.reachable()
    return {
        "ok": True,
        "fake": config.FAKE_MODELS,
        "services": {
            "asr": {"enabled": config.ENABLE_ASR, "loaded": asr.loaded(), "model": "fake" if config.FAKE_MODELS else config.ASR_INDIC_MODEL},
            "mt": {"enabled": config.ENABLE_MT, "loaded": mt.loaded(), "model": "fake" if config.FAKE_MODELS else "IndicTrans2"},
            "tts": {"enabled": config.ENABLE_TTS, "loaded": tts.loaded(), "model": "fake" if config.FAKE_MODELS else config.TTS_MODEL},
            "rag": {"enabled": config.ENABLE_RAG, "loaded": rag.loaded(), "model": "fake" if config.FAKE_MODELS else config.EMBED_MODEL},
            "llm": {"enabled": llm_ok, "loaded": llm_ok, "model": "fake" if config.FAKE_MODELS else config.LLM_MODEL},
        },
    }


@app.post("/asr")
def speech_to_text(file: UploadFile = File(...), lang: str = Form(...)):
    if not config.ENABLE_ASR:
        raise HTTPException(404, "asr disabled")
    lang = _lang(lang)
    data = file.file.read()
    if not data or len(data) > 15_000_000:
        raise HTTPException(422, "audio missing or too large")
    try:
        return {"lang": lang, **asr.transcribe(data, lang)}
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    except Exception as e:  # noqa: BLE001
        raise _unavailable("asr", e) from e


@app.post("/translate")
def translate(body: TranslateIn):
    if not config.ENABLE_MT:
        raise HTTPException(404, "mt disabled")
    source, target = _lang(body.source), _lang(body.target)
    grounding: list[dict] = []
    if config.ENABLE_RAG:
        try:
            grounding = rag.retrieve(body.text, lang=source, k=3, trade=body.trade)
            reviewed = rag.reviewed_match(body.text, source, target, body.trade)
            if reviewed:
                return {"text": reviewed["text"], "engine": "reviewed-phrase", "reviewed": True, "phrase_id": reviewed["id"], "grounding": grounding}
        except Exception as e:  # noqa: BLE001 - retrieval must never block a translation
            log.warning("rag skipped: %s", e)
    try:
        out = mt.translate(body.text, source, target)
    except Exception as e:  # noqa: BLE001
        raise _unavailable("mt", e) from e
    return {"text": out["text"], "engine": out["engine"], "reviewed": False, "grounding": grounding}


@app.post("/tts")
def text_to_speech(body: TtsIn):
    if not config.ENABLE_TTS:
        raise HTTPException(404, "tts disabled")
    lang = _lang(body.lang)
    try:
        wav = tts.synthesize(body.text, lang, body.speaker, body.slow)
    except Exception as e:  # noqa: BLE001
        raise _unavailable("tts", e) from e
    return Response(content=wav, media_type="audio/wav")


@app.post("/retrieve")
def retrieve(body: RetrieveIn):
    if not config.ENABLE_RAG:
        raise HTTPException(404, "rag disabled")
    if body.lang:
        _lang(body.lang)
    try:
        return {"results": rag.retrieve(body.query, body.lang, body.k, body.trade)}
    except Exception as e:  # noqa: BLE001
        raise _unavailable("rag", e) from e


@app.post("/moderate")
async def moderate(body: ModerateIn):
    if not config.ENABLE_LLM:
        raise HTTPException(404, "llm disabled")
    _lang(body.lang)
    if not await llm.reachable():
        raise HTTPException(503, "llm unavailable: ollama not reachable")
    try:
        return await llm.moderate(body.text, body.lang)
    except Exception as e:  # noqa: BLE001
        raise _unavailable("llm", e) from e


@app.post("/tutor")
async def tutor(body: TutorIn):
    return await llm.tutor(body.target, body.heard)

import numpy as np

from .. import audio, config
from .common import CONFORMER, Lazy, pick_device


def _load_conformer():
    from transformers import AutoModel

    m = AutoModel.from_pretrained(config.ASR_INDIC_MODEL, trust_remote_code=True, token=config.HF_TOKEN)
    return m


def _load_whisper():
    from transformers import pipeline

    return pipeline("automatic-speech-recognition", model=config.ASR_ENGLISH_MODEL, device=pick_device(), token=config.HF_TOKEN)


_conformer = Lazy(_load_conformer)
_whisper = Lazy(_load_whisper)


def loaded() -> bool:
    return config.FAKE_MODELS or _conformer.loaded or _whisper.loaded


def transcribe(data: bytes, lang: str) -> dict:
    """Malayalam, Hindi and Tamil go to IndicConformer. English (a customer's reply) goes to Whisper."""
    if config.FAKE_MODELS:
        return {"text": f"[fake asr {lang}] {len(data)} bytes", "model": "fake", "confidence": None}
    samples = audio.decode_to_16k_mono(data)
    if samples.size < 1600:  # under 0.1 s
        return {"text": "", "model": "none", "confidence": None}
    if lang in CONFORMER:
        import torch

        model = _conformer.get()
        wav = torch.from_numpy(samples).unsqueeze(0)
        text = model(wav, CONFORMER[lang], "ctc")
        return {"text": str(text).strip(), "model": config.ASR_INDIC_MODEL, "confidence": None}
    pipe = _whisper.get()
    out = pipe({"raw": np.asarray(samples), "sampling_rate": 16000}, generate_kwargs={"language": "english", "task": "transcribe"})
    return {"text": out["text"].strip(), "model": config.ASR_ENGLISH_MODEL, "confidence": None}

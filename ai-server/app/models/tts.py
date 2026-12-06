import numpy as np

from .. import audio, config
from .common import Lazy, pick_device

# Indic Parler-TTS is steered by a plain-English voice description. These speaker names come from its model card;
# change them here if you prefer another voice.
SPEAKERS = {"ml": "Anjali", "hi": "Rohit", "ta": "Jaya", "en": "Mary"}


def _load():
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer

    dev = pick_device()
    model = ParlerTTSForConditionalGeneration.from_pretrained(config.TTS_MODEL, token=config.HF_TOKEN).to(dev)
    tok = AutoTokenizer.from_pretrained(config.TTS_MODEL, token=config.HF_TOKEN)
    desc_tok = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path, token=config.HF_TOKEN)
    return model, tok, desc_tok, dev


_tts = Lazy(_load)


def loaded() -> bool:
    return config.FAKE_MODELS or _tts.loaded


def synthesize(text: str, lang: str, speaker: str | None = None, slow: bool = False) -> bytes:
    if config.FAKE_MODELS:
        t = np.linspace(0, 0.3, int(16000 * 0.3), endpoint=False)
        return audio.wav_bytes(0.2 * np.sin(2 * np.pi * 440 * t).astype(np.float32), 16000)
    import torch

    model, tok, desc_tok, dev = _tts.get()
    name = speaker or SPEAKERS.get(lang, "Mary")
    pace = "slightly slow" if slow else "moderate"
    description = (
        f"{name} speaks clearly at a {pace} pace in a calm, friendly voice, "
        "with very clear audio and no background noise."
    )
    d = desc_tok(description, return_tensors="pt").to(dev)
    p = tok(text[:400], return_tensors="pt").to(dev)
    with torch.inference_mode():
        gen = model.generate(
            input_ids=d.input_ids, attention_mask=d.attention_mask,
            prompt_input_ids=p.input_ids, prompt_attention_mask=p.attention_mask,
        )
    samples = gen.cpu().numpy().squeeze().astype(np.float32)
    return audio.wav_bytes(samples, model.config.sampling_rate)

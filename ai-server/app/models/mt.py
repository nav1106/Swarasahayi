from .. import config
from .common import INDICTRANS, Lazy, pick_device


def _loader(ckpt: str):
    def load():
        import torch
        from IndicTransToolkit.processor import IndicProcessor
        from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

        dev = pick_device()
        tok = AutoTokenizer.from_pretrained(ckpt, trust_remote_code=True, token=config.HF_TOKEN)
        model = AutoModelForSeq2SeqLM.from_pretrained(
            ckpt, trust_remote_code=True, token=config.HF_TOKEN,
            torch_dtype=torch.float16 if dev == "cuda" else torch.float32,
        ).to(dev)
        model.eval()
        return tok, model, IndicProcessor(inference=True), dev

    return load


_en_indic = Lazy(_loader(config.MT_EN_INDIC))
_indic_en = Lazy(_loader(config.MT_INDIC_EN))
_indic_indic = Lazy(_loader(config.MT_INDIC_INDIC))


def loaded() -> bool:
    return config.FAKE_MODELS or _en_indic.loaded or _indic_en.loaded or _indic_indic.loaded


def _pick(source: str, target: str):
    if source == "en":
        return _en_indic, config.MT_EN_INDIC
    if target == "en":
        return _indic_en, config.MT_INDIC_EN
    return _indic_indic, config.MT_INDIC_INDIC  # ml <-> hi/ta in one step, no English pivot


def translate(text: str, source: str, target: str) -> dict:
    if source == target:
        return {"text": text, "engine": "same"}
    if config.FAKE_MODELS:
        return {"text": f"[fake mt {source}>{target}] {text}", "engine": "fake"}
    import torch

    lazy, ckpt = _pick(source, target)
    tok, model, ip, dev = lazy.get()
    src, tgt = INDICTRANS[source], INDICTRANS[target]
    batch = ip.preprocess_batch([text[:500]], src_lang=src, tgt_lang=tgt)
    inputs = tok(batch, truncation=True, padding="longest", return_tensors="pt", return_attention_mask=True).to(dev)
    with torch.inference_mode():
        out = model.generate(**inputs, use_cache=True, min_length=0, max_length=256, num_beams=5, num_return_sequences=1)
    decoded = tok.batch_decode(out, skip_special_tokens=True, clean_up_tokenization_spaces=True)
    return {"text": ip.postprocess_batch(decoded, lang=tgt)[0], "engine": ckpt}

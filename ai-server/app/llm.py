import json
import re
import time

import httpx

from . import config, rag

_reach = {"t": 0.0, "ok": False}


async def reachable() -> bool:
    """Is Ollama answering? Cached for 10 s so /health stays cheap."""
    if config.FAKE_MODELS:
        return True
    if time.time() - _reach["t"] < 10:
        return _reach["ok"]
    try:
        async with httpx.AsyncClient(timeout=1.5) as c:
            r = await c.get(f"{config.OLLAMA_URL}/api/tags")
            _reach["ok"] = r.status_code == 200
    except Exception:  # noqa: BLE001
        _reach["ok"] = False
    _reach["t"] = time.time()
    return _reach["ok"]


async def chat(system: str, user: str, json_mode: bool = False) -> str:
    payload = {
        "model": config.LLM_MODEL,
        "stream": False,
        "options": {"temperature": 0, "num_predict": 200},
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
    }
    if json_mode:
        payload["format"] = "json"
    async with httpx.AsyncClient(timeout=config.LLM_TIMEOUT) as c:
        r = await c.post(f"{config.OLLAMA_URL}/api/chat", json=payload)
        r.raise_for_status()
        return r.json()["message"]["content"]


MOD_SYSTEM = (
    "You are a safety filter for a counter-service translator used by fish sellers, auto drivers, salon staff and office "
    "clerks in Kerala. The text may be in Malayalam, English, Hindi or Tamil. Flag ONLY clear abuse or slurs, threats of "
    "violence, or sexual harassment or sexual requests. Bargaining, complaints, anger about price, and ordinary shop talk "
    'are NOT flagged. Reply with JSON only: {"flag": true|false, "category": "abuse"|"threat"|"sexual"|"none", "reason": "short"}.'
)


async def moderate(text: str, lang: str) -> dict:
    if config.FAKE_MODELS:
        bad = "fake-bad" in text.lower()
        return {"flag": bad, "category": "abuse" if bad else "none", "reason": "fake", "engine": "fake"}
    raw = await chat(MOD_SYSTEM, f"Language: {lang}\nText: {text[:400]}", json_mode=True)
    data = json.loads(raw)
    flag = bool(data.get("flag"))
    cat = data.get("category") if data.get("category") in {"abuse", "threat", "sexual"} else "none"
    return {"flag": flag and cat != "none", "category": cat if flag else "none", "reason": str(data.get("reason", ""))[:120], "engine": config.LLM_MODEL}


def _words(s: str) -> list[str]:
    return re.findall(r"[a-z0-9']+", s.lower())


def diff_words(target: str, heard: str) -> dict:
    t, h = _words(target), _words(heard)
    missing = [w for w in t if w not in h]
    extra = [w for w in h if w not in t]
    return {"missing": missing, "extra": extra}


def rules_hint(target: str, heard: str) -> str:
    if not heard.strip():
        return "I could not hear you. Move closer to the phone and say the whole sentence."
    d = diff_words(target, heard)
    say = f"Say: \u201c{target.strip()}\u201d"
    if d["extra"] and d["missing"]:
        return f"Leave out \u201c{' '.join(d['extra'][:4])}\u201d and add \u201c{' '.join(d['missing'][:4])}\u201d. {say}"
    if d["extra"]:
        return f"Leave out \u201c{' '.join(d['extra'][:4])}\u201d. {say}"
    if d["missing"]:
        return f"Add \u201c{' '.join(d['missing'][:4])}\u201d. {say}"
    return "The words are right. Say them slowly and clearly, one word at a time."


TUTOR_SYSTEM = (
    "You are a kind English speaking coach talking directly to an adult learner ('you'). Reply with ONE short "
    "sentence of very simple English, at most 20 words. Name the words to leave out or add, using only the lists given. "
    "Never repeat the whole target sentence. Never say 'the learner'. Example: for target 'Please sit.' and "
    "extra words ['do','not'], reply: Leave out the words do and not."
)


def good_hint(hint: str, target: str, d: dict) -> bool:
    """A 1.5B model sometimes echoes the sentence or talks about 'the learner'. Only accept a useful, short hint."""
    h = " ".join(hint.split())
    low = h.lower()
    if not (10 <= len(h) <= 160) or "learner" in low or low.startswith(("fix ", "the learner")):
        return False
    t = " ".join(_words(target))
    if t and " ".join(_words(h)).count(t) >= 1 and len(_words(target)) > 2:
        return False  # repeats the whole sentence
    names = d["missing"] + d["extra"]
    return not names or any(w in _words(h) for w in names)


async def tutor(target: str, heard: str) -> dict:
    base = rules_hint(target, heard)
    if config.FAKE_MODELS:
        return {"hint": base, "engine": "rules"}
    if not config.ENABLE_LLM or not await reachable():
        return {"hint": base, "engine": "rules"}
    d = diff_words(target, heard)
    ctx = {}
    if config.ENABLE_RAG:
        try:
            hits = rag.retrieve(target, lang="en", k=1)
            if hits and hits[0]["text"]["en"].strip().lower() == target.strip().lower():
                p = next(p for p in rag.phrases() if p["id"] == hits[0]["id"])
                ctx = {"pronunciation_guide_in_malayalam_letters": p.get("pron", ""), "meaning_in_malayalam": p.get("ml", "")}
        except Exception:  # noqa: BLE001 - retrieval is a bonus, never a blocker
            pass
    try:
        out = await chat(TUTOR_SYSTEM, json.dumps({"target": target, "heard": heard, "missing_words": d["missing"], "extra_words": d["extra"], **ctx}, ensure_ascii=False))
        out = " ".join(out.split())
        if good_hint(out, target, d):
            return {"hint": out, "engine": config.LLM_MODEL}
        return {"hint": base, "engine": "rules"}
    except Exception:  # noqa: BLE001
        return {"hint": base, "engine": "rules"}

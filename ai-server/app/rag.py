import json
import re
import unicodedata
from functools import lru_cache

import numpy as np

from . import config
from .models import embed

LANGS = ("en", "ml", "hi", "ta")


@lru_cache(maxsize=1)
def phrases() -> list[dict]:
    with open(config.PHRASEBANK_PATH, encoding="utf-8") as f:
        data = json.load(f)
    return data if isinstance(data, list) else data.get("phrases", [])


def number_signature(text: str) -> tuple[str, ...]:
    """Digits in any script (Latin, Malayalam, Devanagari, Tamil) as plain digit strings, in order."""
    out = []
    for run in re.findall(r"\d+", text):
        out.append("".join(str(unicodedata.digit(c)) for c in run).lstrip("0") or "0")
    return tuple(out)


class Index:
    def __init__(self):
        self.entries: list[tuple[int, str, str]] = []  # (phrase index, lang, text)
        for i, p in enumerate(phrases()):
            for lang in LANGS:
                if p.get(lang):
                    self.entries.append((i, lang, p[lang]))
        self.matrix = embed.embed([e[2] for e in self.entries], "passage")

    def search(self, query: str, lang: str | None, k: int, trade: str | None):
        q = embed.embed([query], "query")[0]
        scores = self.matrix @ q
        order = np.argsort(-scores)
        seen, results = set(), []
        for idx in order:
            pi, elang, _ = self.entries[idx]
            p = phrases()[pi]
            if lang and elang != lang:
                continue
            if trade and p["trade"] not in (trade, "common"):
                continue
            if pi in seen:
                continue
            seen.add(pi)
            results.append({"id": p["id"], "trade": p["trade"], "score": round(float(scores[idx]), 4), "matched_lang": elang,
                            "text": {l: p.get(l, "") for l in LANGS}})
            if len(results) >= k:
                break
        return results


_index: Index | None = None


def index() -> Index:
    global _index
    if _index is None:
        _index = Index()
    return _index


def loaded() -> bool:
    return _index is not None


def retrieve(query: str, lang: str | None = None, k: int = 3, trade: str | None = None) -> list[dict]:
    return index().search(query, lang, k, trade)


def reviewed_match(query: str, source: str, target: str, trade: str | None) -> dict | None:
    """Return a human-reviewed translation if the sentence is a near-copy of a phrase-bank entry with the SAME numbers."""
    hits = retrieve(query, lang=source, k=1, trade=trade)
    if not hits:
        return None
    top = hits[0]
    if top["score"] < config.RAG_REVIEWED_THRESHOLD:
        return None
    if number_signature(query) != number_signature(top["text"][source]):
        return None  # same words, different price: never reuse a reviewed sentence
    out = top["text"].get(target)
    return {"id": top["id"], "score": top["score"], "text": out} if out else None

import hashlib

import numpy as np

from .. import config
from .common import Lazy, pick_device


def _fake_vec(text: str, dim: int = 256) -> np.ndarray:
    """Character-trigram hashing: near-identical sentences land close together. Test stand-in only."""
    t = f"  {text.lower()}  "
    v = np.zeros(dim, dtype=np.float32)
    for i in range(len(t) - 2):
        h = int(hashlib.md5(t[i : i + 3].encode()).hexdigest(), 16) % dim
        v[h] += 1.0
    n = np.linalg.norm(v)
    return v / n if n else v


def _load_real():
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(config.EMBED_MODEL, device=pick_device(), token=config.HF_TOKEN)


_model = Lazy(_load_real)


def loaded() -> bool:
    return config.FAKE_MODELS or _model.loaded


def embed(texts: list[str], kind: str = "passage") -> np.ndarray:
    """Unit-length vectors, so a dot product is cosine similarity. e5 models want a 'query: ' / 'passage: ' prefix."""
    if config.FAKE_MODELS:
        return np.stack([_fake_vec(t) for t in texts])
    m = _model.get()
    out = m.encode([f"{kind}: {t}" for t in texts], normalize_embeddings=True, convert_to_numpy=True)
    return out.astype(np.float32)

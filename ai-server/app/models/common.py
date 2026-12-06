import threading

# Languages the app uses, mapped to each model family's own code.
INDICTRANS = {"en": "eng_Latn", "ml": "mal_Mlym", "hi": "hin_Deva", "ta": "tam_Taml"}
CONFORMER = {"ml": "ml", "hi": "hi", "ta": "ta"}

_lock = threading.Lock()


def pick_device() -> str:
    try:
        import torch

        return "cuda" if torch.cuda.is_available() else "cpu"
    except Exception:  # torch not installed: only fake mode can run
        return "cpu"


class Lazy:
    """Load a heavy model on first use, once, thread-safely. Failures are remembered so we do not retry each request."""

    def __init__(self, loader):
        self._loader = loader
        self._value = None
        self.error: str | None = None

    @property
    def loaded(self) -> bool:
        return self._value is not None

    def get(self):
        if self._value is not None:
            return self._value
        with _lock:
            if self._value is None:
                try:
                    self._value = self._loader()
                    self.error = None
                except Exception as e:  # noqa: BLE001 - surface any load failure as a clean 503
                    self.error = f"{type(e).__name__}: {e}"
                    raise
        return self._value

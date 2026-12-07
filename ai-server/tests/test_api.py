import pytest
from fastapi.testclient import TestClient

from app import rag
from app.main import app

client = TestClient(app)


def test_health_lists_every_service_and_says_fake():
    r = client.get("/health").json()
    assert r["ok"] and r["fake"]
    assert set(r["services"]) == {"asr", "mt", "tts", "rag", "llm"}


def test_translate_uses_reviewed_phrase_for_near_copy_with_same_numbers():
    r = client.post("/translate", json={"text": "The price is 400 rupees per kilo", "source": "en", "target": "hi", "trade": "fish"}).json()
    assert r["reviewed"] and r["engine"] == "reviewed-phrase"
    assert "400" in r["text"] and r["phrase_id"] == "fish-5"


def test_translate_never_reuses_a_reviewed_sentence_with_a_different_number():
    r = client.post("/translate", json={"text": "The price is 450 rupees per kilo", "source": "en", "target": "hi", "trade": "fish"}).json()
    assert not r["reviewed"]
    assert r["engine"] == "fake" and "450" in r["text"]


def test_translate_falls_through_to_the_model_for_new_sentences():
    r = client.post("/translate", json={"text": "Do you have change for five hundred", "source": "en", "target": "ml"}).json()
    assert not r["reviewed"] and r["text"].startswith("[fake mt en>ml]")
    assert len(r["grounding"]) == 3


def test_translate_malayalam_to_hindi_is_one_step_not_a_pivot():
    r = client.post("/translate", json={"text": "ഇന്ന് മഴയാണ്", "source": "ml", "target": "hi"}).json()
    assert r["text"].startswith("[fake mt ml>hi]")


def test_unsupported_language_is_rejected():
    assert client.post("/translate", json={"text": "hi", "source": "xx", "target": "ml"}).status_code == 422


def test_retrieve_finds_the_matching_phrase_in_any_language():
    r = client.post("/retrieve", json={"query": "यह मछली ताज़ी है।", "k": 2}).json()["results"]
    assert r[0]["id"] == "fish-3"
    assert r[0]["text"]["ml"]


def test_retrieve_respects_trade_filter():
    r = client.post("/retrieve", json={"query": "Hello, welcome.", "lang": "en", "k": 5, "trade": "salon"}).json()["results"]
    assert r and all(x["trade"] in ("salon", "common") for x in r)


def test_asr_accepts_audio_and_returns_text():
    r = client.post("/asr", files={"file": ("a.webm", b"x" * 4000, "audio/webm")}, data={"lang": "ml"}).json()
    assert r["lang"] == "ml" and r["text"].startswith("[fake asr ml]")


def test_asr_rejects_empty_upload():
    assert client.post("/asr", files={"file": ("a.webm", b"", "audio/webm")}, data={"lang": "ml"}).status_code == 422


def test_tts_returns_a_playable_wav():
    r = client.post("/tts", json={"text": "hello", "lang": "en"})
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav" and r.content[:4] == b"RIFF"


def test_moderate_second_opinion():
    assert client.post("/moderate", json={"text": "fake-bad words", "lang": "en"}).json()["flag"] is True
    assert client.post("/moderate", json={"text": "How much is the fish?", "lang": "en"}).json()["flag"] is False


def test_tutor_names_the_missing_and_wrong_words():
    r = client.post("/tutor", json={"target": "What would you like?", "heard": "what food u like"}).json()
    assert "would" in r["hint"] and "you" in r["hint"]


def test_tutor_handles_silence():
    assert "could not hear" in client.post("/tutor", json={"target": "Hello", "heard": ""}).json()["hint"]


@pytest.mark.parametrize("a,b,same", [("400 रुपये", "४०० rupees", True), ("400", "450", False), ("കിലോയ്ക്ക് 400", "400 per kilo", True)])
def test_number_signature_reads_digits_in_any_script(a, b, same):
    assert (rag.number_signature(a) == rag.number_signature(b)) is same


def test_tutor_extra_words_get_a_clear_instruction():
    h = client.post("/tutor", json={"target": "Please sit.", "heard": "Please do not sit."}).json()["hint"]
    assert "Leave out" in h and "do not" in h and "Please sit." in h


def test_bad_llm_hints_are_rejected():
    from app.llm import good_hint, diff_words
    d = diff_words("Please sit.", "Please do not sit.")
    assert not good_hint('The learner should fix "Please do not sit." to "Please sit."', "Please sit.", d)
    assert not good_hint("Fix it.", "Please sit.", d)
    assert good_hint("Leave out the words do and not.", "Please sit.", d)

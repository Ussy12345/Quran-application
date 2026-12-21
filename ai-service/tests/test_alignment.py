"""Tests use ordinary (non-Quranic) Arabic sentences. The Quran text is never typed from memory."""
from app.alignment.aligner import align, build_reference
from app.alignment.normalize import normalize_word
from app.feedback.builder import asr_confidence, build, tier

REF_TEXT = {1: "ذَهَبَ الْوَلَدُ إِلَى الْمَدْرَسَةِ صَبَاحًا", 2: "وَقَرَأَ كِتَابًا جَمِيلًا هُنَاكَ"}


def ref():
    return build_reference(REF_TEXT)


def kinds(ops):
    return [o.kind for o in ops]


def test_normalize_strips_marks_and_unifies_letters():
    assert normalize_word("إِلَى") == "الي"
    assert normalize_word("الْمَدْرَسَةِ") == "المدرسه"


def test_perfect_match_has_no_findings():
    b = build(ref(), "ذهب الولد الى المدرسة صباحا وقرأ كتابا جميلا هناك".split(), 0.9)
    assert b.passage_identified and b.findings == []


def test_missing_word_is_found_with_expected_text():
    b = build(ref(), "ذهب الولد المدرسة صباحا وقرأ كتابا جميلا هناك".split(), 0.9)
    f = b.findings
    assert len(f) == 1 and f[0]["kind"] == "missing"
    assert f[0]["ayah"] == 1 and f[0]["expected"] == "إِلَى"
    assert f[0]["tier"] == "high"


def test_substitution_is_found():
    b = build(ref(), "ذهب الولد الى المدرسة صباحا وقرأ كتابا جديدا هناك".split(), 0.9)
    assert [x["kind"] for x in b.findings] == ["substituted"]
    assert b.findings[0]["ayah"] == 2 and b.findings[0]["word_index"] == 2


def test_extra_and_repeated_words():
    ops = align(ref(), "ذهب الولد الولد الى المدرسة صباحا وقرأ كتابا جميلا هناك".split())
    assert "repeated" in kinds(ops)
    ops = align(ref(), "ذهب الولد الى فجأة المدرسة صباحا وقرأ كتابا جميلا هناك".split())
    assert "extra" in kinds(ops)


def test_swapped_words_are_reported_as_order():
    ops = align(ref(), "ذهب الولد المدرسة الى صباحا وقرأ كتابا جميلا هناك".split())
    assert "order" in kinds(ops)


def test_unrelated_speech_is_not_identified():
    b = build(ref(), "هذا كلام مختلف تماما عن النص المطلوب اليوم".split(), 0.9)
    assert not b.passage_identified and b.findings == []


def test_stopping_early_is_a_note_not_many_errors():
    b = build(ref(), "ذهب الولد الى المدرسة صباحا".split(), 0.9)
    assert b.passage_identified
    assert b.findings == []
    assert any("stopped early" in n for n in b.notes)


def test_unclear_audio_flags_nothing():
    b = build(ref(), "ذهب الولد المدرسة صباحا وقرأ كتابا جميلا هناك".split(), 0.2)
    assert b.findings == []
    assert any("unclear" in n for n in b.notes)


def test_medium_and_low_confidence_wording():
    b = build(ref(), "ذهب الولد المدرسة صباحا وقرأ كتابا جميلا هناك".split(), 0.7)
    assert b.findings[0]["tier"] == "medium" and "repeat" in b.findings[0]["message"]
    b = build(ref(), "ذهب الولد المدرسة صباحا وقرأ كتابا جميلا هناك".split(), 0.45)
    assert b.findings[0]["tier"] == "low"


def test_tajweed_is_never_claimed():
    b = build(ref(), "ذهب الولد الى المدرسة صباحا وقرأ كتابا جميلا هناك".split(), 0.9)
    assert any("Tajweed" in n and "not assessed" in n for n in b.notes)


def test_asr_confidence_defaults_and_bounds():
    assert asr_confidence(None) == 0.6
    assert 0 < asr_confidence([{"avg_logprob": -0.2}]) < 1
    assert asr_confidence([{"avg_logprob": -0.1, "no_speech_prob": 0.9}]) < 0.5
    assert tier(0.8) == "high" and tier(0.6) == "medium" and tier(0.1) == "low"

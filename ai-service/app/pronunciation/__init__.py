"""Pronunciation / Tajweed assessment.

DELIBERATELY NOT IMPLEMENTED. General speech recognition cannot judge articulation points,
madd lengths, ghunnah, qalqalah, idgham and similar rules. Accurate Tajweed assessment needs a
dedicated phoneme-level model and validation by qualified Quran teachers. Until that exists,
this module reports that fact instead of inventing a score.
"""


def assess_pronunciation(*_args, **_kwargs) -> dict:
    return {
        "status": "not_validated",
        "message": "Tajweed and pronunciation are not assessed by this version.",
    }

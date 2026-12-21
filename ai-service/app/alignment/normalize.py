"""Arabic normalisation used ONLY for comparing a transcript with a reference.

The reference text itself is never modified or displayed in normalised form.
"""
import re

# Harakat, Quranic annotation marks, dagger alef, tatweel.
_MARKS = re.compile(r"[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u08D3-\u08FF\u0640]")
_NON_LETTER = re.compile(r"[^\u0621-\u063A\u0641-\u064A\u0671\s]")
_MAP = str.maketrans({
    "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا",
    "ى": "ي", "ئ": "ي", "ؤ": "و", "ة": "ه",
})


def normalize_word(word: str) -> str:
    w = _MARKS.sub("", word)
    w = w.translate(_MAP)
    return _NON_LETTER.sub("", w).strip()


def tokenize(text: str) -> list[str]:
    """Split on whitespace, keeping the original (diacritised) tokens."""
    return [t for t in text.split() if normalize_word(t)]

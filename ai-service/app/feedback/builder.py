"""Turns alignment operations into user-facing findings with honest confidence tiers."""
import math
from dataclasses import dataclass

from app.alignment.aligner import Op, RefWord, align

HIGH, MEDIUM = 0.75, 0.5
MIN_COVERAGE = 0.35        # below this we cannot say which passage was recited
EDGE_RUN = 3               # a run of missing words at the start/end is treated as a stopped recording


def tier(c: float) -> str:
    return "high" if c >= HIGH else "medium" if c >= MEDIUM else "low"


def asr_confidence(segments: list[dict] | None) -> float:
    """Derive a 0..1 confidence from segment average log-probabilities when the provider supplies them."""
    if not segments:
        return 0.6
    vals = [s["avg_logprob"] for s in segments if isinstance(s.get("avg_logprob"), (int, float))]
    if not vals:
        return 0.6
    c = math.exp(sum(vals) / len(vals))
    quiet = [s.get("no_speech_prob", 0.0) for s in segments if isinstance(s.get("no_speech_prob"), (int, float))]
    if quiet and sum(quiet) / len(quiet) > 0.6:
        c *= 0.4
    return max(0.0, min(1.0, c))


MESSAGES = {
    "missing": "This word may have been skipped.",
    "substituted": "A different word may have been recited here.",
    "extra": "An extra word may have been added here.",
    "repeated": "This word may have been repeated.",
    "order": "Words may have been recited in a different order here.",
}


@dataclass
class Built:
    passage_identified: bool
    overall_confidence: float
    findings: list[dict]
    notes: list[str]


def build(ref: list[RefWord], heard_words: list[str], asr_conf: float) -> Built:
    notes = [
        "Tajweed (articulation, madd, ghunnah and similar rules) is not assessed.",
        "Recitations in other accepted readings (qira'at) or valid stopping choices may appear as differences.",
    ]
    if not ref:
        return Built(False, 0.0, [], notes + ["No reference text was available."])
    if not heard_words:
        return Built(False, 0.0, [], notes + ["No speech was recognised in the recording."])

    ops: list[Op] = align(ref, heard_words)
    matches = sum(1 for o in ops if o.kind == "match")
    coverage = matches / len(ref)
    overall = max(0.0, min(1.0, asr_conf * (0.4 + 0.6 * coverage)))

    if coverage < MIN_COVERAGE:
        return Built(False, overall, [], notes + ["The recitation could not be matched to the selected passage. Please check the passage and record again."])
    if asr_conf < 0.35:
        notes.append("The audio was unclear, so no individual words are flagged. Try a quieter place.")
        return Built(True, overall, [], notes)

    # Treat leading/trailing runs of missing words as a recording that started late or stopped early.
    first = next((k for k, o in enumerate(ops) if o.kind != "missing"), len(ops))
    last = next((k for k in range(len(ops) - 1, -1, -1) if ops[k].kind != "missing"), -1)
    skip: set[int] = set()
    if first >= EDGE_RUN:
        skip |= set(range(0, first))
        notes.append(f"The first {first} word(s) were not heard. The recording may have started late.")
    tail = len(ops) - 1 - last
    if tail >= EDGE_RUN:
        skip |= set(range(last + 1, len(ops)))
        notes.append(f"The last {tail} word(s) were not heard. The recording may have stopped early.")

    findings: list[dict] = []
    anchor_ayah = ref[0].ayah
    for k, o in enumerate(ops):
        if o.kind == "match" or k in skip:
            continue
        if o.ref is not None:
            anchor_ayah = o.ref.ayah
        if o.kind == "substituted":
            conf = asr_conf * (0.6 + 0.4 * (1 - o.similarity))
        elif o.kind == "missing":
            conf = asr_conf * (0.7 + 0.3 * coverage)
        elif o.kind == "order":
            conf = asr_conf * 0.65
        else:  # extra, repeated
            conf = asr_conf * 0.7
        conf = max(0.0, min(1.0, conf))
        t = tier(conf)
        msg = MESSAGES[o.kind]
        if t == "medium":
            msg += " Please repeat this part or review it."
        elif t == "low":
            msg = "The audio here was unclear, so this may not be a real mistake."
        findings.append({
            "ayah": o.ref.ayah if o.ref else anchor_ayah,
            "word_index": o.ref.index if o.ref else 0,
            "kind": o.kind,
            "expected": o.ref.text if o.ref else None,
            "heard": o.heard,
            "confidence": round(conf, 3),
            "tier": t,
            "message": msg,
        })
    return Built(True, overall, findings, notes)

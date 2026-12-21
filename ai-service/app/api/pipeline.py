import json
import uuid

from fastapi import HTTPException

from app.alignment.aligner import build_reference
from app.alignment.normalize import normalize_word
from app.config import Settings
from app.feedback.builder import asr_confidence, build, tier
from app.recognition.base import RecognitionError
from app.reference import passage_from_file


def resolve_reference(s: Settings, surah: int, start: int, end: int, client_ayahs_json: str | None) -> tuple[dict[int, str], bool, list[str]]:
    """Prefer the server's own copy of the text. Fall back to what the app sent, clearly marked as unverified."""
    notes: list[str] = []
    client: dict[int, str] | None = None
    if client_ayahs_json:
        try:
            arr = json.loads(client_ayahs_json)
            if isinstance(arr, list) and len(arr) == end - start + 1 and all(isinstance(x, str) for x in arr):
                client = {start + i: t for i, t in enumerate(arr)}
        except json.JSONDecodeError:
            pass
    if s.quran_text_path:
        server = passage_from_file(s.quran_text_path, surah, start, end)
        if server is None:
            raise HTTPException(400, "That passage is not in the server's Quran text file.")
        if client:
            same = all(
                [normalize_word(w) for w in server[a].split()] == [normalize_word(w) for w in client[a].split()]
                for a in server
            )
            if not same:
                notes.append("The text shown in the app differs from the AI service's independent copy. Results use the service copy; please report this.")
        return server, True, notes
    if client:
        return client, False, notes
    raise HTTPException(400, "No reference text was provided.")


async def run_assessment(s: Settings, recognizer, audio: bytes, filename: str, content_type: str,
                         surah: int, start: int, end: int, client_ayahs_json: str | None) -> dict:
    if not recognizer.configured:
        raise HTTPException(503, "Speech recognition is not configured on the AI service yet.")
    if not (1 <= surah <= 114) or start < 1 or end < start or end - start > 300:
        raise HTTPException(400, "Invalid passage.")
    ref_texts, verified, notes = resolve_reference(s, surah, start, end, client_ayahs_json)
    try:
        tr = await recognizer.transcribe(audio, filename, content_type)
    except RecognitionError as e:
        raise HTTPException(e.status, str(e))
    ref = build_reference(ref_texts)
    heard = tr.text.split()
    try:
        built = build(ref, heard, asr_confidence(tr.segments))
    except ValueError as e:
        raise HTTPException(400, str(e))
    return {
        "session_id": str(uuid.uuid4()),
        "passage_identified": built.passage_identified,
        "overall_confidence": round(built.overall_confidence, 3),
        "overall_tier": tier(built.overall_confidence),
        "findings": built.findings,
        "transcript": tr.text,
        "reference_verified": verified,
        "notes": notes + built.notes,
    }

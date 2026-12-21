import httpx

from app.config import Settings
from .base import RecognitionError, Transcript


class NoRecognizer:
    name = "none"
    configured = False

    async def transcribe(self, audio: bytes, filename: str, content_type: str) -> Transcript:
        raise RecognitionError("Speech recognition is not configured. Set ASR_PROVIDER and its credentials on the AI service.", 503)


class OpenAICompatRecognizer:
    """Any server exposing POST {base}/audio/transcriptions (OpenAI, Groq, self-hosted Whisper, etc.).

    Quality for Quranic Arabic depends entirely on the model behind the endpoint. A general Whisper model
    is only a starting point; a Quran-tuned model served behind the same API is strongly recommended.
    """
    name = "openai_compat"

    def __init__(self, s: Settings):
        self.s = s
        self.configured = bool(s.asr_api_key)

    async def transcribe(self, audio: bytes, filename: str, content_type: str) -> Transcript:
        if not self.configured:
            raise RecognitionError("ASR_API_KEY is not set on the AI service.", 503)
        try:
            async with httpx.AsyncClient(timeout=90) as c:
                r = await c.post(
                    f"{self.s.asr_base_url}/audio/transcriptions",
                    headers={"Authorization": f"Bearer {self.s.asr_api_key}"},
                    files={"file": (filename, audio, content_type)},
                    data={"model": self.s.asr_model, "language": "ar", "response_format": "verbose_json"},
                )
        except httpx.HTTPError as e:
            raise RecognitionError(f"The speech recognition provider could not be reached: {e}") from e
        if r.status_code >= 400:
            raise RecognitionError(f"The speech recognition provider returned {r.status_code}.")
        j = r.json()
        return Transcript(text=j.get("text", ""), segments=j.get("segments") or [])


def make_recognizer(s: Settings):
    if s.asr_provider == "openai_compat":
        return OpenAICompatRecognizer(s)
    return NoRecognizer()

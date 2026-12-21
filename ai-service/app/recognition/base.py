from dataclasses import dataclass, field
from typing import Protocol


class RecognitionError(Exception):
    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


@dataclass
class Transcript:
    text: str
    segments: list[dict] = field(default_factory=list)


class Recognizer(Protocol):
    name: str
    configured: bool

    async def transcribe(self, audio: bytes, filename: str, content_type: str) -> Transcript: ...

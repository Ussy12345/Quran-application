import os
from dataclasses import dataclass


def _bool(name: str, default: bool) -> bool:
    v = os.environ.get(name)
    return default if v is None or v == "" else v.lower() in ("1", "true", "yes")


@dataclass(frozen=True)
class Settings:
    asr_provider: str
    asr_base_url: str
    asr_api_key: str
    asr_model: str
    quran_text_path: str
    supabase_url: str
    supabase_anon_key: str
    supabase_jwt_secret: str
    auth_required: bool
    cors_origins: list[str]
    max_upload_bytes: int
    rate_limit_per_minute: int


def load_settings() -> Settings:
    e = os.environ.get
    return Settings(
        asr_provider=(e("ASR_PROVIDER") or "none").lower(),
        asr_base_url=(e("ASR_BASE_URL") or "https://api.openai.com/v1").rstrip("/"),
        asr_api_key=e("ASR_API_KEY") or "",
        asr_model=e("ASR_MODEL") or "whisper-1",
        quran_text_path=e("QURAN_TEXT_PATH") or "",
        supabase_url=(e("SUPABASE_URL") or "").rstrip("/"),
        supabase_anon_key=e("SUPABASE_ANON_KEY") or "",
        supabase_jwt_secret=e("SUPABASE_JWT_SECRET") or "",
        auth_required=_bool("AUTH_REQUIRED", True),
        cors_origins=[o.strip() for o in (e("CORS_ORIGINS") or "http://localhost:5173").split(",") if o.strip()],
        max_upload_bytes=int(float(e("MAX_UPLOAD_MB") or 10) * 1024 * 1024),
        rate_limit_per_minute=int(e("RATE_LIMIT_PER_MINUTE") or 10),
    )

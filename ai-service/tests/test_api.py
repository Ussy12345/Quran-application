import io

from fastapi.testclient import TestClient

from app.main import create_app


def client(monkeypatch, **env):
    for k in ("ASR_PROVIDER", "AUTH_REQUIRED", "QURAN_TEXT_PATH", "SUPABASE_URL"):
        monkeypatch.delenv(k, raising=False)
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    return TestClient(create_app())


def test_health_reports_unconfigured_asr(monkeypatch):
    c = client(monkeypatch)
    j = c.get("/health").json()
    assert j["status"] == "ok" and j["asr_configured"] is False


def test_requires_auth_by_default(monkeypatch):
    c = client(monkeypatch)
    r = c.post("/v1/assess", files={"audio": ("a.webm", io.BytesIO(b"x" * 2000), "audio/webm")}, data={"surah": 1, "from_ayah": 1, "to_ayah": 1})
    assert r.status_code == 401


def test_refuses_honestly_without_asr(monkeypatch):
    c = client(monkeypatch, AUTH_REQUIRED="false")
    r = c.post("/v1/assess", files={"audio": ("a.webm", io.BytesIO(b"x" * 2000), "audio/webm")},
               data={"surah": 1, "from_ayah": 1, "to_ayah": 1, "reference_ayahs": '["نص"]'})
    assert r.status_code == 503
    assert "not configured" in r.json()["detail"]


def test_rejects_bad_audio_type(monkeypatch):
    c = client(monkeypatch, AUTH_REQUIRED="false")
    r = c.post("/v1/assess", files={"audio": ("a.txt", io.BytesIO(b"x" * 2000), "text/plain")}, data={"surah": 1, "from_ayah": 1, "to_ayah": 1})
    assert r.status_code == 415

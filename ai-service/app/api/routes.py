import json

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect

from app.api.pipeline import run_assessment
from app.api.security import plan_allows, rate_limit, record_session, verify_user
from app.config import Settings
from app.recognition.providers import make_recognizer

ALLOWED_TYPES = ("audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/m4a", "video/webm")


def make_router(s: Settings) -> APIRouter:
    r = APIRouter()
    recognizer = make_recognizer(s)

    def bearer(request: Request) -> str | None:
        h = request.headers.get("authorization", "")
        return h[7:] if h.lower().startswith("bearer ") else None

    @r.get("/health")
    def health():
        return {
            "status": "ok",
            "asr_configured": recognizer.configured,
            "reference_source": "server_file" if s.quran_text_path else "client_supplied",
        }

    @r.post("/v1/assess")
    async def assess(
        request: Request,
        audio: UploadFile = File(...),
        surah: int = Form(...),
        from_ayah: int = Form(...),
        to_ayah: int = Form(...),
        reference_ayahs: str | None = Form(None),
    ):
        token = bearer(request)
        claims = verify_user(token, s)
        rate_limit((claims or {}).get("sub") or (request.client.host if request.client else "anon"), s)
        if claims and token and not await plan_allows(token, s):
            raise HTTPException(402, "You have used today's free AI assessments. Upgrade for more, or try again tomorrow.")
        ctype = (audio.content_type or "").split(";")[0]
        if ctype not in ALLOWED_TYPES:
            raise HTTPException(415, "Unsupported audio format.")
        data = await audio.read(s.max_upload_bytes + 1)
        if len(data) > s.max_upload_bytes:
            raise HTTPException(413, "Recording too large.")
        if len(data) < 1000:
            raise HTTPException(400, "The recording is empty.")

        result = await run_assessment(s, recognizer, data, audio.filename or "audio.webm", audio.content_type or "audio/webm",
                                      surah, from_ayah, to_ayah, reference_ayahs)
        # `data` goes out of scope here: audio is never written to disk or kept.
        if claims and token:
            sid = await record_session(token, s, claims["sub"], {
                "surah": surah, "from_ayah": from_ayah, "to_ayah": to_ayah,
                "overall_confidence": result["overall_confidence"], "overall_tier": result["overall_tier"],
                "reference_verified": result["reference_verified"],
            }, result["findings"])
            if sid:
                result["session_id"] = sid
            else:
                result["notes"].append("This session could not be recorded for your daily allowance.")
        return result

    @r.websocket("/v1/stream")
    async def stream(ws: WebSocket):
        """Protocol: send JSON {token, surah, from_ayah, to_ayah, reference_ayahs}, then binary audio chunks, then the text 'end'."""
        await ws.accept()
        try:
            head = json.loads(await ws.receive_text())
            token = head.get("token")
            claims = verify_user(token, s)
            rate_limit((claims or {}).get("sub") or "ws", s)
            if claims and token and not await plan_allows(token, s):
                await ws.send_json({"error": "Daily free allowance used.", "status": 402})
                return await ws.close()
            buf = bytearray()
            while True:
                msg = await ws.receive()
                if msg.get("bytes"):
                    buf += msg["bytes"]
                    if len(buf) > s.max_upload_bytes:
                        await ws.send_json({"error": "Recording too large.", "status": 413})
                        return await ws.close()
                elif msg.get("text") == "end":
                    break
            result = await run_assessment(s, recognizer, bytes(buf), "stream.webm", "audio/webm",
                                          int(head["surah"]), int(head["from_ayah"]), int(head["to_ayah"]),
                                          json.dumps(head.get("reference_ayahs")) if head.get("reference_ayahs") else None)
            await ws.send_json(result)
            await ws.close()
        except HTTPException as e:
            await ws.send_json({"error": e.detail, "status": e.status_code})
            await ws.close()
        except (WebSocketDisconnect, KeyError, ValueError, json.JSONDecodeError):
            await ws.close()

    return r

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import make_router
from app.config import load_settings


def create_app() -> FastAPI:
    s = load_settings()
    app = FastAPI(title="Quran Hifz AI - recitation service", version="0.1.0")
    app.add_middleware(CORSMiddleware, allow_origins=s.cors_origins, allow_methods=["GET", "POST"], allow_headers=["authorization", "content-type"])
    app.include_router(make_router(s))
    return app


app = create_app()

import logging
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.schemas import ChatRequest, ChatResponse, HealthResponse
from app.services.gemini import generate_reply
from app.services.providers import generate_provider_reply
from app.services.secure_store import (
    SecureStoreError, delete_credentials, get_credentials, save_credentials, verify_user,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
settings = get_settings()

app = FastAPI(title=settings.app_name, description="Nexora AI Chat with secure account-based provider settings.", version="2.0.0")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/", include_in_schema=False)
async def home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/config", tags=["System"])
async def public_config():
    return {"supabase_url": settings.supabase_url, "supabase_publishable_key": settings.supabase_publishable_key,
            "supabase_configured": bool(settings.supabase_url and settings.supabase_publishable_key)}


@app.get("/api/health", response_model=HealthResponse, tags=["System"])
async def health() -> HealthResponse:
    return HealthResponse(app=settings.app_name, ai_configured=bool(settings.gemini_api_key))


def current_user(authorization: Annotated[str | None, Header()] = None):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Sign in to use your saved AI provider.")
    try:
        return verify_user(authorization[7:])
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except SecureStoreError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/provider", tags=["AI provider"])
async def read_provider(user=Depends(current_user)):
    try:
        credentials = await run_in_threadpool(get_credentials, user["id"])
        if not credentials:
            return {"configured": False, "provider": None, "model": None, "has_api_key": False}
        return {"configured": True, "provider": credentials["provider"], "model": credentials["model"], "has_api_key": True,
                "updated_at": credentials.get("updated_at")}
    except SecureStoreError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.put("/api/provider", tags=["AI provider"])
async def write_provider(payload: dict, user=Depends(current_user)):
    provider = payload.get("provider")
    model = str(payload.get("model", "")).strip()
    api_key = str(payload.get("api_key", "")).strip()
    base_url = str(payload.get("base_url", "")).strip() or None
    allowed = {"gemini", "openai", "anthropic", "openai_compatible"}
    if provider not in allowed or not model or len(model) > 120 or not api_key or len(api_key) > 500:
        raise HTTPException(status_code=422, detail="Choose a provider, model, and valid API key.")
    if provider == "openai_compatible":
        if not base_url or not base_url.startswith("https://"):
            raise HTTPException(status_code=422, detail="Custom compatible API requires an HTTPS base URL.")
    else:
        base_url = None
    try:
        await run_in_threadpool(save_credentials, user["id"], provider, model, api_key, base_url)
        return {"saved": True, "provider": provider, "model": model, "has_api_key": True}
    except SecureStoreError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.delete("/api/provider", tags=["AI provider"])
async def remove_provider(user=Depends(current_user)):
    try:
        await run_in_threadpool(delete_credentials, user["id"])
        return {"deleted": True}
    except SecureStoreError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.post("/api/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(payload: ChatRequest, user=Depends(current_user)) -> ChatResponse:
    try:
        credentials = await run_in_threadpool(get_credentials, user["id"])
        if not credentials:
            raise HTTPException(status_code=400, detail="Add your AI provider and API key in Settings before chatting.")
        reply = await run_in_threadpool(generate_provider_reply, credentials, payload.messages)
        return ChatResponse(reply=reply, model=credentials["model"])
    except HTTPException:
        raise
    except SecureStoreError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("AI provider request failed")
        detail = "The AI provider request failed. Check your API key, model name, and provider limits."
        raise HTTPException(status_code=502, detail=detail) from exc

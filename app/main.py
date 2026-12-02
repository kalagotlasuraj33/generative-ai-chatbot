import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.schemas import ChatRequest, ChatResponse, HealthResponse
from app.services.providers import generate_provider_reply

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description="Nexora AI Chat with bring-your-own-provider API keys.",
    version="3.0.0",
)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/", include_in_schema=False)
async def home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health", response_model=HealthResponse, tags=["System"])
async def health() -> HealthResponse:
    return HealthResponse(app=settings.app_name, ai_configured=True)


@app.post("/api/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(payload: ChatRequest) -> ChatResponse:
    if payload.provider == "openai_compatible":
        if not payload.base_url or not payload.base_url.startswith("https://"):
            raise HTTPException(status_code=422, detail="Custom compatible APIs require an HTTPS base URL.")
    credentials = {
        "provider": payload.provider,
        "model": payload.model,
        "api_key": payload.api_key,
        "base_url": payload.base_url,
    }
    try:
        reply = await run_in_threadpool(generate_provider_reply, credentials, payload.messages)
        return ChatResponse(reply=reply, model=payload.model)
    except Exception as exc:
        logger.exception("AI provider request failed")
        detail = "The AI provider request failed. Check your API key, model name, and provider limits."
        raise HTTPException(status_code=502, detail=detail) from exc

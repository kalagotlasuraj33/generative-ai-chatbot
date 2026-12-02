import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.schemas import ChatRequest, ChatResponse, HealthResponse
from app.services.gemini import generate_reply

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description="A conversational AI chat application powered by Google's Gemini API.",
    version="1.0.0",
)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/", include_in_schema=False)
async def home() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health", response_model=HealthResponse, tags=["System"])
async def health() -> HealthResponse:
    return HealthResponse(
        app=settings.app_name,
        ai_configured=bool(settings.gemini_api_key),
    )


@app.post("/api/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(payload: ChatRequest) -> ChatResponse:
    if not settings.gemini_api_key:
        raise HTTPException(
            status_code=503,
            detail="AI is not configured yet. Add your Gemini API key to the .env file and restart the server.",
        )

    try:
        reply = await run_in_threadpool(generate_reply, payload.messages)
        return ChatResponse(reply=reply, model=settings.gemini_model)
    except RuntimeError as exc:
        logger.warning("Chat request could not be completed: %s", exc)
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Gemini request failed")
        raise HTTPException(
            status_code=502,
            detail="Nexora could not reach the AI service. Please try again in a moment.",
        ) from exc

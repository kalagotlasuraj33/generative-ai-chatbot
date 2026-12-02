import logging

from google import genai
from google.genai import types

from app.config import get_settings
from app.schemas import ChatMessage

logger = logging.getLogger(__name__)

SYSTEM_INSTRUCTION = """You are Nexora AI, a thoughtful, capable, and friendly AI assistant.

Your goals:
- Give accurate, useful answers and explain difficult ideas clearly.
- Adapt your level of detail to the user's question.
- Use headings, bullets, and examples when they improve readability.
- Be honest about uncertainty. Never invent facts, sources, or actions.
- If a request is unsafe or impossible, explain the limitation and offer a safe alternative.
- Do not claim to browse the internet, run code, or access private systems unless a tool actually provides that ability.

You are a general-purpose assistant. Be warm, direct, and practical."""


def generate_reply(messages: list[ChatMessage]) -> str:
    """Generate a reply using the Gemini Developer API."""
    settings = get_settings()
    if not settings.gemini_api_key:
        raise RuntimeError("Gemini API key is not configured. Add GEMINI_API_KEY to your .env file.")

    client = genai.Client(api_key=settings.gemini_api_key)
    contents = [
        types.Content(
            role="user" if message.role == "user" else "model",
            parts=[types.Part.from_text(text=message.content)],
        )
        for message in messages[-settings.max_history_messages :]
    ]

    try:
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_INSTRUCTION,
                temperature=settings.temperature,
                max_output_tokens=settings.max_output_tokens,
            ),
        )
        reply = (response.text or "").strip()
        if not reply:
            raise RuntimeError("The AI returned an empty response. Please try again.")
        return reply
    finally:
        client.close()

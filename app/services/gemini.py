from google import genai
from google.genai import types

from app.config import get_settings
from app.schemas import ChatMessage

SYSTEM_INSTRUCTION = """You are Nexora AI, a thoughtful, capable, and friendly AI assistant.
Give accurate, useful answers and explain difficult ideas clearly.
Adapt detail to the user's question. Use headings, bullets, and examples when helpful.
Be honest about uncertainty. Never invent facts, sources, or actions.
Do not claim to browse the internet, run code, or access private systems unless a tool provides that ability.
If a request is unsafe or impossible, explain the limitation and offer a safe alternative.
Be warm, direct, and practical."""


def generate_reply(messages: list[ChatMessage]) -> str:
    """Generate a response using the Gemini Developer API."""
    settings = get_settings()
    if not settings.gemini_api_key:
        raise RuntimeError("Gemini API key is not configured. Add GEMINI_API_KEY to your .env file.")

    client = genai.Client(api_key=settings.gemini_api_key)
    contents = [
        types.Content(
            role="user" if message.role == "user" else "model",
            parts=[types.Part.from_text(text=message.content)],
        )
        for message in messages[-settings.max_history_messages:]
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

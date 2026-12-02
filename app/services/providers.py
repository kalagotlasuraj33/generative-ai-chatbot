import httpx

from app.config import get_settings
from app.schemas import ChatMessage
from app.services.gemini import SYSTEM_INSTRUCTION


def generate_provider_reply(credentials: dict, messages: list[ChatMessage]) -> str:
    provider = credentials["provider"]
    model = credentials["model"]
    api_key = credentials["api_key"]
    history = [{"role": m.role, "content": m.content} for m in messages[-get_settings().max_history_messages:]]
    timeout = httpx.Timeout(60.0, connect=15.0)

    if provider == "gemini":
        contents = [{"role": "user" if m["role"] == "user" else "model", "parts": [{"text": m["content"]}]} for m in history]
        response = httpx.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            headers={"x-goog-api-key": api_key},
            json={"systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION}]}, "contents": contents,
                  "generationConfig": {"temperature": get_settings().temperature, "maxOutputTokens": get_settings().max_output_tokens}},
            timeout=timeout,
        )
        response.raise_for_status()
        data = response.json()
        text = "".join(p.get("text", "") for p in data["candidates"][0]["content"]["parts"])
    elif provider in ("openai", "openai_compatible"):
        base = (credentials.get("base_url") or "https://api.openai.com/v1").rstrip("/")
        response = httpx.post(
            f"{base}/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={"model": model, "messages": [{"role": "system", "content": SYSTEM_INSTRUCTION}, *history],
                  "temperature": get_settings().temperature, "max_tokens": get_settings().max_output_tokens},
            timeout=timeout,
        )
        response.raise_for_status()
        text = response.json()["choices"][0]["message"]["content"]
    elif provider == "anthropic":
        response = httpx.post(
            "https://api.anthropic.com/v1/messages",
            headers={"x-api-key": api_key, "anthropic-version": "2023-06-01"},
            json={"model": model, "system": SYSTEM_INSTRUCTION, "messages": history,
                  "max_tokens": get_settings().max_output_tokens, "temperature": get_settings().temperature},
            timeout=timeout,
        )
        response.raise_for_status()
        text = "".join(part.get("text", "") for part in response.json().get("content", []) if part.get("type") == "text")
    else:
        raise RuntimeError("Unsupported AI provider.")
    if not isinstance(text, str) or not text.strip():
        raise RuntimeError("The AI provider returned an empty response.")
    return text.strip()

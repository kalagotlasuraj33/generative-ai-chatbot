# Nexora AI Chat

A responsive multi-provider AI workspace built with **FastAPI** and vanilla **HTML, CSS, and JavaScript**.

## Features
- Simple welcome screen: enter your name, choose an AI provider, and paste an API key. No account, email, password, or login required.
- Bring your own API key: Google Gemini, OpenAI, Anthropic Claude, or another OpenAI-compatible endpoint.
- Name, provider settings, and API key are remembered in the current browser using local storage.
- Multiple conversations, browser-local chat history, theme/accent preferences, and responsive UI.
- API keys are sent to the FastAPI backend only when a chat request is made; they are not saved in the server database.

## Important API-key storage note
This no-account mode stores the API key in browser local storage so it can be reused between visits. Anyone with access to the same browser profile or browser developer tools may be able to retrieve it. Use this only on a trusted, personal device. Do not save a personal API key on a shared/public computer. For stronger account-based encrypted storage, an authenticated design is required.

## Architecture
Browser (local profile and provider settings) → FastAPI chat endpoint → selected provider API.

The backend does not persist user API keys. Use HTTPS in any deployed environment so API keys are protected in transit.

## GitHub Codespaces setup
1. Pull the latest main branch and install dependencies with: git pull --ff-only origin main && python -m pip install -r requirements.txt
2. No Supabase secrets or database setup are required for this no-login version.
3. Run the app with: uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
4. Open forwarded port 8000, enter your name, select your provider, and paste your API key.

Never commit API keys or .env files.

## API
- GET /api/health: basic app health.
- POST /api/chat: accepts provider, model, API key, optional custom base URL, and conversation messages; calls the selected provider without storing the key.

Supported providers: gemini, openai, anthropic, and openai_compatible. For custom compatible APIs, use an HTTPS base URL.

## Tests
Run pytest -q after installing pytest.

Before public production launch, add rate limiting/quotas, request-size limits, robust provider-key validation, security headers, and abuse protection.

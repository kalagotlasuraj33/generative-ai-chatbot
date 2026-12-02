# Nexora AI Chat

A polished, responsive AI chat application built with **FastAPI**, **Google's Gemini API**, and vanilla **HTML, CSS, and JavaScript**. Project 1 in the Generative AI learning path.

## Features
- Gemini-powered chat with recent-message context
- Separate conversations saved in this browser
- Create, rename, switch between, and delete chats
- Responsive interface, suggested prompts, typing indicator, and error states
- API key remains on the server; it is never sent to the browser
- Request validation, bounded history, health endpoint, and interactive API docs

> Chat history is stored in browser local storage only. It is not synchronized between devices or stored in a server database in this first version.

## Architecture
Browser (HTML/CSS/JavaScript) → FastAPI → Google Gen AI Python SDK → Gemini Developer API

## Requirements
- Python 3.10+
- Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey)

## Run in GitHub Codespaces
1. Create and activate a virtual environment:
   ```bash
   python -m venv .venv
   source .venv/bin/activate
   ```
2. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Create your local environment file:
   ```bash
   cp .env.example .env
   ```
4. Add your Gemini API key to `.env`. **Never commit this file or paste the key into source code.**
5. Start the app:
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```
6. Open forwarded port 8000 in the Codespaces Ports tab. API documentation is at `/docs`.

## Environment variables
| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | — | Required Gemini Developer API key |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model identifier |
| `APP_ENVIRONMENT` | `development` | Environment label |

## API
- `GET /api/health`: reports app status and whether an API key is configured; never returns the key.
- `POST /api/chat`: accepts `{"messages":[{"role":"user","content":"Hello"}]}` and returns `{"reply":"...","model":"gemini-2.5-flash"}`.

The API accepts up to 20 recent messages, with a 12,000-character limit per message. The latest message must be from the user.

## Tests
```bash
pip install pytest httpx
pytest -q
```

## Deployment
Deploy to a Python-compatible host (such as Render, Railway, or a container platform). Configure `GEMINI_API_KEY` in the host's secret/environment settings and run:
```bash
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```
Do not upload `.env`. Before a public production launch, add authentication, persistent database-backed chat storage, per-user rate limiting, and monitoring.

## Learning outcomes
This project demonstrates the core Generative AI app pattern: browser UI, backend API, model SDK, system instructions, conversation context, secret management, validation, and deployment. The next project can build on this foundation for voice input/output and an AI calling agent.

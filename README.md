# Nexora AI Chat

A responsive multi-provider AI workspace built with **FastAPI**, **Supabase Auth**, encrypted server-side credential storage, and vanilla **HTML, CSS, and JavaScript**.

## Features
- Supabase email/password sign-up, sign-in, persistent sessions, and sign-out
- Bring your own API key: Google Gemini, OpenAI, Anthropic Claude, or another OpenAI-compatible endpoint
- API keys are encrypted with Fernet before storage and are never returned to the browser
- Provider selection and encrypted credentials persist with the user's Supabase account
- Multiple conversations, browser-local chat history, theme/accent preferences, and responsive UI
- Backend verifies Supabase access tokens before reading or changing account credentials

## Architecture
Browser (Supabase Auth JS) → FastAPI (validates Supabase session) → encrypted credential row in Supabase Postgres → selected provider API.

The Supabase service-role secret and encryption key are backend-only. The browser receives only the Supabase publishable key.

## Required environment variables
| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Nexora Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Public Supabase publishable key used by the browser |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase secret key for database access |
| `NEXORA_CREDENTIAL_ENCRYPTION_KEY` | Server-only Fernet key used to encrypt saved provider API keys |

Optional legacy Gemini variables remain in `.env.example`, but authenticated chat uses the provider configured by each user.

## GitHub Codespaces setup
1. Pull the latest `main` branch and install dependencies:
   ```bash
   git pull --ff-only origin main
   python -m pip install -r requirements.txt
   ```
2. Add these as **Codespaces secrets** in GitHub repository Settings → Secrets and variables → Codespaces:
   - `SUPABASE_SERVICE_ROLE_KEY` — your Supabase server-side secret key
   - `NEXORA_CREDENTIAL_ENCRYPTION_KEY` — a Fernet key generated for this deployment
3. Add these as Codespaces environment variables (or local `.env` values):
   - `SUPABASE_URL=https://xfubbfyzrhbrvekhmpht.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY` — the project's publishable key
4. Restart the Codespace after changing secrets so the environment is refreshed.
5. Run:
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```
6. Open forwarded port 8000. Sign up with an email/password, then open Settings → AI provider and save your own provider/model/API key.

Never commit `.env`, service secrets, encryption keys, or provider API keys. Do not change the encryption key after users have saved credentials unless you first decrypt and re-encrypt every stored key; otherwise existing credentials cannot be recovered.

## Supabase Auth
Email/password authentication is managed by Supabase Auth. If email confirmation is enabled in the Supabase dashboard, new users must confirm their email before their first sign-in. Keep confirmation enabled for public production deployments and configure a trusted email provider.

The table migration is in `supabase/migrations/202612020001_user_ai_credentials.sql`. Row-level security is enabled and direct access by anon/authenticated roles is revoked. Only the backend service role accesses the table; stored API keys are Fernet-encrypted before insertion.

## API
- `GET /api/config`: returns only the Supabase URL and publishable key.
- `GET /api/health`: basic app health.
- `GET /api/provider`: returns provider/model metadata, never the saved API key.
- `PUT /api/provider`: validates and stores an encrypted provider key.
- `DELETE /api/provider`: removes the saved provider key.
- `POST /api/chat`: requires a valid Supabase bearer token and uses the user's saved provider.

Supported providers: `gemini`, `openai`, `anthropic`, and `openai_compatible`. For custom compatible APIs, use an HTTPS base URL.

## Tests
```bash
python -m pip install pytest
pytest -q
```

Before public production launch, add rate limiting/quotas, audit logging, robust provider-key validation, CSRF/CSP/security headers, and persistent server-side conversation storage.

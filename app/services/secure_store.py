import httpx
from cryptography.fernet import Fernet, InvalidToken

from app.config import get_settings


class SecureStoreError(RuntimeError):
    pass


def _settings():
    settings = get_settings()
    required = (settings.supabase_url, settings.supabase_service_role_key, settings.nexora_credential_encryption_key)
    if not all(required):
        raise SecureStoreError("Server credential storage is not configured. Add the Supabase server secret and Nexora encryption key.")
    return settings


def _fernet():
    settings = _settings()
    try:
        return Fernet(settings.nexora_credential_encryption_key.encode())
    except Exception as exc:
        raise SecureStoreError("Nexora encryption key is invalid. Check NEXORA_CREDENTIAL_ENCRYPTION_KEY.") from exc


def verify_user(access_token: str) -> dict:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_publishable_key:
        raise SecureStoreError("Supabase authentication is not configured.")
    response = httpx.get(
        f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
        headers={"apikey": settings.supabase_publishable_key, "Authorization": f"Bearer {access_token}"},
        timeout=12,
    )
    if response.status_code != 200:
        raise PermissionError("Your session is invalid or expired. Please sign in again.")
    user = response.json()
    if not user.get("id"):
        raise PermissionError("Could not verify your account.")
    return user


def _headers():
    settings = _settings()
    return {"apikey": settings.supabase_service_role_key, "Authorization": f"Bearer {settings.supabase_service_role_key}", "Content-Type": "application/json"}


def save_credentials(user_id: str, provider: str, model: str, api_key: str, base_url: str | None):
    settings = _settings()
    ciphertext = _fernet().encrypt(api_key.encode()).decode()
    response = httpx.post(
        f"{settings.supabase_url.rstrip('/')}/rest/v1/user_ai_credentials?on_conflict=user_id",
        headers={**_headers(), "Prefer": "resolution=merge-duplicates,return=minimal"},
        json={"user_id": user_id, "provider": provider, "model": model, "api_key_ciphertext": ciphertext, "base_url": base_url},
        timeout=15,
    )
    if response.status_code not in (200, 201, 204):
        raise SecureStoreError("Could not save your encrypted AI credentials.")
    

def get_credentials(user_id: str) -> dict | None:
    settings = _settings()
    response = httpx.get(
        f"{settings.supabase_url.rstrip('/')}/rest/v1/user_ai_credentials",
        headers=_headers(),
        params={"user_id": f"eq.{user_id}", "select": "provider,model,api_key_ciphertext,base_url,updated_at", "limit": "1"},
        timeout=12,
    )
    if response.status_code != 200:
        raise SecureStoreError("Could not load your AI provider settings.")
    rows = response.json()
    if not rows:
        return None
    row = rows[0]
    try:
        row["api_key"] = _fernet().decrypt(row.pop("api_key_ciphertext").encode()).decode()
    except (InvalidToken, ValueError) as exc:
        raise SecureStoreError("Could not decrypt saved credentials. Check that the encryption key has not changed.") from exc
    return row


def delete_credentials(user_id: str):
    settings = _settings()
    response = httpx.delete(
        f"{settings.supabase_url.rstrip('/')}/rest/v1/user_ai_credentials",
        headers=_headers(),
        params={"user_id": f"eq.{user_id}"},
        timeout=12,
    )
    if response.status_code not in (200, 204):
        raise SecureStoreError("Could not remove your saved AI provider.")

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Nexora AI Chat"
    app_environment: str = "development"
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    max_history_messages: int = 20
    max_output_tokens: int = 2048
    temperature: float = 0.7
    supabase_url: str | None = "https://xfubbfyzrhbrvekhmpht.supabase.co"
    supabase_publishable_key: str | None = "sb_publishable_Ul2d5dyb8vpTR6hW1pQjsA_PpsXg-0a"
    supabase_service_role_key: str | None = None
    nexora_credential_encryption_key: str | None = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()

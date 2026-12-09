import os
from dataclasses import dataclass

@dataclass(frozen=True)
class Settings:
    provider: str = os.getenv("SIRO_PROVIDER", "demo").strip().lower()
    ollama_url: str = os.getenv("SIRO_OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
    ollama_model: str = os.getenv("SIRO_OLLAMA_MODEL", "llama3.2")
    api_base_url: str = os.getenv("SIRO_API_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    api_key: str = os.getenv("SIRO_API_KEY", "")
    model: str = os.getenv("SIRO_MODEL", "gpt-4.1-mini")
    database_path: str = os.getenv("SIRO_DATABASE_PATH", "siro.db")

settings = Settings()

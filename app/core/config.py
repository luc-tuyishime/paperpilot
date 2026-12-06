"""Application settings, read from environment variables (or a .env file).

Every setting has a safe default so the app runs with zero configuration.
In Docker or Kubernetes we override them with environment variables,
never by editing code.
"""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="PAPERPILOT_", extra="ignore")

    app_name: str = "PaperPilot"
    environment: str = "local"  # local | docker | ci | production
    version: str = "0.5.0"

    # PostgreSQL: the source of truth for documents and their status
    database_url: str = "postgresql+psycopg://paperpilot:paperpilot@localhost:5432/paperpilot"

    # Qdrant: where the chunk vectors live
    qdrant_url: str = "http://localhost:6333"
    qdrant_api_key: SecretStr | None = None  # needed for Qdrant Cloud, not for local Docker
    qdrant_collection: str = "chunks"

    # Embeddings: "ollama" (local, free, needs ~1 GB RAM) or "gemini" (API, for free cloud hosts).
    # Vectors from two models can't be compared: each provider needs its own Qdrant collection.
    embed_provider: Literal["ollama", "gemini"] = "ollama"
    ollama_url: str = "http://localhost:11434"
    embed_model: str = "nomic-embed-text"
    gemini_embed_model: str = "gemini-embedding-001"
    embed_dimension: int = 768  # Gemini can shorten its vectors; 768 keeps them small
    embed_batch_size: int = 32

    # Chunking (in characters). ~1000 chars ≈ 200-250 tokens.
    chunk_size: int = 1000
    chunk_overlap: int = 150

    # Where uploaded PDFs are stored on disk
    upload_dir: Path = Path("data/uploads")

    # LLM that writes the answers: "gemini" (free tier, fast) or "ollama" (local, offline)
    llm_provider: Literal["gemini", "ollama"] = "gemini"
    gemini_api_key: SecretStr | None = None  # SecretStr: never printed in logs or errors
    gemini_model: str = "gemini-3.8-flash"  # model names change: check your key's list
    ollama_chat_model: str = "llama3.2:3b"
    llm_temperature: float = 0.1  # low = factual, repeatable answers

    # Retrieval for RAG
    retrieval_top_k: int = 6  # how many chunks go into the prompt
    # Chunks below this cosine score are ignored. If none pass -> "I don't know" with no LLM call.
    # Tune it with the evaluation set (Day 2), don't guess.
    min_relevance: float = 0.55

    # Agent (Day 3): max model calls per message. A guardrail against loops and runaway cost.
    agent_max_steps: int = 6

    # Public deployment
    # Browser origins allowed to call the API directly, comma-separated
    # (e.g. "https://paperpilot.vercel.app"). Empty = no CORS (local dev uses the Vite proxy).
    cors_origins: str = ""
    # Max POST requests per minute per visitor on /ask, /agent and /documents. 0 = no limit.
    rate_limit_per_minute: int = 0
    # If set, adding or changing papers needs the header X-Access-Code with this value.
    access_code: SecretStr | None = None

    @field_validator("database_url")
    @classmethod
    def _use_psycopg_driver(cls, url: str) -> str:
        """Neon, Render and Supabase give `postgresql://...`; SQLAlchemy needs the driver name."""
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix) :]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Build Settings once and reuse it (cached), so .env is read only one time."""
    return Settings()

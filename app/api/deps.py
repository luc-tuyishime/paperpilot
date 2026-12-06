"""Shared dependencies. Each one is a single place tests can override."""

import secrets
from functools import lru_cache
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from qdrant_client import QdrantClient
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.db.session import get_db, get_session_factory
from app.llm.base import LLM, LLMError
from app.llm.factory import build_llm
from app.repositories.documents import DocumentRepository
from app.services.embeddings import Embedder, build_embedder
from app.services.vector_store import VectorStore


@lru_cache
def _cached_embedder() -> Embedder:
    return build_embedder(get_settings())


def get_embedder() -> Embedder:
    try:
        return _cached_embedder()
    except LLMError as exc:  # e.g. embed_provider=gemini without a key
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc


@lru_cache
def get_vector_store() -> VectorStore:
    s = get_settings()
    key = s.qdrant_api_key.get_secret_value() if s.qdrant_api_key else None
    return VectorStore(QdrantClient(url=s.qdrant_url, api_key=key or None), s.qdrant_collection)


@lru_cache
def _cached_llm() -> LLM:
    return build_llm(get_settings())


def get_llm() -> LLM:
    try:
        return _cached_llm()
    except LLMError as exc:  # e.g. missing API key: a clear 503 instead of a crash
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc


def require_access_code(
    settings: Annotated[Settings, Depends(get_settings)],
    x_access_code: Annotated[str | None, Header()] = None,
) -> None:
    """On a public demo, only people with the code can add or change papers (it costs quota)."""
    expected = settings.access_code.get_secret_value() if settings.access_code else ""
    if not expected:
        return  # no code configured: open (local development)
    # compare_digest: same time whatever the input, so the code can't be guessed by timing
    if not x_access_code or not secrets.compare_digest(x_access_code.encode(), expected.encode()):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "This demo needs an access code to add or change papers."
        )


def get_document_repo(db: Annotated[Session, Depends(get_db)]) -> DocumentRepository:
    return DocumentRepository(db)


SettingsDep = Annotated[Settings, Depends(get_settings)]
RepoDep = Annotated[DocumentRepository, Depends(get_document_repo)]
EmbedderDep = Annotated[Embedder, Depends(get_embedder)]
StoreDep = Annotated[VectorStore, Depends(get_vector_store)]
LLMDep = Annotated[LLM, Depends(get_llm)]
SessionFactoryDep = Annotated[sessionmaker[Session], Depends(get_session_factory)]

"""Embeddings: text -> vector of numbers. Similar meaning => nearby vectors.

`Embedder` is a Protocol (an interface). The app depends on the interface, so we can
swap Ollama for Gemini, and tests use a fake one with no network.

- OllamaEmbedder: local and free, but the model needs ~1 GB of RAM (too much for free hosts).
- GeminiEmbedder: an API call, so it runs anywhere, including a 512 MB free server.
"""

import logging
import time
from typing import Any, Protocol

import httpx

from app.core.config import Settings
from app.llm.base import LLMError

logger = logging.getLogger(__name__)


class Embedder(Protocol):
    def embed_documents(self, texts: list[str]) -> list[list[float]]: ...
    def embed_query(self, text: str) -> list[float]: ...


class EmbeddingError(RuntimeError):
    """The embedding service failed. The message is safe to show (no API key in it)."""


class OllamaEmbedder:
    # nomic-embed-text is trained with task prefixes: it works better when told whether
    # a text is something to be found ("search_document") or a question ("search_query").
    DOC_PREFIX = "search_document: "
    QUERY_PREFIX = "search_query: "

    def __init__(self, base_url: str, model: str, timeout: float = 120.0) -> None:
        self.model = model
        self.client = httpx.Client(base_url=base_url, timeout=timeout)

    def _embed(self, inputs: list[str]) -> list[list[float]]:
        response = self.client.post("/api/embed", json={"model": self.model, "input": inputs})
        response.raise_for_status()
        embeddings: list[list[float]] = response.json()["embeddings"]
        return embeddings

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return self._embed([self.DOC_PREFIX + t for t in texts])

    def embed_query(self, text: str) -> list[float]:
        return self._embed([self.QUERY_PREFIX + text])[0]


class GeminiEmbedder:
    """Gemini embeddings over REST (batchEmbedContents).

    Gemini also wants to know the task: RETRIEVAL_DOCUMENT for passages we store,
    RETRIEVAL_QUERY for questions. Same idea as nomic's prefixes.
    """

    BASE_URL = "https://generativelanguage.googleapis.com/v1beta"
    MAX_BATCH = 100  # most texts per batchEmbedContents request
    RETRYABLE = {429, 500, 503}  # rate limited (free tier!) / temporary server errors

    def __init__(
        self,
        api_key: str,
        model: str = "gemini-embedding-001",
        dimension: int = 768,
        timeout: float = 60.0,
        max_retries: int = 4,
        transport: httpx.BaseTransport | None = None,  # tests inject a fake transport
    ) -> None:
        self.model = model
        self.dimension = dimension
        self.max_retries = max_retries
        self.client = httpx.Client(
            base_url=self.BASE_URL,
            headers={"x-goog-api-key": api_key},  # in a header, never in the URL (logs)
            timeout=timeout,
            transport=transport,
        )

    def _request(self, text: str, task: str) -> dict[str, Any]:
        return {
            "model": f"models/{self.model}",
            "content": {"parts": [{"text": text}]},
            "taskType": task,
            "outputDimensionality": self.dimension,
        }

    def _post(self, body: dict[str, Any]) -> dict[str, Any]:
        url = f"/models/{self.model}:batchEmbedContents"
        for attempt in range(self.max_retries + 1):
            response = self.client.post(url, json=body)
            if response.status_code in self.RETRYABLE and attempt < self.max_retries:
                wait = 2 ** (attempt + 1)  # 2, 4, 8, 16 s: lets the per-minute quota refill
                logger.warning("gemini embeddings %s, retrying in %ss", response.status_code, wait)
                time.sleep(wait)
                continue
            if response.is_error:
                raise EmbeddingError(
                    f"gemini embeddings {response.status_code}: {response.text[:200]}"
                )
            data: dict[str, Any] = response.json()
            return data
        raise EmbeddingError("gemini embeddings: retries exhausted")

    def _embed(self, texts: list[str], task: str) -> list[list[float]]:
        vectors: list[list[float]] = []
        for i in range(0, len(texts), self.MAX_BATCH):
            part = texts[i : i + self.MAX_BATCH]
            data = self._post({"requests": [self._request(t, task) for t in part]})
            vectors.extend(e["values"] for e in data["embeddings"])
        return vectors

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return self._embed(texts, "RETRIEVAL_DOCUMENT")

    def embed_query(self, text: str) -> list[float]:
        return self._embed([text], "RETRIEVAL_QUERY")[0]


def _gemini_key(settings: Settings) -> str:
    key = settings.gemini_api_key.get_secret_value().strip() if settings.gemini_api_key else ""
    if not key:
        raise LLMError(
            "PAPERPILOT_GEMINI_API_KEY is empty or missing (needed for Gemini embeddings)"
        )
    return key


def build_embedder(settings: Settings) -> Embedder:
    if settings.embed_provider == "gemini":
        return GeminiEmbedder(
            api_key=_gemini_key(settings),
            model=settings.gemini_embed_model,
            dimension=settings.embed_dimension,
        )
    return OllamaEmbedder(base_url=settings.ollama_url, model=settings.embed_model)

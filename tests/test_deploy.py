"""Everything added to run PaperPilot on free cloud hosting."""

import json
from collections.abc import Callable
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from qdrant_client import QdrantClient

from app.core.config import Settings, get_settings
from app.core.ratelimit import RateLimiter
from app.main import create_app
from app.services import embeddings
from app.services.embeddings import EmbeddingError, GeminiEmbedder, build_embedder
from app.services.vector_store import VectorStore

# ---------- Gemini embeddings ----------


def gemini(handler: Callable[[httpx.Request], httpx.Response]) -> GeminiEmbedder:
    return GeminiEmbedder(api_key="test-key", dimension=4, transport=httpx.MockTransport(handler))


def answer(request: httpx.Request) -> httpx.Response:
    reqs = json.loads(request.content)["requests"]
    return httpx.Response(
        200, json={"embeddings": [{"values": [float(i)] * 4} for i in range(len(reqs))]}
    )


def test_gemini_sends_task_type_dimension_and_key_in_a_header() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return answer(request)

    e = gemini(handler)
    assert e.embed_query("what is attention?") == [0.0] * 4
    e.embed_documents(["a passage"])

    query, doc = (json.loads(r.content)["requests"][0] for r in seen)
    assert query["taskType"] == "RETRIEVAL_QUERY"
    assert doc["taskType"] == "RETRIEVAL_DOCUMENT"
    assert doc["outputDimensionality"] == 4
    assert doc["content"] == {"parts": [{"text": "a passage"}]}
    assert seen[0].url.path.endswith("/models/gemini-embedding-001:batchEmbedContents")
    assert seen[0].headers["x-goog-api-key"] == "test-key"
    assert "test-key" not in str(seen[0].url)  # never in the URL (URLs end up in logs)


def test_gemini_splits_big_batches_and_keeps_the_order() -> None:
    sizes: list[int] = []

    def handler(request: httpx.Request) -> httpx.Response:
        reqs = json.loads(request.content)["requests"]
        sizes.append(len(reqs))
        start = sum(sizes[:-1])
        return httpx.Response(
            200, json={"embeddings": [{"values": [float(start + i)] * 4} for i in range(len(reqs))]}
        )

    vectors = gemini(handler).embed_documents([f"t{i}" for i in range(230)])
    assert sizes == [100, 100, 30]
    assert [v[0] for v in vectors] == [float(i) for i in range(230)]


def test_gemini_retries_when_rate_limited(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(embeddings.time, "sleep", lambda _s: None)
    calls = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        return httpx.Response(429, text="quota") if calls["n"] < 3 else answer(request)

    assert len(gemini(handler).embed_documents(["x"])) == 1
    assert calls["n"] == 3


def test_gemini_error_is_clear(monkeypatch: pytest.MonkeyPatch) -> None:
    def handler(_r: httpx.Request) -> httpx.Response:
        return httpx.Response(400, text="API key not valid")

    with pytest.raises(EmbeddingError, match="400: API key not valid"):
        gemini(handler).embed_query("x")


def test_build_embedder_follows_the_setting() -> None:
    assert isinstance(build_embedder(Settings(embed_provider="ollama")), embeddings.OllamaEmbedder)
    g = build_embedder(
        Settings(embed_provider="gemini", gemini_api_key=SecretStr("k"), embed_dimension=512)
    )
    assert isinstance(g, GeminiEmbedder) and g.dimension == 512


# ---------- settings ----------


@pytest.mark.parametrize(
    "url", ["postgresql://u:p@host/db?sslmode=require", "postgres://u:p@host/db?sslmode=require"]
)
def test_hosted_database_urls_get_the_psycopg_driver(url: str) -> None:
    assert (
        Settings(database_url=url).database_url
        == "postgresql+psycopg://u:p@host/db?sslmode=require"
    )


def test_cors_origins_are_a_clean_list() -> None:
    s = Settings(cors_origins=" https://a.vercel.app/ , http://localhost:5173 ,")
    assert s.cors_origin_list == ["https://a.vercel.app", "http://localhost:5173"]


# ---------- Qdrant ----------


def test_switching_embedding_model_on_the_same_collection_fails_clearly() -> None:
    store = VectorStore(QdrantClient(":memory:"), "chunks")
    store.ensure_collection(768)
    store.ensure_collection(768)  # same size: fine
    with pytest.raises(ValueError, match="holds 768-number vectors, but the embedder makes 1024"):
        store.ensure_collection(1024)


# ---------- access code ----------


def test_access_code_protects_adding_papers_but_not_reading(client: TestClient) -> None:
    app: Any = client.app
    base = app.dependency_overrides[get_settings]()
    app.dependency_overrides[get_settings] = lambda: base.model_copy(
        update={"access_code": SecretStr("s3cret")}
    )

    no_code = client.post("/documents/arxiv", json={"arxiv_id": "not-an-id"})
    assert no_code.status_code == 401
    assert "access code" in no_code.json()["detail"]

    wrong = client.post(
        "/documents/arxiv", json={"arxiv_id": "not-an-id"}, headers={"X-Access-Code": "nope"}
    )
    assert wrong.status_code == 401

    right = client.post(
        "/documents/arxiv", json={"arxiv_id": "not-an-id"}, headers={"X-Access-Code": "s3cret"}
    )
    assert right.status_code == 422  # past the code check, now the normal validation runs

    assert client.get("/documents").status_code == 200  # reading stays open


def test_no_access_code_configured_means_open(client: TestClient) -> None:
    assert client.post("/documents/arxiv", json={"arxiv_id": "not-an-id"}).status_code == 422


# ---------- rate limit ----------


def test_rate_limiter_sliding_window() -> None:
    now = {"t": 0.0}
    limiter = RateLimiter(2, clock=lambda: now["t"])
    assert limiter.retry_after("ip") == 0
    assert limiter.retry_after("ip") == 0
    assert limiter.retry_after("ip") > 0  # 3rd in the same minute
    assert limiter.retry_after("other-ip") == 0  # each visitor has their own count
    now["t"] = 61.0
    assert limiter.retry_after("ip") == 0  # the window moved on


def test_rate_limit_blocks_expensive_posts_only_and_keeps_cors_headers() -> None:
    app = create_app(
        Settings(rate_limit_per_minute=2, cors_origins="https://paperpilot.vercel.app")
    )
    c = TestClient(app)
    headers = {"Origin": "https://paperpilot.vercel.app", "X-Forwarded-For": "203.0.113.7"}
    for _ in range(2):  # not blocked (they fail later for other reasons, but they count)
        assert c.post("/ask", json={}, headers=headers).status_code != 429

    blocked = c.post("/ask", json={}, headers=headers)
    assert blocked.status_code == 429
    assert int(blocked.headers["retry-after"]) > 0
    assert blocked.headers["access-control-allow-origin"] == "https://paperpilot.vercel.app"

    other = {**headers, "X-Forwarded-For": "198.51.100.1"}
    assert c.post("/ask", json={}, headers=other).status_code != 429  # someone else: not blocked
    assert c.get("/health", headers=headers).status_code == 200  # reads are never limited


def test_cors_only_for_the_configured_site() -> None:
    c = TestClient(create_app(Settings(cors_origins="https://paperpilot.vercel.app")))
    ok = c.options(
        "/ask/stream",
        headers={
            "Origin": "https://paperpilot.vercel.app",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert ok.headers.get("access-control-allow-origin") == "https://paperpilot.vercel.app"
    evil = c.options(
        "/ask/stream",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in evil.headers


def test_gemini_embeddings_without_a_key_explain_what_is_missing() -> None:
    from app.llm.base import LLMError

    with pytest.raises(LLMError, match="PAPERPILOT_GEMINI_API_KEY"):
        build_embedder(Settings(embed_provider="gemini", gemini_api_key=None))

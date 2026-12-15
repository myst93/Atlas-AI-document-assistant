from types import SimpleNamespace
from unittest.mock import Mock

import faiss
import numpy as np
import pytest

from backend.src.retrieval import BM25, Hybrid, rrf, workflow
from backend.src.vectorstore import FaissVectorStore


@pytest.fixture
def hybrid(monkeypatch):
    monkeypatch.setenv("ATLAS_RERANK", "1")
    store = FaissVectorStore.__new__(FaissVectorStore)
    store.index = faiss.IndexFlatL2(1)
    store.metadata = []
    store.model = Mock()
    store.model.encode.return_value = np.zeros((1, 1), dtype="float32")
    store.add_embeddings(
        np.array([[0], [1]], dtype="float32"),
        [{"text": "alpha"}, {"text": "beta", "page": 2}],
    )
    return Hybrid(store)


def test_bm25():
    search = BM25([{"text": "A a"}, {"text": "a b"}, {"text": ""}])
    assert search.rank("A!", 3) == [0, 1]
    assert search.rank("missing", 3) == []


def test_fusion():
    assert rrf([1, 1, 2], [2])[0] == (2, pytest.approx(1 / 62 + 1 / 61))


def test_short_index(hybrid):
    assert len(hybrid.store.search(np.zeros((1, 1), dtype="float32"), 10)) == 2


def test_upload_outside_dense_pool(hybrid):
    assert hybrid.retrieve("beta", 1)[0]["index"] == 1
    hybrid.store.add_embeddings(
        np.arange(2, 23, dtype="float32").reshape(-1, 1),
        [{"text": "other"}] * 20 + [{"text": "sku123"}],
    )
    hit = next(r for r in hybrid.retrieve("sku123", 1) if r["index"] == 22)
    assert hit["distance"] == 484


def test_followup(hybrid):
    llm = Mock()
    llm.invoke.return_value = SimpleNamespace(content="alpha beta")
    hybrid.encoder = Mock()
    hybrid.encoder.predict.return_value = [-2, 3]
    hits = workflow(hybrid, llm)(
        "what else?", 1, [{"role": "user", "content": "alpha"}]
    )
    hybrid.encoder.predict.assert_called_once_with(
        [("alpha beta", "alpha"), ("alpha beta", "beta")]
    )
    assert hits[0]["metadata"]["page"] == 2
    assert len(hits) == 1


def test_no_reranking(hybrid, monkeypatch):
    monkeypatch.setenv("ATLAS_RERANK", "0")
    run = workflow(hybrid, None)
    assert run("  ") == []
    assert run("beta", 1)[0]["index"] == 1
    assert hybrid.encoder is None


def test_lab_keeps_candidates_and_original_ranks(hybrid):
    hybrid.encoder = Mock()
    hybrid.encoder.predict.return_value = [0.1, 0.9]
    run = workflow(hybrid, None)
    results = run("beta", 1, all_candidates=True)
    assert len(results) == 2
    assert results[0]["rrf_rank"] == 2
    assert results[0]["bm25_rank"] is None
    assert results[0]["faiss_rank"] == 1
    assert results[1]["bm25_rank"] == 1
    assert run("beta", 1) == results[:1]

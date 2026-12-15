"""Hybrid search over the append-only FAISS chunk IDs."""

import math
import os
import re
from collections import Counter, defaultdict
from contextlib import nullcontext
from threading import Lock
from typing import TypedDict

import numpy as np
from langgraph.graph import END, START, StateGraph
from langsmith import traceable


def tokens(text):
    return re.findall(r"\w+", text.casefold())


class BM25:
    def __init__(self, metadata):
        self.lengths = []
        self.postings = defaultdict(list)
        for idx, item in enumerate(metadata):
            words = tokens(item.get("text", ""))
            self.lengths.append(len(words))
            for word, count in Counter(words).items():
                self.postings[word].append((idx, count))
        self.avg = sum(self.lengths) / max(len(metadata), 1) or 1

    @traceable(name="BM25 keyword search")
    def rank(self, query, limit):
        scores = Counter()
        for term in dict.fromkeys(tokens(query)):
            hits = self.postings.get(term, ())
            idf = math.log1p((len(self.lengths) - len(hits) + 0.5) / (len(hits) + 0.5))
            for idx, freq in hits:
                norm = 0.25 + 0.75 * self.lengths[idx] / self.avg
                scores[idx] += idf * freq * 2.5 / (freq + 1.5 * norm)
        return [idx for idx, _ in scores.most_common(limit)]


@traceable(name="Reciprocal rank fusion")
def rrf(*rankings, k=60):
    scores = Counter()
    for ranking in rankings:
        for rank, idx in enumerate(dict.fromkeys(ranking), 1):
            scores[idx] += 1 / (k + rank)
    return scores.most_common()


DEFAULT_MODEL = "cross-encoder/ms-marco-MiniLM-L-6-v2"


class Hybrid:
    def __init__(self, store):
        self.store = store
        self.lexical = None
        self.encoder = None

    @traceable(
        name="FAISS semantic search", process_outputs=lambda out: {"ids": out[1]}
    )
    def dense_search(self, query, limit):
        vector = self.store.model.encode([query]).astype("float32")
        return vector, [int(r["index"]) for r in self.store.search(vector, limit)]

    def retrieve(self, query, top_k):
        store = self.store
        if not query.strip() or not store.metadata or top_k <= 0:
            return []
        if self.lexical is None or len(self.lexical.lengths) != len(store.metadata):
            self.lexical = BM25(store.metadata)
        limit = min(len(store.metadata), max(20, top_k * 3))
        vector, dense = self.dense_search(query, limit)
        sparse = self.lexical.rank(query, limit)
        fused = rrf(dense, sparse)
        bm25 = {idx: rank for rank, idx in enumerate(sparse, 1)}
        faiss = {idx: rank for rank, idx in enumerate(dense, 1)}
        results = []
        for rank, (idx, score) in enumerate(fused[:limit], 1):
            metadata = store.metadata[idx]
            if metadata.get("text", "").strip():
                delta = store.index.reconstruct(idx) - vector[0]
                results.append(
                    {
                        "index": idx,
                        "metadata": metadata,
                        "distance": float(delta @ delta),
                        "rrf_score": score,
                        "rrf_rank": rank,
                        "bm25_rank": bm25.get(idx),
                        "faiss_rank": faiss.get(idx),
                    }
                )
        return results

    @traceable(name="Cross-encoder reranking")
    def rerank(self, query, results):
        if self.encoder is None:
            from sentence_transformers import CrossEncoder

            self.encoder = CrossEncoder(
                os.getenv("ATLAS_RERANK_MODEL", DEFAULT_MODEL), max_length=512
            )
        pairs = [(query, r["metadata"]["text"]) for r in results]
        scores = np.asarray(self.encoder.predict(pairs)).reshape(-1)
        ranked = [
            dict(r, rerank_score=float(s)) for r, s in zip(results, scores, strict=True)
        ]
        return sorted(ranked, key=lambda r: -r["rerank_score"])


class State(TypedDict, total=False):
    query: str
    history: list[dict]
    top_k: int
    results: list[dict]


def workflow(hybrid, llm, store_lock=None):
    encoder_lock = Lock()

    def plan(state):
        if not state["history"] or llm is None:
            return {}
        messages = [
            (
                "system",
                "Resolve references in the last question using chat history. Return only a standalone search query. Keep independent questions unchanged.",
            )
        ]
        messages.extend((m["role"], m["content"]) for m in state["history"][-6:])
        messages.append(("user", state["query"]))
        query = llm.invoke(messages).content.strip()
        return {"query": query or state["query"]}

    def retrieve(state):
        with store_lock or nullcontext():
            return {"results": hybrid.retrieve(state["query"], state["top_k"])}

    def route(state):
        if len(state["results"]) > 1 and os.getenv("ATLAS_RERANK", "1") == "1":
            return "rerank"
        return END

    def rerank(state):
        with encoder_lock:
            return {"results": hybrid.rerank(state["query"], state["results"])}

    graph = StateGraph(State)
    graph.add_node("plan", plan)
    graph.add_node("retrieve", retrieve)
    graph.add_node("rerank", rerank)
    graph.add_edge(START, "plan")
    graph.add_edge("plan", "retrieve")
    graph.add_conditional_edges("retrieve", route, ["rerank", END])
    graph.add_edge("rerank", END)
    compiled = graph.compile()

    @traceable(name="Atlas retrieval")
    def run(query, top_k=5, history=None, *, all_candidates=False):
        state = compiled.invoke(
            {"query": query, "top_k": top_k, "history": history or []}
        )
        return state["results"] if all_candidates else state["results"][:top_k]

    return run

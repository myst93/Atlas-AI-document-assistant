"""Atlas trace roots and bounded, read-only verification of recent local runs."""

import os
from collections import deque
from functools import lru_cache
from threading import Lock
from urllib.parse import urlsplit

from langsmith import Client, traceable
from langsmith.utils import LangSmithAuthError, LangSmithNotFoundError

_recent = deque(maxlen=512)
_lock = Lock()


def configuration():
    enabled = (
        os.getenv("LANGSMITH_TRACING") or os.getenv("LANGCHAIN_TRACING_V2") or ""
    ).lower() == "true"
    key = os.getenv("LANGSMITH_API_KEY") or os.getenv("LANGCHAIN_API_KEY") or ""
    return "off" if not enabled else "configured" if key.strip() else "missing_key"


def remember(run_tree):
    if run_tree is None or configuration() != "configured":
        return None
    run_id = str(run_tree.id)
    with _lock:
        _recent.append(run_id)
    return run_id


@lru_cache(maxsize=1)
def reader():
    return Client(timeout_ms=5000, auto_batch_tracing=False)


def verify(run_id):
    with _lock:
        if run_id not in _recent or configuration() != "configured":
            return {"status": "expired"}
    try:
        run = reader().read_run(run_id)
        if str(run.id) != run_id or run.end_time is None:
            return {"status": "pending"}
        url = run.url or ""
        parsed = urlsplit(url)
        if parsed.scheme != "https" or not (parsed.hostname or "").endswith(
            ".langchain.com"
        ):
            url = None
        return {"status": "verified", "url": url}
    except LangSmithNotFoundError:
        return {"status": "pending"}
    except LangSmithAuthError:
        return {"status": "auth_error"}
    except Exception:  # noqa: BLE001 - never forward SDK errors or credentials to clients
        return {"status": "unavailable"}


@traceable(
    name="Atlas search lab",
    tags=["atlas", "search-lab"],
    process_inputs=lambda data: {"query": data["query"], "top_k": data["top_k"]},
)
def search_run(rag, query, top_k, run_tree=None):
    hits = rag.retrieve(query, top_k, all_candidates=True)
    return hits, remember(run_tree)


def summarize(events):
    return {"answer": "".join(value for kind, value in events if kind == "token")}


@traceable(
    name="Atlas chat",
    tags=["atlas", "chat"],
    reduce_fn=summarize,
    process_inputs=lambda data: {"question": data["query"], "top_k": data["top_k"]},
)
def chat_run(rag, query, top_k, history, run_tree=None):
    # The SDK resumes this generator in its own context across SSE worker threads.
    results = rag.retrieve(query, top_k=top_k, history=history)
    yield "results", results
    for token in rag.stream_answer(query, results, history):
        yield "token", token
    run_id = remember(run_tree)
    if run_id:
        yield "trace", run_id

from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

from langsmith import Client, get_current_run_tree, tracing_context

from backend.src import observability as obs


def test_disabled(monkeypatch):
    monkeypatch.setenv("LANGSMITH_TRACING", "false")
    rag = Mock()
    rag.retrieve.return_value = []
    rag.stream_answer.return_value = ["one", "two"]
    with tracing_context(enabled=False):
        assert obs.search_run(rag, "question", 3) == ([], None)
        assert list(obs.chat_run(rag, "question", 3, [])) == [
            ("results", []),
            ("token", "one"),
            ("token", "two"),
        ]


def test_trace_roots(monkeypatch):
    monkeypatch.setenv("LANGSMITH_TRACING", "true")
    monkeypatch.setenv("LANGSMITH_API_KEY", "test-only")
    client = Mock(spec=Client)
    roots = []

    class Rag:
        def retrieve(self, *args, **kwargs):
            roots.append(get_current_run_tree())
            return []

        def stream_answer(self, *args):
            roots.append(get_current_run_tree())
            yield "first"
            yield " second"

    with tracing_context(enabled="local", client=client):
        _, run_id = obs.search_run(Rag(), "sample", 3)
        events = list(
            obs.chat_run(
                Rag(),
                "sample",
                3,
                [],
                langsmith_extra={"metadata": {"thread_id": "xyz"}},
            )
        )
    assert run_id == str(roots[0].id)
    assert roots[1] is roots[2]
    assert events[-1] == ("trace", str(roots[1].id))
    assert roots[1].metadata["thread_id"] == "xyz"
    assert roots[1].outputs == {"answer": "first second"}
    assert roots[1].inputs == {"question": "sample", "top_k": 3}


def test_readback(monkeypatch):
    monkeypatch.setenv("LANGSMITH_TRACING", "true")
    monkeypatch.delenv("LANGCHAIN_API_KEY", raising=False)
    monkeypatch.setenv("LANGSMITH_API_KEY", "")
    assert obs.configuration() == "missing_key"
    monkeypatch.setenv("LANGSMITH_API_KEY", "test-only")
    client = Mock()
    monkeypatch.setattr(obs, "reader", lambda: client)
    assert obs.verify("unknown") == {"status": "expired"}
    client.read_run.assert_not_called()
    run = SimpleNamespace(
        id=uuid4(), end_time=None, url="https://smith.langchain.com/example"
    )
    run_id = obs.remember(run)
    client.read_run.return_value = run
    assert obs.verify(run_id) == {"status": "pending"}
    run.end_time = True
    assert obs.verify(run_id) == {"status": "verified", "url": run.url}
    run.url = "https://other.invalid/"
    assert obs.verify(run_id)["url"] is None
    client.read_run.side_effect = RuntimeError("sensitive error")
    assert obs.verify(run_id) == {"status": "unavailable"}

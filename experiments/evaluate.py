"""Score real Atlas answers against a held-out JSONL question set."""

import argparse
import json
from pathlib import Path

from ragas import EvaluationDataset, SingleTurnSample, evaluate
from ragas.llms import LangchainLLMWrapper
from ragas.metrics import (
    Faithfulness,
    LLMContextPrecisionWithReference,
    LLMContextRecall,
)

from backend.src.search import RAGSearch


def collect(rag, cases, top_k):
    samples = []
    for case in cases:
        question = case["question"]
        hits = rag.retrieve(question, top_k)
        samples.append(
            SingleTurnSample(
                user_input=question,
                reference=case["reference"],
                retrieved_contexts=[hit["metadata"]["text"] for hit in hits],
                response="".join(rag.stream_answer(question, hits)),
            )
        )
    if not samples:
        raise ValueError("No evaluation cases")
    return EvaluationDataset(samples=samples)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cases", type=Path)
    parser.add_argument("--top-k", type=int, default=5)
    args = parser.parse_args()
    rag = RAGSearch()
    cases = [
        json.loads(line) for line in args.cases.read_text().splitlines() if line.strip()
    ]
    dataset = collect(rag, cases, args.top_k)
    result = evaluate(
        dataset=dataset,
        llm=LangchainLLMWrapper(rag.llm),
        metrics=[
            Faithfulness(),
            LLMContextPrecisionWithReference(),
            LLMContextRecall(),
        ],
        raise_exceptions=True,
    )
    print(json.dumps(result.scores, indent=2))
    print(result)
